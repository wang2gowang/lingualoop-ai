# LinguaLoop AI · 离线安卓 APK 改造报告

## 改了什么

1. **纯前端静态导出**
   - `next.config.ts`：`output: 'export'`、`images.unoptimized`、`trailingSlash: true`
   - `npm run build` 产出 `out/`，可用 Capacitor 打包
   - 删除全部 `src/app/api/**` 路由、SQLite（`better-sqlite3`）、JWT Cookie（`jose` / `bcryptjs`）与 `scripts/init-db.ts`

2. **本地数据层（IndexedDB + Dexie）**
   - 库名 `lingualoop`，表覆盖原 SQLite 结构：用户、能力画像、词库 / 用户词汇与 SRS、学习记录、每日任务、阅读 / 听力材料、口语会话、错误记录、入学测试会话
   - 刷新或关掉 App 再打开，数据仍在本机

3. **本地账号**
   - 注册 / 登录在设备完成；密码用 WebCrypto **PBKDF2**（100k 次、SHA-256）加盐哈希存 IndexedDB
   - 登录态存 `localStorage`（`ll_session_user`）；支持多账号、退出登录；登录页可点选本机已有账号填邮箱

4. **V1 功能保留（全部改走客户端 `src/lib/local-api.ts`）**
   - 自适应入学测试、六维 CEFR 估计、每日计划（15/30/60）、间隔复习（0/1/3/7/14/30）、听说读写语法词汇练习、规则评分本地回退
   - **AI**：在「我的」填写 OpenAI 兼容 Base URL / Key / 模型（存 `localStorage`）；有 Key 则前端直连；无 Key 走种子内容 + 规则纠错

5. **Capacitor Android**
   - `@capacitor/core` / `cli` / `android`；`appId`=`com.lingualoop.ai`，`appName`=`LinguaLoop AI`，`webDir`=`out`
   - 已执行 `npx cap add android` 与 `npx cap sync android`
   - `AndroidManifest`：`INTERNET`、`RECORD_AUDIO`（及音频设置相关权限）
   - 脚本：`"apk:sync": "next build && npx cap sync android"`
   - **未**在本机安装 Java / Android SDK，**未**跑 gradle（按任务要求，APK 在别处编译）

6. **语音识别降级（网页）**
   - 浏览器无 Speech Recognition 或权限 / 服务失败时，界面提示并可文字输入，不崩溃

7. **原生 TTS / 语音识别（APK 音频修复）**
   - 原因：安卓 WebView 无 `window.speechSynthesis`，原 `src/lib/speech.ts` 直接 return，听力 / 词汇朗读无声；Web Speech Recognition 在 WebView 通常也不可用
   - 依赖：`@capacitor-community/text-to-speech@8.0.2`（Capacitor 8）、`@capacitor-community/speech-recognition@7.0.1`
   - `Capacitor.isNativePlatform()` 时：朗读走原生 TTS（`en-US`、保留语速、可 stop）；识别走原生插件并运行时申请麦克风权限
   - 网页环境仍用 `speechSynthesis` / Web Speech API
   - 无英文 TTS 语音包时中文提示引导安装 Google 文字转语音 / English (US) 语音包，不静默失败
   - `SpeakButton` / `MicButton` 改为 async；听力、词汇、阅读、口语、入学测试等页面均经上述组件走新封装

## 数据怎么存

| 内容 | 位置 |
|------|------|
| 用户、画像、任务、材料、SRS、口语等业务数据 | IndexedDB（Dexie，`lingualoop`） |
| 当前登录用户 | `localStorage` → `ll_session_user` |
| AI Base URL / Key / 模型 | `localStorage` → `ll_ai_settings` |
| 入学测试报告临时展示 | `sessionStorage` → `ll_report` |

## 如何构建与同步

```bash
npm install
npm run build          # 生成 out/，确认 out/index.html
npx cap sync android   # 或 npm run apk:sync
# 在有 Android SDK 的环境用 Android Studio / gradle 打 APK
```

## 已知限制

- **无服务端**：账号不能跨设备同步；卸载 App 或清除站点数据会丢本地库
- **原生 TTS**：依赖系统文字转语音引擎与英文语音包；未安装时会提示，需用户自行到系统设置下载；音质 / 语速因机型与引擎而异
- **原生语音识别**：依赖 Google 语音服务等系统能力，部分 ROM / 无 GMS 设备可能不可用；不可用时已降级为文字输入
- **网页 Web Speech**：浏览器环境仍受 WebView / 浏览器实现限制
- **AI Key 在端上**：填 Key 后请求从设备直连第三方；存在泄露风险，仅建议个人自用
- **CORS**：部分自建 OpenAI 兼容网关需允许浏览器跨域，否则会自动回退本地内容
- **本仓库未产出 `.apk` 二进制**：仅准备好 `android/` 工程与静态资源；本机未装 Java / Android SDK，未跑 gradle
- 原 `scripts/acceptance-test.mjs` 面向旧 HTTP API，离线版未再跑该脚本

## 验证结果（本机）

- `npm run build` 成功
- `out/index.html` 存在
- `npx cap sync android` 成功（含 TTS / Speech Recognition 原生插件）
- `android/` 目录已生成，且 Manifest 含麦克风 / 网络权限
- 变更已提交到 `apk` 分支
