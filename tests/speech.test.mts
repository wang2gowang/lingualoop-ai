/**
 * Hold-to-talk speech session tests: npm test
 * Mocks a plugin whose stop() never resolves, matching the Android bug.
 */
import assert from "node:assert/strict";
import { test } from "node:test";
import {
  createHoldToTalkSession,
  NATIVE_START_OPTS,
  NO_SPEECH_HINT,
  PERMISSION_HINT,
  type HoldToTalkBridge,
  type HoldToTalkState,
  type SpeechStartOpts,
} from "../src/lib/hold-to-talk.ts";

function deferred<T = void>() {
  let resolve!: (value: T | PromiseLike<T>) => void;
  let reject!: (reason?: unknown) => void;
  const promise = new Promise<T>((res, rej) => {
    resolve = res;
    reject = rej;
  });
  return { promise, resolve, reject };
}

function sleepQueue() {
  const waiting: Array<() => void> = [];
  const sleep = () =>
    new Promise<void>((resolve) => {
      waiting.push(resolve);
    });
  async function flushOne() {
    assert.ok(waiting.length > 0, "expected a pending grace-period sleep");
    waiting.shift()!();
    await Promise.resolve();
    await Promise.resolve();
    await Promise.resolve();
  }
  return { sleep, waiting, flushOne };
}

async function flush() {
  for (let i = 0; i < 12; i++) await Promise.resolve();
}

function neverStop() {
  return new Promise<void>(() => {});
}

function makeBridge(overrides: Partial<HoldToTalkBridge> = {}) {
  const starts: SpeechStartOpts[] = [];
  let partialCb: ((matches: string[]) => void) | null = null;
  const order: string[] = [];
  let stopCalls = 0;

  const bridge: HoldToTalkBridge = {
    async start(opts) {
      order.push("start");
      starts.push(opts);
    },
    stop() {
      order.push("stop");
      stopCalls += 1;
      return neverStop();
    },
    addPartialListener(cb) {
      order.push("listen");
      partialCb = cb;
      return () => {
        if (partialCb === cb) partialCb = null;
      };
    },
    ensurePermission: async () => true,
    ...overrides,
  };

  return {
    bridge,
    starts,
    order,
    emit: (matches: string[]) => partialCb?.(matches),
    get stopCalls() {
      return stopCalls;
    },
    bumpStop() {
      stopCalls += 1;
    },
  };
}

function attachSession(bridge: HoldToTalkBridge, sleep: (ms: number) => Promise<void>) {
  const results: string[] = [];
  const states: HoldToTalkState[] = [];
  const session = createHoldToTalkSession(bridge, {
    graceMs: 500,
    sleep,
    onResult: (text) => results.push(text),
    onState: (s) => states.push({ ...s }),
  });
  return { session, results, states };
}

test("press registers the partial listener before start, with partialResults and no popup", async () => {
  const { bridge, starts, order } = makeBridge();
  const { sleep } = sleepQueue();
  const { session } = attachSession(bridge, sleep);
  await session.press();
  assert.deepEqual(order, ["listen", "start"]);
  assert.equal(starts.length, 1);
  assert.equal(starts[0].partialResults, true);
  assert.equal(starts[0].popup, false);
  assert.equal(starts[0].language, "en-US");
  assert.deepEqual(starts[0], { ...NATIVE_START_OPTS });
  assert.equal(session.getState().listening, true);
});

test("release delivers the last partial text and leaves listening immediately", async () => {
  const ctx = makeBridge();
  const { sleep, flushOne } = sleepQueue();
  const { session, results } = attachSession(ctx.bridge, sleep);
  await session.press();
  ctx.emit(["hello"]);
  ctx.emit(["hello world"]);
  session.release();
  assert.equal(session.getState().listening, false);
  assert.equal(session.getState().holding, false);
  assert.equal(results.length, 0, "result should wait for the grace period");
  await flushOne();
  assert.deepEqual(results, ["hello world"]);
  assert.equal(session.getState().hint, "");
});

test("release with no text shows a retry/type hint", async () => {
  const ctx = makeBridge();
  const { sleep, flushOne } = sleepQueue();
  const { session, results } = attachSession(ctx.bridge, sleep);
  await session.press();
  session.release();
  assert.equal(session.getState().listening, false);
  await flushOne();
  assert.deepEqual(results, []);
  assert.equal(session.getState().hint, NO_SPEECH_HINT);
});

test(
  "stop is never awaited: a hanging stop still returns UI to idle and delivers the result",
  { timeout: 2000 },
  async () => {
    let stopPending = 0;
    const ctx = makeBridge({
      stop() {
        stopPending += 1;
        return new Promise(() => {
          // never resolves, never rejects
        });
      },
    });
    const { sleep, flushOne } = sleepQueue();
    const { session, results } = attachSession(ctx.bridge, sleep);
    await session.press();
    ctx.emit(["good morning"]);
    session.release();
    assert.equal(session.getState().listening, false);
    assert.equal(session.getState().holding, false);
    assert.equal(stopPending, 1);
    await flushOne();
    assert.deepEqual(results, ["good morning"]);
  },
);

test(
  "rapid press-release still stops after start() resolves",
  { timeout: 2000 },
  async () => {
    const startD = deferred();
    let startCalled = false;
    let startResolved = false;
    let stopsAfterStartResolved = 0;
    let stopCalls = 0;
    const ctx = makeBridge({
      start() {
        startCalled = true;
        return startD.promise.then(() => {
          startResolved = true;
        });
      },
      stop() {
        stopCalls += 1;
        if (startResolved) stopsAfterStartResolved += 1;
        return neverStop();
      },
    });
    const { sleep, flushOne } = sleepQueue();
    const { session, results } = attachSession(ctx.bridge, sleep);

    const pressP = session.press();
    await flush();
    assert.equal(startCalled, true);
    session.release();
    assert.equal(session.getState().listening, false);
    const stopsBeforeResolve = stopCalls;
    assert.ok(stopsBeforeResolve >= 1, "release should already fire-and-forget stop");
    startD.resolve();
    await pressP;
    assert.ok(
      stopsAfterStartResolved >= 1,
      "must stop again after start() resolves so a late recognizer cannot keep listening",
    );
    ctx.emit(["quick hi"]);
    await flushOne();
    assert.deepEqual(results, ["quick hi"]);
  },
);

test("session still starts when available() is absent or would be false", async () => {
  const ctx = makeBridge();
  // No available() on the bridge — MicButton must not gate on it either.
  assert.equal("available" in ctx.bridge, false);
  const { sleep } = sleepQueue();
  const { session } = attachSession(ctx.bridge, sleep);
  await session.press();
  assert.equal(ctx.starts.length, 1);
  assert.equal(session.getState().listening, true);
});

test("permission denial does not start recognition and shows a hint", async () => {
  const ctx = makeBridge({ ensurePermission: async () => false });
  const { sleep } = sleepQueue();
  const { session, results } = attachSession(ctx.bridge, sleep);
  await session.press();
  assert.equal(ctx.starts.length, 0);
  assert.equal(session.getState().listening, false);
  assert.equal(session.getState().hint, PERMISSION_HINT);
  assert.deepEqual(results, []);
});

test("start failure shows a hint and returns to idle", async () => {
  const ctx = makeBridge({
    start: async () => {
      throw new Error("Speech recognition unavailable");
    },
  });
  const { sleep } = sleepQueue();
  const { session } = attachSession(ctx.bridge, sleep);
  await session.press();
  assert.equal(session.getState().listening, false);
  assert.match(session.getState().hint, /不支持语音识别|改用文字输入/);
});
