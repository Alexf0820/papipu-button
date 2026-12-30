-- PapipuButton only. Apply once as the table owner, before switching the UI.
-- An error must roll back the whole migration. Existing totals stay in place.
begin;
set local lock_timeout = '3s';

-- 001 used bigint. The deployed version already uses numeric.
do $$
begin
  if not exists (select 1 from public.button_counter where id = 1)
     or exists (select 1 from public.button_counter where count is null
                or count < 0 or count >= 1e24 or count <> trunc(count)) then
    raise exception 'Expected counter 1 and nonnegative whole totals of at most 24 digits';
  end if;
end
$$;

alter table public.button_counter alter column count type numeric using count::numeric;
alter table public.button_counter add constraint button_counter_exact_v11
  check (count >= 0 and count < 1e24 and count = trunc(count));
alter table public.button_counter enable row level security;
drop policy if exists "Public can read button counter" on public.button_counter;
create policy button_counter_read_v11 on public.button_counter
  for select to anon using (id = 1);
revoke all on table public.button_counter from public, anon, authenticated;
-- Older clients filter on id and select count. They never need updated_at.
grant select (id, count) on public.button_counter to anon;

-- Keep this schema OUT of PostgREST's exposed schemas. The only elevated
-- operation is a no-argument routine that enforces both limits and adds one.
create schema papipu_private;
revoke all on schema papipu_private from public, anon, authenticated;
grant usage on schema papipu_private to anon;
create table papipu_private.press_limits (
  bucket integer primary key check (bucket between 0 and 4096),
  next_at timestamptz not null
);
revoke all on table papipu_private.press_limits from public, anon, authenticated;
alter table papipu_private.press_limits enable row level security;

create function papipu_private.take_press()
returns numeric language plpgsql volatile security definer set search_path = ''
as $$
declare
  headers jsonb := nullif(current_setting('request.headers', true), '')::jsonb;
  source_hint text;
  source_bucket integer;
  at_time timestamptz := clock_timestamp();
  total numeric;
begin
  -- The app uses Supabase's anonymous role; there are no signed-in players.
  if auth.uid() is not null or current_setting('role') <> 'anon' then
    raise insufficient_privilege using message = 'Anonymous access only';
  end if;

  -- Hints can be absent, shared or untrusted. A daily, lossy slot assignment
  -- limits retained state, and the shared gate below never depends on a hint.
  source_hint := coalesce(
    nullif(btrim(headers->>'cf-connecting-ip'), ''),
    nullif(btrim(split_part(headers->>'x-forwarded-for', ',', 1)), ''),
    'unknown'
  );
  source_bucket := 1 + (hashtext(left(source_hint, 64) ||
    to_char(at_time at time zone 'UTC', 'YYYYMMDD')) & 4095);

  -- A slot holds the scheduled completion time of all its accepted presses.
  -- ON CONFLICT rechecks the latest row under its lock, even across clients.
  -- 30 immediately, then 1 per 500 ms. Equal slots share the same budget.
  insert into papipu_private.press_limits as limits (bucket, next_at)
    values (source_bucket, at_time + interval '500 milliseconds')
    on conflict (bucket) do update
      set next_at = greatest(limits.next_at, at_time) + interval '500 milliseconds'
      where limits.next_at <= at_time + interval '14500 milliseconds';
  if not found then
    raise sqlstate 'PT429' using message = 'Please wait before pressing again';
  end if;

  -- Bucket 0 protects the entire counter. 100 immediately, then 20/second.
  -- Throwing rolls back the source reservation too, with no partial count.
  insert into papipu_private.press_limits as limits (bucket, next_at)
    values (0, at_time + interval '50 milliseconds')
    on conflict (bucket) do update
      set next_at = greatest(limits.next_at, at_time) + interval '50 milliseconds'
      where limits.next_at <= at_time + interval '4950 milliseconds';
  if not found then
    raise sqlstate 'PT429' using message = 'The button is busy. Please wait';
  end if;

  update public.button_counter set count = count + 1, updated_at = clock_timestamp()
    where id = 1 and count < 999999999999999999999999
    returning count into total;
  if not found then
    raise sqlstate 'PT503' using message = 'Counter is unavailable';
  end if;
  return total;
end
$$;
revoke all on function papipu_private.take_press() from public, anon, authenticated;
grant execute on function papipu_private.take_press() to anon;

-- Keep exact decimal digits all the way to JavaScript.
create function public.read_button_v11()
returns text language sql stable security invoker set search_path = ''
as $$ select trunc(count)::text from public.button_counter where id = 1 $$;

create function public.push_button_v11()
returns text language sql volatile security invoker set search_path = ''
as $$ select trunc(papipu_private.take_press())::text $$;

-- Keep the old RPC's exact return signature, replacing only its implementation.
-- This lets already-open pages use the same gates without an unprotected path.
do $$
declare
  old_type regtype := (select prorettype from pg_catalog.pg_proc
                       where oid = 'public.increment_counter()'::regprocedure);
begin
  if old_type not in ('numeric'::regtype, 'bigint'::regtype) then
    raise exception 'Unexpected increment_counter return type';
  end if;
  execute format(
    'create or replace function public.increment_counter()
     returns %1$s language sql volatile security invoker set search_path = ''''
     as %2$L', old_type, format('select papipu_private.take_press()::%s', old_type)
  );
end
$$;

revoke all on function public.read_button_v11(), public.push_button_v11(),
  public.increment_counter() from public, anon, authenticated;
grant execute on function public.read_button_v11(), public.push_button_v11(),
  public.increment_counter() to anon;
notify pgrst, 'reload schema';
commit;
