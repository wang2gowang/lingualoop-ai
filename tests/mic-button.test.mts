/**
 * MicButton stays visible on first paint and never hides behind available().
 */
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import React, { createElement } from "react";
import { renderToString } from "react-dom/server";
import { test } from "node:test";
import { MIC_IDLE_LABEL, MicButton } from "../src/components/MicButton.tsx";

(globalThis as unknown as { React: typeof React }).React = React;

test("MicButton is visible on first paint, not gated by a detection message", () => {
  const html = renderToString(createElement(MicButton, { onResult: () => {} }));
  assert.match(html, /按住说话/);
  assert.ok(html.includes(MIC_IDLE_LABEL));
  assert.doesNotMatch(html, /正在检测语音识别/);
  assert.match(html, /<button/i);
});

test("MicButton source does not hide the button when available() is false", () => {
  const src = readFileSync(new URL("../src/components/MicButton.tsx", import.meta.url), "utf8");
  assert.doesNotMatch(src, /isNativeSpeechAvailable/);
  assert.doesNotMatch(src, /available\s*\(/);
  assert.doesNotMatch(src, /正在检测语音识别/);
  assert.match(src, /MIC_IDLE_LABEL|按住说话/);
});
