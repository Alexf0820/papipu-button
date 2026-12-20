import { test, afterEach } from "node:test";
import assert from "node:assert/strict";
import { cardFor, createCounter, format } from "../src/lib/button/counter.ts";

const fake = { preview: false, url: "https://test.invalid", anonKey: "sb_publishable_demo" };
const original = Object.getOwnPropertyDescriptor(globalThis, "localStorage");
const nativeFetch = globalThis.fetch;
afterEach(() => {
  globalThis.fetch = nativeFetch;
  if (original) Object.defineProperty(globalThis, "localStorage", original);
  else delete globalThis.localStorage;
});

function setup(t, storage = new Map(), config = fake) {
  Object.defineProperty(globalThis, "localStorage", { configurable: true, value: {
    getItem: key => storage.get(key), setItem: (k, v) => storage.set(k, v)
  } });
  const requests = [], states = [], cards = [];
  globalThis.fetch = (url, options) => new Promise((resolve, reject) => {
    requests.push({ url, options, fail: () => reject(new Error("offline")),
      answer: (n, status = 200) => resolve(Response.json(n, { status })) });
  });
  const app = createCounter(config, s => states.push(s), c => cards.push(c));
  t.after(() => app.dispose());
  return { app, requests, states, cards, last: () => states.at(-1) };
}

test("rank rules and exact decimal formatting", () => {
  for (const n of ["10","100","999","1234","9876543210","7777"]) assert.equal(cardFor(n).rank, "bronze");
  for (const n of ["1000","10000","11111","100000"]) assert.equal(cardFor(n).rank, "silver");
  for (const n of ["1000000","100000000000000000000000"]) assert.equal(cardFor(n).rank, "gold");
  for (const n of ["1000000000","10000000000","100000000000","1000000000000"]) assert.equal(cardFor(n).rank, "world-record");
  for (const n of ["000","-2","775","12","0","1e3","1.5","<b>777", "1".repeat(25)]) assert.equal(cardFor(n), null);
  assert.equal(format("123456789012345678901234"),"123,456,789,012,345,678,901,234");
});

test("normal push, milestone and reopening are offline in Preview", async t => {
  const storage = new Map();
  const { app, requests, last, cards } = setup(t, storage, {preview:true});
  await app.refresh();
  assert.equal(last().total,"775");
  await app.push();
  assert.equal(last().own,"776");
  assert.equal(cards.length,0);
  await app.push();
  assert.deepEqual(cards,[{count:"777",rank:"bronze"}]);
  assert.equal(requests.length,0);
  app.dispose();
  const next = setup(t, storage, {preview:true});
  await next.app.refresh();
  assert.equal(next.last().lastCard.count,"777");
  assert.equal(next.last().increase,null);
  assert.equal(next.last().own,null);
  assert.equal(next.cards.length,0);
  assert.equal(next.requests.length,0);
  assert.ok([...storage.keys()].every(k=>k.startsWith("papipu.demo.")));
});

test("late push still earns its card, never regresses total or latest receipt", async t => {
  const {app,requests,last,cards}=setup(t);
  const a=app.refresh(); requests[0].answer("999"); await a;
  const p=app.push(), q=app.push();
  requests[2].answer("1001"); await q;
  requests[1].answer("1000"); await p;
  assert.equal(last().total,"1001");
  assert.equal(last().own,"1001");
  assert.deepEqual(cards,[{count:"1000",rank:"silver"}]);
  assert.equal(requests[0].options.method,"GET");
  assert.equal(requests[1].options.method,"POST");
  assert.equal(requests[1].options.body,"{}");
  assert.ok(requests.every(r=>r.options.referrerPolicy==="no-referrer"));
});

test("a first tap ahead of a failed initial read keeps both total and milestone", async t => {
  const {app,requests,last,cards}=setup(t);
  const a=app.refresh(), p=app.push();
  requests[1].answer("777"); await p;
  requests[0].fail(); await a;
  assert.equal(last().total,"777");
  assert.equal(last().problem,null);
  assert.equal(cards[0].count,"777");
});

test("read errors never display a false zero, only reads are retried", async t => {
  const {app,requests,last,cards}=setup(t);
  const a=app.refresh(); requests[0].fail(); await a;
  assert.equal(last().problem,"read"); assert.equal(last().total,null);
  const b=app.refresh(); requests[1].answer("676"); await b;
  const c=app.push(); requests[2].fail(); await c;
  assert.equal(last().problem,"pending"); assert.equal(last().total,"676");
  const d=app.refresh(); requests[3].answer("777"); await d;
  assert.deepEqual(requests.map(r=>r.options.method),["GET","GET","POST","GET"]);
  assert.equal(last().own,null); assert.equal(cards.length,0);
});

test("only positive increases appear, even above Number.MAX_SAFE_INTEGER", async t => {
  const s=new Map([["papipu.seen","999999999999999999999900"],["papipu.badge","<script>"]]);
  const {app,requests,last}=setup(t,s);
  const a=app.refresh(); requests[0].answer("999999999999999999999923"); await a;
  assert.equal(last().increase,"23");
  assert.equal(last().lastCard,null);
  const p=app.push(); requests[1].answer("999999999999999999999924"); await p;
  assert.equal(last().increase,null);
  assert.equal(s.get("papipu.seen"),"999999999999999999999924");
});

test("rate limits pause submission without queuing extra pushes", async t => {
  const {app,requests,last}=setup(t);
  const a=app.push(); requests[0].answer({},429); await a;
  await app.push(); assert.equal(requests.length,1); assert.equal(last().problem,"limit");
});

test("invalid values and missing storage do not create cards", async t => {
  const {app,requests,last,cards}=setup(t,null);
  const p=app.refresh(); requests[0].answer("123bad"); await p;
  assert.equal(last().total,null);
  const q=app.push(); requests[1].answer("678"); await q;
  assert.equal(last().total,"678"); assert.equal(cards.length,0);
});

test("leaving the page detaches listeners and pending responses", async t => {
  const {app,requests,states,cards}=setup(t);
  const p=app.push(); app.dispose(); requests[0].answer("777"); await p;
  await app.push(); await app.refresh();
  assert.equal(states.length,0); assert.equal(cards.length,0); assert.equal(requests.length,1);
});
