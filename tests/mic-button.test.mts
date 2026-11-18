/**
 * 说话按钮渲染测试：按钮必须永远显示，不能因为 available() 为 false / 挂起 / 没有插件而消失。
 */
import assert from "node:assert/strict";
import { test, beforeEach, after } from "node:test";
import { JSDOM } from "jsdom";

const dom = new JSDOM("<!doctype html><html><body></body></html>", { url: "http://localhost/" });
const g = globalThis as unknown as Record<string, unknown>;
g.window = dom.window;
g.document = dom.window.document;
Object.defineProperty(globalThis, "navigator", { value: dom.window.navigator, configurable: true });
g.localStorage = dom.window.localStorage;
g.HTMLElement = dom.window.HTMLElement;
g.IS_REACT_ACT_ENVIRONMENT = true;

const React = await import("react");
const { act } = React;
// tsconfig 的 jsx: "preserve" 让 tsx 按经典 JSX 运行时编译组件，需要全局 React
g.React = React;
const { createRoot } = await import("react-dom/client");
const { renderToString } = await import("react-dom/server");
const { MicButton } = await import("../src/components/MicButton.tsx");
const { __setSpeechPluginForTests } = await import("../src/lib/speech.ts");
const { resetSharedSpeechState, SPEECH_HINTS } = await import("../src/lib/speech-session.ts");

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));
const never = <T,>() => new Promise<T>(() => {});

function fakePlugin(available: () => Promise<{ available: boolean }>) {
  const calls = { start: 0 };
  return {
    calls,
    plugin: {
      available,
      checkPermissions: async () => ({ speechRecognition: "granted" }),
      requestPermissions: async () => ({ speechRecognition: "granted" }),
      start: () => {
        calls.start++;
        return never();
      },
      stop: () => never<void>(),
      addListener: async () => ({ remove: () => undefined }),
    },
  };
}

async function mount() {
  const el = document.createElement("div");
  document.body.appendChild(el);
  const root = createRoot(el);
  await act(async () => {
    root.render(React.createElement(MicButton, { onResult: () => undefined }));
  });
  return { el, root };
}

const button = (el: Element) => el.querySelector("button");

beforeEach(() => {
  resetSharedSpeechState();
  document.body.innerHTML = "";
});
after(() => __setSpeechPluginForTests(undefined));

test("SSR / 静态导出的 HTML 里就有说话按钮（不依赖挂载后的检测）", () => {
  const html = renderToString(React.createElement(MicButton, { onResult: () => undefined }));
  assert.match(html, /<button/);
  assert.match(html, /点击开始说话/);
});

for (const [name, avail] of [
  ["available() 返回 false", async () => ({ available: false })],
  ["available() 一直挂起", () => never<{ available: boolean }>()],
  ["available() 报错", async () => Promise.reject(new Error("not implemented"))],
] as const) {
  test(`${name}：按钮照样显示，点了照样开始识别，停止后按钮还在`, async () => {
    const f = fakePlugin(avail as () => Promise<{ available: boolean }>);
    __setSpeechPluginForTests(f.plugin as never);
    const { el, root } = await mount();
    await act(async () => {
      await sleep(30);
    });
    assert.ok(button(el), "挂载后按钮存在");
    assert.match(button(el)!.textContent!, /点击开始说话/);
    await act(async () => {
      button(el)!.click();
      await sleep(30);
    });
    assert.equal(f.calls.start, 1, "调用了插件 start()");
    assert.match(button(el)!.textContent!, /聆听中/);
    await act(async () => {
      button(el)!.click();
    });
    assert.match(button(el)!.textContent!, /点击开始说话/);
    await act(async () => root.unmount());
  });
}

test("没有语音插件：按钮仍显示，点击后在按钮旁提示打字", async () => {
  __setSpeechPluginForTests(null);
  const { el, root } = await mount();
  assert.ok(button(el));
  await act(async () => {
    button(el)!.click();
    await sleep(30);
  });
  assert.ok(button(el), "点击后按钮还在");
  assert.ok(el.textContent!.includes(SPEECH_HINTS.NO_SERVICE));
  await act(async () => root.unmount());
});
