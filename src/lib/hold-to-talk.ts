/**
 * Small press-to-talk session for the mic button.
 * Never awaits a hanging plugin stop(); results arrive via partialResults.
 */

export const SPEECH_LANG = "en-US";

export const NO_SPEECH_HINT =
  "没有识别到内容，请再说一次或改用文字输入。";
export const PERMISSION_HINT =
  "麦克风权限被拒绝，请在系统设置中允许，或改用文字输入。";
export const START_FAIL_HINT =
  "无法启动语音识别，请改用文字输入。";
export const UNSUPPORTED_HINT =
  "当前设备不支持语音识别，请改用文字输入。";

export type SpeechStartOpts = {
  language: string;
  maxResults: number;
  prompt: string;
  partialResults: boolean;
  popup: boolean;
};

export const NATIVE_START_OPTS: SpeechStartOpts = {
  language: SPEECH_LANG,
  maxResults: 5,
  prompt: "请开始说话",
  partialResults: true,
  popup: false,
};

export type HoldToTalkBridge = {
  start: (opts: SpeechStartOpts) => Promise<unknown>;
  /** May never resolve — callers must not await this. */
  stop: () => Promise<unknown> | void;
  addPartialListener: (
    cb: (matches: string[]) => void,
  ) => Promise<() => void> | (() => void);
  addErrorListener?: (
    cb: (message: string) => void,
  ) => Promise<() => void> | (() => void);
  ensurePermission?: () => Promise<boolean>;
};

export type HoldToTalkState = {
  /** True only while the finger is down (press until release). */
  holding: boolean;
  /** UI listening state; always cleared immediately on release. */
  listening: boolean;
  partialText: string;
  hint: string;
};

export type HoldToTalkOptions = {
  graceMs?: number;
  onState?: (s: HoldToTalkState) => void;
  onResult?: (text: string) => void;
  sleep?: (ms: number) => Promise<void>;
};

const DEFAULT_GRACE_MS = 500;

export function hintFromStartError(err: unknown): string {
  const msg = err instanceof Error ? err.message : String(err || "");
  if (/permission|denied|Missing permission|权限/i.test(msg)) {
    return PERMISSION_HINT;
  }
  if (/not available|unavailable|NOT_AVAILABLE|不支持/i.test(msg)) {
    return UNSUPPORTED_HINT;
  }
  return START_FAIL_HINT;
}

export function hintFromEngineError(codeOrMessage: string): string {
  const msg = codeOrMessage || "";
  if (/not-allowed|service-not-allowed|permission|denied|权限/i.test(msg)) {
    return PERMISSION_HINT;
  }
  if (/network/i.test(msg)) {
    return "语音识别暂时不可用，请改用文字输入。";
  }
  if (/no.?speech|no.?match|speech.?timeout|没有识别/i.test(msg)) {
    return NO_SPEECH_HINT;
  }
  if (/not available|unavailable|不支持/i.test(msg)) {
    return UNSUPPORTED_HINT;
  }
  return START_FAIL_HINT;
}

function pickBestText(matches?: string[]): string {
  for (const m of matches || []) {
    const t = String(m || "").trim();
    if (t) return t;
  }
  return "";
}

export function createHoldToTalkSession(
  bridge: HoldToTalkBridge,
  opts: HoldToTalkOptions = {},
) {
  const graceMs = opts.graceMs ?? DEFAULT_GRACE_MS;
  const sleep =
    opts.sleep ?? ((ms: number) => new Promise<void>((r) => setTimeout(r, ms)));

  let generation = 0;
  let released = true;
  let started = false;
  let stopCalledForGen = -1;
  let finishStartedForGen = -1;
  let lastText = "";
  let removeListeners: (() => void) | null = null;
  let state: HoldToTalkState = {
    holding: false,
    listening: false,
    partialText: "",
    hint: "",
  };

  function emit(patch: Partial<HoldToTalkState>) {
    state = { ...state, ...patch };
    opts.onState?.(state);
  }

  function fireStop(force = false) {
    if (!force && stopCalledForGen === generation) return;
    stopCalledForGen = generation;
    try {
      const p = bridge.stop();
      if (p && typeof (p as Promise<unknown>).then === "function") {
        void Promise.resolve(p).catch(() => undefined);
      }
    } catch {
      // ignore
    }
  }

  function detachListeners() {
    const rm = removeListeners;
    removeListeners = null;
    if (!rm) return;
    try {
      rm();
    } catch {
      // ignore
    }
  }

  function finish(gen: number) {
    if (gen !== generation) return;
    if (finishStartedForGen === gen) return;
    finishStartedForGen = gen;
    void (async () => {
      await sleep(graceMs);
      if (gen !== generation) return;
      detachListeners();
      const text = lastText.trim();
      const hint = text
        ? ""
        : started
          ? state.hint || NO_SPEECH_HINT
          : state.hint;
      emit({
        holding: false,
        listening: false,
        partialText: text,
        hint,
      });
      if (text) opts.onResult?.(text);
    })();
  }

  async function attachListeners(gen: number) {
    const cleanups: Array<() => void> = [];
    const partialRm = await bridge.addPartialListener((matches) => {
      if (gen !== generation) return;
      const t = pickBestText(matches);
      if (!t) return;
      lastText = t;
      emit({ partialText: t, hint: "" });
    });
    cleanups.push(partialRm);
    if (bridge.addErrorListener) {
      const errRm = await bridge.addErrorListener((message) => {
        if (gen !== generation) return;
        const hint = hintFromEngineError(message);
        if (lastText.trim()) return;
        emit({ hint });
      });
      cleanups.push(errRm);
    }
    removeListeners = () => {
      for (const rm of cleanups) {
        try {
          rm();
        } catch {
          // ignore
        }
      }
    };
  }

  async function press() {
    generation += 1;
    const gen = generation;
    released = false;
    started = false;
    lastText = "";
    stopCalledForGen = -1;
    finishStartedForGen = -1;
    detachListeners();
    emit({ holding: true, listening: true, partialText: "", hint: "" });

    if (bridge.ensurePermission) {
      let ok = false;
      try {
        ok = await bridge.ensurePermission();
      } catch {
        ok = false;
      }
      if (gen !== generation) return;
      if (!ok) {
        released = true;
        emit({
          holding: false,
          listening: false,
          partialText: "",
          hint: PERMISSION_HINT,
        });
        return;
      }
    }

    try {
      await attachListeners(gen);
    } catch {
      // Still attempt start(); results may arrive another way.
    }
    if (gen !== generation) {
      detachListeners();
      return;
    }

    if (released) {
      fireStop();
      finish(gen);
      return;
    }

    try {
      await bridge.start({ ...NATIVE_START_OPTS });
      started = true;
    } catch (err) {
      if (gen !== generation) return;
      detachListeners();
      emit({
        holding: false,
        listening: false,
        partialText: "",
        hint: hintFromStartError(err),
      });
      return;
    }

    if (gen !== generation) return;

    // Start may resolve after the finger already left. Stop again even if
    // release() already tried, because the recognizer may only have begun
    // once start() resolved (a stop sent earlier would have been a no-op).
    if (released) {
      fireStop(true);
      finish(gen);
    }
  }

  function release() {
    if (generation === 0) return;
    const gen = generation;
    released = true;
    // UI must leave the listening state at once, even if stop() hangs.
    emit({
      holding: false,
      listening: false,
      partialText: lastText,
      hint: state.hint,
    });
    fireStop();
    finish(gen);
  }

  function destroy() {
    generation += 1;
    released = true;
    fireStop();
    detachListeners();
    emit({
      holding: false,
      listening: false,
      partialText: lastText,
      hint: "",
    });
  }

  return {
    press,
    release,
    destroy,
    getState: () => state,
  };
}

export type HoldToTalkSession = ReturnType<typeof createHoldToTalkSession>;
