/**
 * 语音识别会话控制器（纯逻辑，不依赖 React / 浏览器，便于单元测试）。
 *
 * 面向 @capacitor-community/speech-recognition 的插件接口（Web 端用同形状的适配器）。
 *
 * 关键原则：界面状态绝不等待插件的 Promise。
 *  - 该插件在 Android 上 stop() 从不 resolve（原生代码没有调用 call.resolve()），
 *    popup:false + partialResults:false 时 start() 只有在系统识别服务回调 onResults/onError
 *    之后才会 resolve，很多手机上会一直挂着；
 *  - 所以这里用 partialResults:true（start() 立即 resolve，结果走 partialResults 事件），
 *    用 listeningState 事件判断说完；stop() 只“顺带调用”，从不 await；
 *  - 看门狗：发起后一段时间没有任何事件、说完后静音、最长 30 秒，都会自动结束；
 *  - 用户点“停止”立即回到空闲状态，并保留已识别到的文字。
 */

export type ListenState = "idle" | "starting" | "listening" | "processing";
export type SpeechMode = "inline" | "popup";

type PermState = "granted" | "denied" | "prompt" | "prompt-with-rationale" | string;

export interface ListenerHandle {
  remove: () => Promise<void> | void;
}

/** @capacitor-community/speech-recognition 用到的接口子集 */
export interface SpeechPluginLike {
  available(): Promise<{ available: boolean }>;
  checkPermissions(): Promise<{ speechRecognition: PermState }>;
  requestPermissions(): Promise<{ speechRecognition: PermState }>;
  start(options?: {
    language?: string;
    maxResults?: number;
    prompt?: string;
    popup?: boolean;
    partialResults?: boolean;
  }): Promise<{ matches?: string[] } | void>;
  stop(): Promise<void>;
  addListener(
    eventName: "partialResults",
    fn: (data: { matches: string[] }) => void,
  ): Promise<ListenerHandle>;
  addListener(
    eventName: "listeningState",
    fn: (data: { status: "started" | "stopped" }) => void,
  ): Promise<ListenerHandle>;
}

export interface SpeechCallbacks {
  /** 状态变化；liveText 为当前已识别（含临时）的文字 */
  onState?: (state: ListenState, liveText: string) => void;
  /** 本次识别得到的文字（非空才回调） */
  onResult?: (text: string) => void;
  /** 中文提示（出错 / 没听清 / 不支持 / 切换模式） */
  onHint?: (hint: string) => void;
}

export interface SpeechOptions {
  language?: string;
  /** 最长聆听时间 */
  maxMs?: number;
  /** 发起后这么久没有任何事件（没开始说话、服务无响应）就结束 */
  noResponseMs?: number;
  /** 已有文字后，这么久没有新文字就自动结束 */
  silenceMs?: number;
  /** 录音结束 / 自动停止后，等待最终结果的宽限时间 */
  finalGraceMs?: number;
  /** 系统语音输入界面最长等待时间 */
  popupMaxMs?: number;
  /** available() / addListener() 等调用的超时 */
  callTimeoutMs?: number;
  /** 应用内识别连续几次“毫无反应”后切换到系统语音输入界面 */
  popupAfterNoEvents?: number;
}

export const SPEECH_HINTS = {
  NO_SERVICE:
    "这台手机没有可用的语音识别服务（不少国产手机默认没有），请直接在输入框里打字。也可以安装「Google」应用或带语音输入的输入法后再试。",
  PERMISSION:
    "麦克风权限被拒绝，请到系统设置 › 应用 › LinguaLoop AI › 权限 中允许麦克风，或直接打字。",
  NO_RESPONSE:
    "语音识别没有反应，可能这台手机缺少语音识别服务。可以再点一次 🎤 试试，或直接在输入框里打字。",
  NO_SPEECH: "没有听到声音，请靠近手机再说一次，或直接打字。",
  EMPTY: "没有识别到内容，请再说一次，或直接打字。",
  FAILED: "语音识别出错了，请再试一次，或直接打字。",
  SWITCH_POPUP:
    "应用内语音识别没有反应，已切换为系统语音输入界面，请再点一次 🎤 试试。",
  POPUP_FAILED:
    "系统语音输入界面没有弹出，已切回应用内识别；再点一次 🎤 试试，如果还是不行，请直接打字。",
} as const;

const MODE_KEY = "ll_speech_mode";

function loadMode(): SpeechMode {
  try {
    const v = globalThis.localStorage?.getItem(MODE_KEY);
    return v === "popup" ? "popup" : "inline";
  } catch {
    return "inline";
  }
}

function saveMode(m: SpeechMode) {
  try {
    globalThis.localStorage?.setItem(MODE_KEY, m);
  } catch {
    // ignore
  }
}

/** 同一台手机上所有语音按钮共用的模式记忆 */
const shared = {
  mode: null as SpeechMode | null,
  noEventFailures: 0,
  popupFailed: false,
};

export function resetSharedSpeechState() {
  shared.mode = null;
  shared.noEventFailures = 0;
  shared.popupFailed = false;
}

function currentMode(): SpeechMode {
  if (shared.mode === null) shared.mode = loadMode();
  return shared.mode;
}

function setMode(m: SpeechMode) {
  shared.mode = m;
  saveMode(m);
}

function withTimeout<T>(p: Promise<T>, ms: number): Promise<T> {
  return new Promise<T>((resolve, reject) => {
    const t = setTimeout(() => reject(new Error("timeout")), ms);
    p.then(
      (v) => {
        clearTimeout(t);
        resolve(v);
      },
      (e) => {
        clearTimeout(t);
        reject(e);
      },
    );
  });
}

/** 调用插件但不等待、不让异常冒出来（插件的 stop() 在 Android 上永远不会 resolve） */
function fireAndForget(fn: () => unknown) {
  try {
    const r = fn() as Promise<unknown> | undefined;
    if (r && typeof r.then === "function") r.then(undefined, () => undefined);
  } catch {
    // ignore
  }
}

function errText(e: unknown): string {
  if (e instanceof Error) return e.message;
  if (typeof e === "string") return e;
  if (e && typeof e === "object" && "message" in e) return String((e as { message: unknown }).message);
  return String(e ?? "");
}

export function hintForError(e: unknown): string {
  const m = errText(e).toLowerCase();
  if (m.includes("permission")) return SPEECH_HINTS.PERMISSION;
  if (m.includes("not available") || m.includes("unavailable") || m.includes("not implemented"))
    return SPEECH_HINTS.NO_SERVICE;
  if (m.includes("no speech") || m.includes("timeout")) return SPEECH_HINTS.NO_SPEECH;
  if (m.includes("no match") || m.includes("didn't understand")) return SPEECH_HINTS.EMPTY;
  if (m.includes("network")) return "语音识别需要联网，当前网络不可用，请检查网络后重试，或直接打字。";
  return SPEECH_HINTS.FAILED;
}

export class SpeechController {
  private state: ListenState = "idle";
  private session = 0;
  private text = "";
  private gotEvent = false;
  private handles: ListenerHandle[] = [];
  private timers = new Map<string, ReturnType<typeof setTimeout>>();
  private usingPopup = false;
  private disposed = false;
  private readonly o: Required<SpeechOptions>;

  constructor(
    private readonly getPlugin: () => Promise<SpeechPluginLike | null>,
    private readonly cb: SpeechCallbacks = {},
    opts: SpeechOptions = {},
  ) {
    this.o = {
      language: opts.language ?? "en-US",
      maxMs: opts.maxMs ?? 30000,
      noResponseMs: opts.noResponseMs ?? 8000,
      silenceMs: opts.silenceMs ?? 2500,
      finalGraceMs: opts.finalGraceMs ?? 1500,
      popupMaxMs: opts.popupMaxMs ?? 60000,
      callTimeoutMs: opts.callTimeoutMs ?? 4000,
      popupAfterNoEvents: opts.popupAfterNoEvents ?? 2,
    };
  }

  getState(): ListenState {
    return this.state;
  }

  isActive(): boolean {
    return this.state !== "idle";
  }

  getText(): string {
    return this.text.trim();
  }

  /**
   * 检测 available()（不申请权限）。仅供参考：不少国产手机 available() 返回 false 或一直不返回，
   * 但实际能识别。界面绝不能因为这里的结果隐藏 / 禁用说话按钮，start() 也不会因此放弃。
   */
  async probe(): Promise<{ supported: boolean; hint?: string }> {
    try {
      const p = await this.getPlugin();
      if (!p) return { supported: false, hint: SPEECH_HINTS.NO_SERVICE };
      const { available } = await withTimeout(p.available(), this.o.callTimeoutMs);
      return available ? { supported: true } : { supported: false, hint: SPEECH_HINTS.NO_SERVICE };
    } catch {
      return { supported: false, hint: SPEECH_HINTS.NO_SERVICE };
    }
  }

  /** 开始一次识别。返回的 Promise 只表示“发起完成”，从不等待识别结束。 */
  async start(): Promise<void> {
    if (this.disposed || this.state !== "idle") return;
    const sid = ++this.session;
    this.text = "";
    this.gotEvent = false;
    this.setState("starting");

    let plugin: SpeechPluginLike | null = null;
    try {
      plugin = await this.getPlugin();
    } catch {
      plugin = null;
    }
    if (sid !== this.session) return;
    if (!plugin) return this.finish({ hint: SPEECH_HINTS.NO_SERVICE });

    // available() 只作参考：不等待、不因为 false / 超时而放弃，照样调用 start()。
    // 结果只用来在“没有任何反应”时给出更准确的中文提示。
    this.advisoryUnavailable = false;
    fireAndForget(() =>
      withTimeout(plugin!.available(), this.o.callTimeoutMs).then(
        (r) => {
          if (sid === this.session && r && r.available === false) this.advisoryUnavailable = true;
        },
        () => {
          if (sid === this.session) this.advisoryUnavailable = true;
        },
      ),
    );

    // 权限：明确被拒绝才停下（并提示）；检查本身出错 / 超时就直接尝试 start()，由 start() 的报错给提示
    try {
      let perm = await withTimeout(plugin.checkPermissions(), this.o.callTimeoutMs);
      if (sid !== this.session) return;
      if (perm.speechRecognition !== "granted") {
        // 系统权限弹窗需要用户操作，这里不设超时；用户点“取消”会直接把界面复位
        perm = await plugin.requestPermissions();
        if (sid !== this.session) return;
      }
      if (perm.speechRecognition === "denied") return this.finish({ hint: SPEECH_HINTS.PERMISSION });
    } catch {
      if (sid !== this.session) return;
    }

    if (currentMode() === "popup") return this.startPopup(plugin, sid);
    return this.startInline(plugin, sid);
  }

  /** 用户点“停止”：立即复位并保留已识别的文字；插件的 stop() 只顺带调用、不等待。 */
  stop(): void {
    if (this.state === "idle") return;
    // 系统语音界面是全屏/模态的；还能点到“停止”说明它根本没弹出来
    if (this.usingPopup && this.state === "listening" && !this.text)
      return this.finish({ hint: SPEECH_HINTS.POPUP_FAILED, popupFailed: true });
    this.finish({ silentIfEmpty: true });
  }

  /** 组件卸载：静默结束，不回调结果 */
  dispose(): void {
    if (this.state !== "idle") this.finish({ silentIfEmpty: true, noResult: true, noHint: true });
    this.disposed = true;
  }

  // ---------------------------------------------------------------- inline

  private async startInline(plugin: SpeechPluginLike, sid: number) {
    this.plugin = plugin;
    try {
      const h1 = await withTimeout(
        plugin.addListener("partialResults", (d) => this.onMatches(sid, d?.matches)),
        this.o.callTimeoutMs,
      );
      this.trackHandle(sid, h1);
      const h2 = await withTimeout(
        plugin.addListener("listeningState", (d) => this.onListening(sid, d?.status)),
        this.o.callTimeoutMs,
      );
      this.trackHandle(sid, h2);
    } catch {
      if (sid !== this.session) return;
      return this.finish({ hint: SPEECH_HINTS.FAILED });
    }
    if (sid !== this.session) return;

    this.setState("listening");
    this.setTimer("max", this.o.maxMs, () => this.autoStop(sid));
    this.setTimer("noResponse", this.o.noResponseMs, () => this.onNoResponse(sid));

    // 不 await：partialResults:true 时插件会立刻 resolve；即使永远不 resolve 也不影响界面
    fireAndForget(() =>
      plugin
        .start({
          language: this.o.language,
          maxResults: 5,
          prompt: "Please speak English",
          partialResults: true,
          popup: false,
        })
        .then(
          (res) => {
            const m = (res as { matches?: string[] } | undefined)?.matches;
            if (m && m.length) this.onMatches(sid, m, true);
          },
          (e) => this.onError(sid, e),
        ),
    );
  }

  private plugin: SpeechPluginLike | null = null;
  /** available() 返回 false / 超时（仅参考） */
  private advisoryUnavailable = false;

  private trackHandle(sid: number, h: ListenerHandle) {
    if (sid !== this.session) {
      fireAndForget(() => h.remove());
      return;
    }
    this.handles.push(h);
  }

  private onMatches(sid: number, matches: string[] | undefined, final = false) {
    if (sid !== this.session || this.state === "idle") return;
    const t = (matches?.[0] ?? "").trim();
    this.gotEvent = true;
    shared.noEventFailures = 0;
    this.clearTimer("noResponse");
    if (t) this.text = t;
    if (final || this.state === "processing") {
      // 录音已结束后到达的结果就是最终结果
      if (this.text) return this.finish({});
    }
    this.emit();
    if (this.text && this.state === "listening") {
      this.setTimer("silence", this.o.silenceMs, () => this.autoStop(sid));
    }
  }

  private onListening(sid: number, status: string | undefined) {
    if (sid !== this.session || this.state === "idle") return;
    this.gotEvent = true;
    shared.noEventFailures = 0;
    this.clearTimer("noResponse");
    if (status === "stopped") {
      this.clearTimer("silence");
      this.setState("processing");
      this.setTimer("grace", this.o.finalGraceMs, () => {
        if (sid === this.session) this.finish({});
      });
    }
  }

  private onNoResponse(sid: number) {
    if (sid !== this.session || this.state === "idle" || this.gotEvent) return;
    shared.noEventFailures += 1;
    if (
      shared.noEventFailures >= this.o.popupAfterNoEvents &&
      !shared.popupFailed &&
      currentMode() === "inline"
    ) {
      shared.noEventFailures = 0;
      setMode("popup");
      return this.finish({ hint: SPEECH_HINTS.SWITCH_POPUP });
    }
    this.finish({ hint: this.advisoryUnavailable ? SPEECH_HINTS.NO_RESPONSE : SPEECH_HINTS.NO_SPEECH });
  }

  /** 静音 / 超时自动结束：请求原生停止，等最终结果一小会儿 */
  private autoStop(sid: number) {
    if (sid !== this.session || this.state === "idle") return;
    if (this.usingPopup) return this.finish({ hint: SPEECH_HINTS.POPUP_FAILED, popupFailed: true });
    this.clearTimer("silence");
    this.clearTimer("max");
    this.clearTimer("noResponse");
    const p = this.plugin;
    if (p) fireAndForget(() => p.stop());
    this.setState("processing");
    this.setTimer("grace", this.o.finalGraceMs, () => {
      if (sid === this.session) this.finish({});
    });
  }

  private onError(sid: number, e: unknown) {
    if (sid !== this.session || this.state === "idle") return;
    this.finish({ hint: this.text ? undefined : hintForError(e) });
  }

  // ---------------------------------------------------------------- popup

  private startPopup(plugin: SpeechPluginLike, sid: number) {
    this.plugin = plugin;
    this.usingPopup = true;
    this.setState("listening");
    // 系统界面被关掉却没有回调（或根本没弹出来）时兜底
    this.setTimer("max", this.o.popupMaxMs, () => this.autoStop(sid));
    fireAndForget(() =>
      plugin
        .start({
          language: this.o.language,
          maxResults: 5,
          prompt: "Please speak English",
          partialResults: false,
          popup: true,
        })
        .then(
          (res) => {
            if (sid !== this.session) return;
            const t = ((res as { matches?: string[] } | undefined)?.matches?.[0] ?? "").trim();
            this.text = t;
            this.finish({});
          },
          (e) => {
            if (sid !== this.session) return;
            const m = errText(e);
            // "0" = 用户关闭了系统语音界面（RESULT_CANCELED）
            if (m === "0") return this.finish({ silentIfEmpty: true });
            if (m.toLowerCase().includes("permission")) return this.finish({ hint: SPEECH_HINTS.PERMISSION });
            this.finish({ hint: SPEECH_HINTS.POPUP_FAILED, popupFailed: true });
          },
        ),
    );
  }

  // ---------------------------------------------------------------- common

  private finish(o: {
    hint?: string;
    silentIfEmpty?: boolean;
    noResult?: boolean;
    noHint?: boolean;
    popupFailed?: boolean;
  }) {
    if (this.state === "idle") return;
    const text = this.getText();
    this.clearTimers();
    this.session++; // 之后到达的事件 / Promise 一律忽略
    const handles = this.handles;
    this.handles = [];
    for (const h of handles) fireAndForget(() => h.remove());
    const p = this.plugin;
    if (p && !this.usingPopup) fireAndForget(() => p.stop());
    if (o.popupFailed) {
      shared.popupFailed = true;
      setMode("inline");
    }
    this.usingPopup = false;
    this.plugin = null;
    this.state = "idle";
    this.cb.onState?.("idle", text);
    if (text && !o.noResult) this.cb.onResult?.(text);
    if (o.noHint) return;
    if (o.hint) this.cb.onHint?.(o.hint);
    else if (!text && !o.silentIfEmpty) this.cb.onHint?.(SPEECH_HINTS.EMPTY);
    else this.cb.onHint?.("");
  }

  private setState(st: ListenState) {
    this.state = st;
    this.emit();
  }

  private emit() {
    this.cb.onState?.(this.state, this.getText());
  }

  private setTimer(name: string, ms: number, fn: () => void) {
    this.clearTimer(name);
    this.timers.set(
      name,
      setTimeout(() => {
        this.timers.delete(name);
        fn();
      }, ms),
    );
  }

  private clearTimer(name: string) {
    const t = this.timers.get(name);
    if (t) clearTimeout(t);
    this.timers.delete(name);
  }

  private clearTimers() {
    for (const t of this.timers.values()) clearTimeout(t);
    this.timers.clear();
  }
}
