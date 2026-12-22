export type CounterConfig = { preview: true } | { preview: false; url: string; anonKey: string };
export type Rank = "bronze" | "silver" | "gold" | "world-record";
export type Card = { count: string; rank: Rank };
export type Problem = "read" | "pending" | "limit" | null;
export type CounterState = {
  total: string | null;
  own: string | null;
  lastCard: Card | null;
  increase: string | null;
  problem: Problem;
};
export const initialState: CounterState = {
  total: null, own: null, lastCard: null, increase: null, problem: null,
};

const records = new Set(["1000000000", "10000000000", "100000000000", "1000000000000"]);
const valid = (s: unknown): s is string => typeof s === "string" && /^(0|[1-9]\d{0,23})$/.test(s);
const newer = (a: string, b: string | null) => !b || BigInt(a) > BigInt(b);

export function cardFor(count: string): Card | null {
  if (!valid(count) || count.length < 2) return null;
  if (records.has(count)) return { count, rank: "world-record" };
  if (/^10+$/.test(count)) {
    return { count, rank: count.length >= 7 ? "gold" : count.length >= 4 ? "silver" : "bronze" };
  }
  if (count.length >= 3) {
    if (/^(\d)\1+$/.test(count)) return { count, rank: count.length >= 5 ? "silver" : "bronze" };
    if ("123456789".startsWith(count) || "9876543210".startsWith(count)) return { count, rank: "bronze" };
  }
  return null;
}

export function format(count: string) {
  return count.replace(/\B(?=(\d{3})+(?!\d))/g, ",");
}

class RateLimited extends Error {}

// A push is never retried automatically. A lost response need not mean a lost push.
export async function requestCount(config: Extract<CounterConfig, {preview: false}>, push: boolean) {
  if (!config.url || !config.anonKey) throw new Error("Counter unavailable");
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 8000);
  try {
    const rpc = push ? "push_button_v11" : "read_button_v11";
    const headers: Record<string, string> = { apikey: config.anonKey, Accept: "application/json" };
    if (!config.anonKey.startsWith("sb_publishable_")) headers.Authorization = "Bearer " + config.anonKey;
    if (push) headers["Content-Type"] = "application/json";
    const res = await fetch(config.url + "/rest/v1/rpc/" + rpc, {
      method: push ? "POST" : "GET", headers, body: push ? "{}" : undefined,
      signal: controller.signal, redirect: "error", cache: "no-store", credentials: "omit", referrerPolicy: "no-referrer",
    });
    if (res.status === 429) throw new RateLimited();
    if (!res.ok) throw new Error("Counter unavailable");
    const count: unknown = await res.json();
    if (!valid(count) || (push && count === "0")) throw new Error("Invalid total");
    return count;
  } finally { clearTimeout(timer); }
}

export function createCounter(config: CounterConfig, onChange: (state: CounterState) => void,
                              onCard: (card: Card) => void) {
  const prefix = config.preview ? "papipu.demo." : "papipu.";
  function load(key: string) {
    try {
      const s = localStorage.getItem(prefix + key);
      return valid(s) ? s : null;
    } catch { return null; }
  }
  function save(key: string, n: string) {
    try {
      if (newer(n, load(key))) localStorage.setItem(prefix + key, n);
    } catch { /* Storage is optional. */ }
  }

  let demoCount = config.preview ? load("testTotal") ?? "775" : "0";
  let allowance = 30;
  let lastTick = Date.now();
  const previous = load("seen");
  const state = { ...initialState, lastCard: cardFor(load("badge") ?? "") };
  let disposed = false;
  let reading = false;
  let inFlight = 0;
  let attempted = false;
  let retryAfter = 0;
  let wake: ReturnType<typeof setTimeout> | undefined;
  let clearIncrease: ReturnType<typeof setTimeout> | undefined;
  function emit() { if (!disposed) onChange({ ...state }); }
  function accept(n: string) {
    if (newer(n, state.total)) state.total = n;
    save("seen", n);
  }
  function demo(add: number) {
    const stored = load("testTotal");
    if (stored && newer(stored, demoCount)) demoCount = stored;
    demoCount = String(BigInt(demoCount) + BigInt(add));
    if (!valid(demoCount)) throw new Error("Invalid preview");
    save("testTotal", demoCount);
    return demoCount;
  }
  async function refresh() {
    if (disposed || reading) return;
    reading = true;
    try {
      const n = config.preview ? demo(0) : await requestCount(config, false);
      if (disposed) return;
      if (!attempted && !state.total && previous && newer(n, previous)) {
        state.increase = String(BigInt(n) - BigInt(previous));
        clearIncrease = setTimeout(() => { state.increase = null; emit(); }, 5500);
      }
      accept(n);
      if (state.problem === "read" || (state.problem === "pending" && !inFlight)) state.problem = null;
    } catch {
      if (!state.total && !state.problem) state.problem = "read";
    } finally { reading = false; emit(); }
  }

  function limited() {
    if (retryAfter > Date.now()) return;
    retryAfter = Date.now() + 2000;
    state.problem = "limit";
    emit();
    clearTimeout(wake);
    wake = setTimeout(() => {
      if (state.problem === "limit") {
        state.problem = state.total ? null : "read";
        emit();
      }
    }, 2000);
  }

  async function push() {
    if (disposed || Date.now() < retryAfter) return;
    // Cap bursts before making a network request. The database enforces the
    // shared limit separately, including when this tab is closed or reloaded.
    const now = Date.now();
    allowance = Math.min(30, allowance + Math.max(0, now - lastTick) / 500);
    lastTick = now;
    if (inFlight >= 12 || allowance < 1) { limited(); return; }
    allowance--;
    attempted = true;
    state.increase = null;
    inFlight++;
    try {
      const n = config.preview ? demo(1) : await requestCount(config, true);
      accept(n);
      if (state.problem !== "limit") state.problem = null;
      if (newer(n, state.own)) state.own = n;
      // The receipt belongs to this push even when the visible total is already higher.
      const card = cardFor(n);
      if (card) {
        save("badge", n);
        if (newer(n, state.lastCard?.count ?? null)) state.lastCard = card;
        if (!disposed) onCard(card);
      }
    } catch (e) {
      if (disposed) return;
      if (e instanceof RateLimited) limited();
      else state.problem = "pending";
    } finally { inFlight--; emit(); }
  }
  return {
    refresh, push,
    simulateReturn() {
      if (!config.preview || disposed) return;
      demo(23);
      if (load("testTotal") === demoCount) location.reload();
      else { state.problem = "read"; emit(); }
    },
    dispose() {
      disposed = true;
      clearTimeout(wake);
      clearTimeout(clearIncrease);
    },
  };
}
