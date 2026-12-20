// This test never opens a network connection. See supabase/README.md.
import { strict as assert } from 'node:assert';
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { test } from 'node:test';

// Load a disposable, separately installed test dependency (no runtime dependency).
const { PGlite } = createRequire(import.meta.url)('@electric-sql/pglite');
const migration = name => readFileSync(new URL('../supabase/migrations/' + name + '.sql', import.meta.url), 'utf8');
const base = migration('001_button_counter');
const update = migration('002_button_v11');
const bootstrap = `
  create role anon;
  create role authenticated;
  create role unprivileged;
  create schema auth;
  create function auth.uid() returns uuid language sql stable
    as $$ select nullif(current_setting('test.subject',true),'')::uuid $$;
`;

for (const oldType of ['bigint', 'numeric']) {
  test('Counter upgrade from ' + oldType, async t => {
    const db = new PGlite();
    t.after(() => db.close());
    const exec = sql => db.exec(sql);
    const value = async expr => (await db.query('select ' + expr + ' as answer')).rows[0].answer;
    const denied = (sql, code = '42501') => assert.rejects(exec(sql), { code });
    const asPlayer = () => exec('set role anon');
    const asOwner = () => exec('reset role');
    const push = () => value('public.push_button_v11()');
    const read = () => value('public.read_button_v11()');
    await exec(bootstrap + base.replaceAll('bigint',oldType));
    await exec(`
      grant all on public.button_counter to anon, authenticated;
      update public.button_counter set count = 677 where id = 1;
      insert into public.button_counter (id, count) values (2, 999);
      alter table public.button_counter enable row level security;
      create policy "Public can read button counter" on public.button_counter
        for select to anon using (true);
    `);
    await exec(update);
    assert.equal(await value("pg_get_function_result('public.increment_counter()'::regprocedure)"), oldType);
    assert.equal(await value("has_table_privilege('anon','public.button_counter','TRUNCATE')"), false);
    assert.equal(await value("has_table_privilege('authenticated','public.button_counter','TRUNCATE')"), false);
    assert.equal(await value("has_function_privilege('unprivileged','public.push_button_v11()','EXECUTE')"), false);
    await exec('set role authenticated');
    await denied('select public.increment_counter()');
    await denied('select public.push_button_v11()');
    await denied('select count from public.button_counter');
    await asPlayer();
    assert.equal(await read(), '677');
    assert.deepEqual((await db.query('select count::text from public.button_counter where id=1')).rows, [{ count:'677' }]);
    assert.deepEqual((await db.query('select id from public.button_counter')).rows, [{ id:1 }]);
    await denied('select updated_at from public.button_counter');
    await denied('select * from papipu_private.press_limits');
    await denied('update public.button_counter set count=0');
    await denied('delete from public.button_counter');
    await denied('truncate public.button_counter');
    await denied('insert into public.button_counter(id) values(3)');
    await exec("set test.subject = '00000000-0000-0000-0000-000000000001'");
    await denied('select public.push_button_v11()');
    await exec('reset test.subject');
    assert.equal(await push(), '678');
    assert.equal(await value('public.increment_counter()::text'), '679');

    // Exercise both routes against one shared budget in a single query.
    await asOwner();
    await exec('truncate papipu_private.press_limits');
    await asPlayer();
    assert.equal(await value('(select count(public.push_button_v11()) from generate_series(1,30))::int'), 30);
    await denied('select public.increment_counter()', 'PT429');
    await denied('select public.push_button_v11()', 'PT429');
    assert.equal(await read(), '709');

    await asOwner();
    await exec("update papipu_private.press_limits set next_at=clock_timestamp()-interval '1 minute'");
    await asPlayer();
    assert.equal(await push(), '710');
    await asOwner();
    await exec("update papipu_private.press_limits set next_at=clock_timestamp()+interval '1 minute' where bucket=0");
    await exec('delete from papipu_private.press_limits where bucket<>0');
    await asPlayer();
    await exec(`set request.headers = '{"x-forwarded-for":"192.0.2.7, 192.0.2.8"}'`);
    await denied('select public.push_button_v11()', 'PT429');
    await exec(`set request.headers = '{"cf-connecting-ip":"2001:db8::3"}'`);
    await denied('select public.increment_counter()', 'PT429');
    assert.equal(await read(), '710');
    await asOwner();
    assert.deepEqual((await db.query('select bucket from papipu_private.press_limits')).rows,[{bucket:0}]);
    await exec('truncate papipu_private.press_limits');
    await exec('update public.button_counter set count=999999999999999999999998 where id=1');
    await asPlayer();
    assert.equal(await read(), '999999999999999999999998');
    assert.equal(await push(),'999999999999999999999999');
    await denied('select public.push_button_v11()', 'PT503');
    assert.equal(await read(),'999999999999999999999999');
    await asOwner();
    assert.deepEqual((await db.query('select count::text from public.button_counter where id=2')).rows, [{count:'999'}]);
  });
}
