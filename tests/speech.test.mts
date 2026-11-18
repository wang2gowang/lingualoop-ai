/**
 * 语音识别控制器测试：npm test
 * 模拟 @capacitor-community/speech-recognition 在 Android 上的真实行为：
 * start() / stop() 永远不 resolve，结果只通过 partialResults / listeningState 事件到达。
 */
import assert from "node:assert/strict";
import { test, beforeEach } from "node:test";

const store = new Map<string, string>();
(globalThis as unknown as Record<string, unknown>).localStorage = {
  getItem: (k: string) => (store.has(k) ? store.get(k)! : null),
  setItem: (k: string, v: string) => void store.set(k, String(v)),
  removeItem: (k: string) => void store.delete(k),
};

const { SpeechController, SPEECH_HINTS, resetSharedSpeechState } = await import("../src/lib/speech-session.ts");

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));
const never = <T,>() => new Promise<T>(() => {});

type Listener = (d: unknown) => void;

function mockPlugin(o: {
  available?: boolean;
  perm?: string;
  grantOnRequest?: boolean;
  startImpl?: (opts: Record<string, unknown>) => Promise<unknown>;
} = {}) {
  const listeners = new Map<string, Set<Listener>>();
  const calls = { start: [] as Record<string, unknown>[], stop: 0, removed: 0, requestPermissions: 0 };
  let perm = o.perm ?? "granted";
  const plugin = {
    available: async () => ({ available: o.available ?? true }),
    checkPermissions: async () => ({ speechRecognition: perm }),
    requestPermissions: async () => {
      calls.requestPermissions++;
      if (o.grantOnRequest) perm = "granted";
      return { speechRecognition: perm };
    },
    start: (opts: Record<string, unknown> = {}) => {
      calls.start.push(opts);
      return o.startImpl ? o.startImpl(opts) : never();
    },
    stop: () => {
      calls.stop++;
      return never<void>(); // 插件的 stop() 在 Android 上从不 resolve
    },
    addListener: async (name: string, fn: Listener) => {
      if (!listeners.has(name)) listeners.set(name, new Set());
      listeners.get(name)!.add(fn);
      return {
        remove: async () => {
          if (listeners.get(name)?.delete(fn)) calls.removed++;
        },
      };
    },
  };
  const emit = (name: string, d: unknown) => listeners.get(name)?.forEach((f) => f(d));
  const count = () => [...listeners.values()].reduce((n, s) => n + s.size, 0);
  return { plugin, calls, emit, count };
}

function harness(m: ReturnType<typeof mockPlugin> | null, opts: Record<string, number> = {}) {
  const log = { states: [] as string[], results: [] as string[], hints: [] as string[] };
  const c = new SpeechController(
    async () => (m ? (m.plugin as never) : null),
    {
      onState: (s) => log.states.push(s),
      onResult: (t) => log.results.push(t),
      onHint: (h) => h && log.hints.push(h),
    },
    { noResponseMs: 200, silenceMs: 150, finalGraceMs: 80, maxMs: 1000, popupMaxMs: 400, callTimeoutMs: 200, ...opts },
  );
  return { c, log };
}

beforeEach(() => {
  store.clear();
  resetSharedSpeechState();
});

test("start() 永不 resolve 时，点停止立即复位并保留已识别的部分文字", async () => {
  const m = mockPlugin();
  const { c, log } = harness(m, { silenceMs: 5000 });
  await c.start();
  assert.equal(c.getState(), "listening");
  assert.equal(m.calls.start[0].partialResults, true);
  assert.equal(m.calls.start[0].popup, false);
  assert.equal(m.calls.start[0].language, "en-US");
  assert.equal(m.count(), 2, "partialResults + listeningState 两个监听");
  m.emit("listeningState", { status: "started" });
  m.emit("partialResults", { matches: ["hello my name"] });
  c.stop();
  assert.equal(c.getState(), "idle");
  assert.deepEqual(log.results, ["hello my name"]);
  assert.equal(m.calls.stop, 1, "调用了插件 stop()（不等待）");
  await sleep(10);
  assert.equal(m.count(), 0, "监听已移除");
  // 停止后迟到的事件被忽略
  m.emit("partialResults", { matches: ["late"] });
  assert.deepEqual(log.results, ["hello my name"]);
  // 可以再次开始
  await c.start();
  assert.equal(c.getState(), "listening");
  c.stop();
  assert.equal(c.getState(), "idle");
});

test("说完后静音自动结束，返回文字", async () => {
  const m = mockPlugin();
  const { c, log } = harness(m);
  await c.start();
  m.emit("listeningState", { status: "started" });
  m.emit("partialResults", { matches: ["I like apples"] });
  await sleep(400);
  assert.equal(c.getState(), "idle");
  assert.deepEqual(log.results, ["I like apples"]);
});

test("listeningState stopped 后的最终结果被采用", async () => {
  const m = mockPlugin();
  const { c, log } = harness(m, { silenceMs: 5000, finalGraceMs: 500 });
  await c.start();
  m.emit("listeningState", { status: "started" });
  m.emit("partialResults", { matches: ["I goes"] });
  m.emit("listeningState", { status: "stopped" });
  assert.equal(c.getState(), "processing");
  m.emit("partialResults", { matches: ["I go to school"] });
  assert.equal(c.getState(), "idle");
  assert.deepEqual(log.results, ["I go to school"]);
});

test("stopped 后没有最终结果也会在宽限期后结束", async () => {
  const m = mockPlugin();
  const { c, log } = harness(m, { silenceMs: 5000 });
  await c.start();
  m.emit("listeningState", { status: "started" });
  m.emit("listeningState", { status: "stopped" });
  await sleep(150);
  assert.equal(c.getState(), "idle");
  assert.deepEqual(log.results, []);
  assert.ok(log.hints.includes(SPEECH_HINTS.EMPTY));
});

test("一直说话也会在最长时间后自动停止", async () => {
  const m = mockPlugin();
  const { c, log } = harness(m, { maxMs: 300, silenceMs: 5000 });
  await c.start();
  m.emit("listeningState", { status: "started" });
  m.emit("partialResults", { matches: ["long talk"] });
  await sleep(450);
  assert.equal(c.getState(), "idle");
  assert.ok(m.calls.stop >= 1);
  assert.deepEqual(log.results, ["long talk"]);
});

test("毫无事件时看门狗结束；连续两次后切换到系统语音界面", async () => {
  const m = mockPlugin();
  const { c, log } = harness(m);
  await c.start();
  await sleep(260);
  assert.equal(c.getState(), "idle");
  assert.ok(log.hints.includes(SPEECH_HINTS.NO_SPEECH));
  await c.start();
  await sleep(260);
  assert.equal(c.getState(), "idle");
  assert.ok(log.hints.includes(SPEECH_HINTS.SWITCH_POPUP));
  assert.equal(store.get("ll_speech_mode"), "popup");
  await c.start();
  assert.equal(m.calls.start.at(-1)!.popup, true);
  c.stop(); // 系统界面没弹出来，用户点停止
  assert.equal(c.getState(), "idle");
  assert.ok(log.hints.includes(SPEECH_HINTS.POPUP_FAILED));
  assert.equal(store.get("ll_speech_mode"), "inline");
});

test("popup 模式：系统界面返回结果", async () => {
  store.set("ll_speech_mode", "popup");
  const m = mockPlugin({ startImpl: async () => ({ matches: ["good morning", "good mourning"] }) });
  const { c, log } = harness(m);
  await c.start();
  await sleep(10);
  assert.equal(c.getState(), "idle");
  assert.deepEqual(log.results, ["good morning"]);
  assert.equal(m.calls.start[0].popup, true);
});

test("popup 模式：用户关闭系统界面（reject '0'）静默复位", async () => {
  store.set("ll_speech_mode", "popup");
  const m = mockPlugin({ startImpl: async () => Promise.reject(new Error("0")) });
  const { c, log } = harness(m);
  await c.start();
  await sleep(10);
  assert.equal(c.getState(), "idle");
  assert.deepEqual(log.hints, []);
});

test("插件 start() 报错时复位并给中文提示", async () => {
  const m = mockPlugin({ startImpl: async () => Promise.reject(new Error("Speech recognition service is not available.")) });
  const { c, log } = harness(m);
  await c.start();
  await sleep(10);
  assert.equal(c.getState(), "idle");
  assert.ok(log.hints.includes(SPEECH_HINTS.NO_SERVICE));
});

test("available() 返回 false 只作参考：照样 start()，能正常识别", async () => {
  const m = mockPlugin({ available: false });
  const { c, log } = harness(m, { silenceMs: 5000 });
  assert.deepEqual(await c.probe(), { supported: false, hint: SPEECH_HINTS.NO_SERVICE });
  await c.start();
  assert.equal(c.getState(), "listening");
  assert.equal(m.calls.start.length, 1, "available()=false 也调用了 start()");
  m.emit("partialResults", { matches: ["it works anyway"] });
  c.stop();
  assert.equal(c.getState(), "idle");
  assert.deepEqual(log.results, ["it works anyway"]);
  const none = harness(null);
  assert.equal((await none.c.probe()).supported, false);
});

test("available() 返回 false 且毫无反应：复位并提示打字", async () => {
  const m = mockPlugin({ available: false });
  const { c, log } = harness(m);
  await c.start();
  await sleep(260);
  assert.equal(c.getState(), "idle");
  assert.ok(log.hints.includes(SPEECH_HINTS.NO_RESPONSE));
});

test("available() 挂起：不等待，立即 start()，停止照样复位", async () => {
  const m = mockPlugin();
  m.plugin.available = () => never();
  const { c } = harness(m);
  await c.start();
  assert.equal(c.getState(), "listening");
  assert.equal(m.calls.start.length, 1);
  c.stop();
  assert.equal(c.getState(), "idle");
});

test("available() / checkPermissions() 抛错也照样尝试 start()", async () => {
  const m = mockPlugin();
  m.plugin.available = () => Promise.reject(new Error("not implemented"));
  m.plugin.checkPermissions = () => Promise.reject(new Error("boom"));
  const { c } = harness(m);
  await c.start();
  assert.equal(c.getState(), "listening");
  assert.equal(m.calls.start.length, 1);
  c.stop();
});

test("没有插件：点了提示打字，不会卡住", async () => {
  const { c, log } = harness(null);
  await c.start();
  assert.equal(c.getState(), "idle");
  assert.ok(log.hints.includes(SPEECH_HINTS.NO_SERVICE));
});

test("申请麦克风权限：拒绝时提示，允许后开始", async () => {
  const denied = mockPlugin({ perm: "denied" });
  const h1 = harness(denied);
  await h1.c.start();
  assert.equal(denied.calls.requestPermissions, 1);
  assert.equal(h1.c.getState(), "idle");
  assert.ok(h1.log.hints.includes(SPEECH_HINTS.PERMISSION));
  const ok = mockPlugin({ perm: "prompt", grantOnRequest: true });
  const h2 = harness(ok);
  await h2.c.start();
  assert.equal(h2.c.getState(), "listening");
  h2.c.stop();
});

test("权限弹窗期间点停止：复位且之后不会开始录音", async () => {
  const m = mockPlugin({ perm: "prompt" });
  let release!: (v: { speechRecognition: string }) => void;
  m.plugin.requestPermissions = () => new Promise((r) => (release = r));
  const { c } = harness(m);
  const p = c.start();
  await sleep(10);
  assert.equal(c.getState(), "starting");
  c.stop();
  assert.equal(c.getState(), "idle");
  release({ speechRecognition: "granted" });
  await p;
  assert.equal(m.calls.start.length, 0);
  assert.equal(c.getState(), "idle");
});

test("dispose（组件卸载）移除监听、不再回调", async () => {
  const m = mockPlugin();
  const { c, log } = harness(m);
  await c.start();
  m.emit("partialResults", { matches: ["bye"] });
  c.dispose();
  await sleep(10);
  assert.equal(m.count(), 0);
  assert.deepEqual(log.results, []);
  await c.start();
  assert.equal(c.getState(), "idle");
});
