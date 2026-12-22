import test from "node:test";
import assert from "node:assert/strict";
import { createButtonSound } from "../src/lib/button/sound.ts";

const down = { isPrimary: true, button: 0, pointerId: 13, pointerType: "touch" };
const click = { detail: 1, pointerId: 13 };

async function fixture(t, { locked = false, fail = false } = {}) {
  const events = [];
  const session = { type: "auto" };
  const sample = {};
  const context = {
    state: locked ? "suspended" : "running", currentTime: 1, destination: {},
    createBufferSource() {
      return {
        connect() {}, disconnect() {},
        start() { events.push(this.buffer === sample ? "start" : "bad sample"); },
        stop(time) { events.push(["stop", time]); },
      };
    },
    createGain() {
      return { connect() {}, disconnect() {}, gain: {
        setValueAtTime() {},
        linearRampToValueAtTime(value, time) { events.push(["fade",value,time]); },
      } };
    },
    async resume() { events.push("resume"); await Promise.resolve(); this.state = "running"; },
    async suspend() { this.state = "suspended"; },
    async close() { this.state = "closed"; },
  };
  const media = {
    src: "data:audio/mp4;base64,AQ==", currentTime: 0, paused: true,
    async play() { events.push("media"); this.paused = false; },
    pause() { this.paused = true; },
  };
  const mocks = {
    navigator: { audioSession: session },
    OfflineAudioContext: class {
      async decodeAudioData() {
        events.push("decode");
        if (fail) throw Error("No decoder");
        return sample;
      }
    },
    AudioContext: class { constructor() { events.push("open"); return context; } },
  };
  for (const [name,value] of Object.entries(mocks)) {
    const old = Object.getOwnPropertyDescriptor(globalThis, name);
    Object.defineProperty(globalThis, name, { configurable: true, value });
    t.after(() => old ? Object.defineProperty(globalThis,name,old) : delete globalThis[name]);
  }
  const player = createButtonSound(media);
  await Promise.resolve();
  assert.deepEqual(events, ["decode"]);
  assert.equal(session.type, "auto");
  return { player, events, context, session, media };
}

test("locked first touch plays on click exactly once, then starts on contact", async t => {
  const { player, events } = await fixture(t, { locked: true });
  player.press(down);
  assert.deepEqual(events, ["decode","open"]);
  player.click(click);
  await Promise.resolve();
  assert.deepEqual(events, ["decode","open","resume","media"]);
  player.press(down);
  assert.equal(events.at(-1), "start");
  player.click({ detail: 1 }); // click without a pointerId
  assert.equal(events.length, 5);
  player.dispose();
});

test("rapid taps reuse one sample, fade tails and never replay on release", async t => {
  const { player, events } = await fixture(t);
  for (let i=0; i<20; i++) {
    player.press(down);
    assert.equal(events.at(-1), "start");
    player.click(click);
  }
  assert.equal(events.filter(e => e === "start").length, 20);
  assert.equal(events.filter(e => e === "open").length, 1);
  assert.equal(events.includes("media"), false);
  assert.deepEqual(events.slice(-3), [["fade",0,1.003],["stop",1.003],"start"]);
  player.dispose();
});

test("cancel, secondary pointer and keyboard activation have independent lifetimes", async t => {
  const { player, events } = await fixture(t);
  player.press({ ...down, isPrimary:false });
  player.press({ ...down, button:2 });
  assert.equal(events.length, 1);
  player.press(down);
  player.cancel(down.pointerId);
  player.click(click);
  player.press(down);
  player.click({ detail:0, pointerId:-1 });
  player.click(click);
  assert.equal(events.filter(e => e === "start").length, 4);
  player.dispose();
});

test("failed decode uses the preloaded media and rewinds for the next press", async t => {
  const { player, events, media } = await fixture(t, { fail:true });
  player.press(down);
  player.click(click);
  media.currentTime = 0.06;
  player.click({ detail:0 });
  assert.equal(media.currentTime, 0);
  assert.deepEqual(events, ["decode","media","media"]);
  player.dispose();
});

test("background and unmount stop output and leave no queued tap", async t => {
  const { player, events, session, context } = await fixture(t);
  player.press(down);
  player.click(click);
  player.hide();
  assert.equal(session.type, "auto");
  assert.equal(context.state, "suspended");
  player.press(down);
  player.click(click);
  await Promise.resolve();
  assert.equal(events.at(-1), "media");
  assert.equal(context.state, "running");
  player.dispose();
  assert.equal(context.state, "closed");
  assert.equal(session.type, "auto");
  const n = events.length;
  player.press(down);
  player.click(click);
  assert.equal(events.length, n);
});
