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

---

## v3（1.3.0）：题目动态刷新 + 自适应难度 + 掌握度追踪

### 改了什么
- **知识点掌握度**：词汇（每个单词）、语法（18 个语法点，A1 be 动词到 C2 虚拟语气）、阅读/听力（细节、主旨、推理、词义、数字时间）、写作（中译英、短文表达）、口语（跟读、口头回答）都按知识点单独记录：难度、作答次数、正确率、连续答对、最近作答、间隔复习阶段、掌握状态（未学 / 学习中 / 基本掌握 / 完全掌握）。
- **完全掌握的标准**：当前难度连续答对 ≥3 次、总正确率 ≥75%，并且通过到 SRS 第 4 阶（0/1/3/7 天的间隔复习都答对）。同一天刷再多也不会直接“完全掌握”。答错会退回“学习中”、当天重新复习。
- **实时难度调整**：每答一题更新能力值（类 Elo 模型，刻度 1.0–6.99 对应 A1–C2 及子级），下一题目标难度让理论正确率约 78%，再按最近 12 题正确率微调，保持在 70–85%。连续答对 3 题加难度；连续答错 2 题降难度，并插入讲解 + 同知识点的基础题。答错的题本组稍后会再出一次。能力值跨过整级时自动同步到六维能力画像。
- **AI 出题**：在「我的」页填了 API 后，六类题都按「当前水平 + 薄弱/未掌握知识点 + 目标难度」实时生成，并要求严格 JSON，用 zod 逐题校验（选项去重、答案下标、字段长度等），不合格的题丢掉，不够的用本地题库补齐。会把最近做过的题发给 AI 让它避开，同时用题目指纹去重。做题时会在后台预生成下一组并缓存（12 小时内、难度相差不大时直接用）。写作和口语回答也由 AI 批改（同样 zod 校验），失败时用本地规则评分。阅读/听力页的 AI 材料也加了校验，本地材料会轮换。
- **本地题库（没配 AI 时）**：词库从 32 个扩充到约 130 个（A1–C2）；语法 18 个参数化模板；阅读/听力有人物介绍、活动通知、车站/商店/预约对话等参数化模板，加上 B1–C2 分级短文；写作 17 个翻译句 + 9 个短文题；口语跟读句和问答题。用题目指纹（最近 400 题）去重，本级别题做完才会出“旧题回顾”。
- **错题循环**：答错的题进入「复习」页的错误记录；对应知识点到期时，下一组会先把原题拿出来重做，再出同知识点的新题，直到完全掌握才不再重点安排。词汇题的结果也同步到原来的单词复习（SRS）。复习页新增“未掌握知识点到期复习”入口。
- **每日计划**：按每项能力的能力值、待复习知识点数、近期正确率算权重，薄弱项分到更多时间（15/30/60 分钟分别安排 3/4/6 项 + 复习）。以前没有任务的语法、写作现在也会排进计划。首页和学习页有「再来一组」，按最新掌握度追加 2 项最薄弱的练习；每组练习做完也可以直接再来一组。
- **新页面**：「自适应练习」页（/practice），学习页可直接进入六类练习；能力画像页新增每项能力的进度、正确率和知识点掌握列表。
- **AI 调用**：前端直接请求用户填写的 OpenAI 兼容接口，25 秒超时（abort + 计时双保险），401/403/404/429/5xx/超时/网络/格式错误都有中文提示；日志和提示里会把 Key 脱敏，不会输出 Key。「我的」页加了「测试连接」按钮。开启了 Capacitor 原生 HTTP，避免部分服务不支持浏览器跨域。
- **数据迁移**：IndexedDB 升级到 v2，只新增 4 张表（知识点、能力状态、做题记录、预生成缓存），原有账号、画像、单词、学习记录、错题全部保留。老用户第一次使用时，会按原来的六项 CEFR 初始化能力值，把已有单词复习记录导入为词汇知识点，把分级测试的薄弱语法导入为语法知识点。重新做分级测评会重置能力值，知识点记录保留。
- 版本号改为 versionCode 3 / 1.3.0，签名和之前一样（同一个 debug keystore），可以直接覆盖安装。

### 测试
- `npm test`（tests/adaptive.test.mts，fake-indexeddb + 模拟 AI 接口），11 项全部通过：旧库迁移不丢数据；模拟不同水平的学习者做 400 题，后 200 题正确率 71–77%；连续对/错升降难度并触发补救题；同一天不能完全掌握、按 1/3/7 天复习后才完全掌握；六类题在 6 个难度都能出题、结构合法，5 组语法题 40 道不重复；无 AI 时走本地题库、不发网络请求；错题进复习、下一组原题重做；写作/口语本地评分；每日计划按薄弱度分配 + 再来一组；模拟 AI 正常出题时不合法的题被丢弃、预生成缓存生效；AI 返回 500 / 网络错误 / 非 JSON / 超时都会回退本地题库并给出中文提示，日志里没有 Key。
- `npm run lint`、`npm run build`、`npx cap sync android`、`./gradlew assembleDebug` 均成功。

### 已知限制
- 本地题库虽然扩充了，但量仍有限（尤其 B2 以上的阅读/听力短文），长期使用会出现“旧题回顾”；想要源源不断的新题需要配置 AI。
- AI 出题质量取决于所用模型，虽然有格式校验，但无法自动保证每道题的答案 100% 正确。
- 没配 AI 时，写作和口语回答是规则评分（关键词覆盖、长度、常见语法错误），比较粗略；跟读题按识别文字吻合度打分，不评发音细节。
- 能力值在 A1 最低端测不准（题目难度到 1.0 就到底了）。
- 掌握度数据只在本机，换手机或清除数据会丢失。
- 浏览器跨域：已在 App 里开启原生 HTTP；如果在电脑浏览器里跑网页版，个别不支持 CORS 的 AI 服务可能连不上。
- 只在模拟环境和编译层面验证，还没在真机上点一遍完整流程。

## v4（1.3.1）：修复“说话按钮一直显示 聆听中… 点击停止”

**根本原因**（读了 `@capacitor-community/speech-recognition@7.0.1` 的 Android 源码）：
1. 插件原生 `stop()` 方法里没有调用 `call.resolve()`，所以 JS 里 `await SpeechRecognition.stop()` 永远不会返回。旧代码点“停止”时先 `await stop()` 再复位界面，于是点了也停不下来。
2. 旧代码用 `popup:false, partialResults:false`，界面一直等 `start()` 返回。这种模式下 `start()` 只在系统识别服务回调 `onResults/onError` 时才返回；很多手机（尤其国产 ROM 自带的识别服务）不回调，界面就一直卡在“聆听中”，也拿不到文字。

**修复**：
- 新增 `src/lib/speech-session.ts`（SpeechController），所有说话按钮（口语陪练、分级测评口语题、练习里的跟读/口语题）都通过 `src/lib/speech.ts` → `MicButton` 用它。
- 开始前先 `available()` 检查、再检查/申请麦克风权限；不可用时显示中文提示“请直接打字”，不会卡住。
- 改用 `partialResults:true`：插件会立刻返回，识别文字通过 `partialResults` 事件实时显示，`listeningState` 事件判断说完；结束或组件卸载时移除监听。
- 界面状态从不等待插件的 Promise：点“停止”立即复位、保留已识别的文字；`stop()` 只顺带调用。
- 自动结束：有文字后静音 2.5 秒、最长 30 秒、开始后 8 秒没有任何反应，都会自动结束；任何报错都会复位并给中文提示。
- 默认用应用内识别（不弹系统界面），因为插件的 popup 模式依赖手机上有“语音输入”界面（多数是 Google 应用提供），国产手机经常没有，而且没有时插件既不报错也不返回。应用内识别连续两次毫无反应时，自动切换到系统语音输入界面（popup）；如果系统界面也没弹出来，点停止即可复位并切回。
- 识别到的文字填进口语陪练输入框；跟读题的文字填进答题框，提交后按原来的本地相似度评分。
- AI 设置和 AI 接口代码没有改动。

**测试**：`npm test` 共 25 项全部通过（新增 14 项语音测试，模拟 start()/stop() 永不返回的插件）；lint、build、`cap sync`、`assembleDebug` 通过。
版本 1.3.1（versionCode 4），签名与之前相同，可直接覆盖安装。需要真机验证：说话 → 实时出字 → 停顿自动结束；中途点停止；拒绝麦克风权限；没有识别服务的手机。

## v5（1.3.2）：修复“所有说话按钮都不见了”

**原因**：v4 的 `MicButton` 挂载后先调用 `available()` 做预检查：检测期间只显示“正在检测语音识别…”，`available()` 返回 false、超时（4 秒）或报错时，直接把按钮换成“没有语音识别服务，请打字”的提示。不少国产手机上 `available()` 会返回 false 或不返回，但实际能识别（v1–v3 没有这个预检查，所以按钮一直在、也能用）。另外 `SpeechController.start()` 也会在 `available()` 为 false 时直接放弃，权限检查出错时也会放弃；静态导出的页面里一开始也没有按钮（要等挂载后的检测完成）。

**修复**：
- 说话按钮在所有地方（口语陪练、分级测评口语题、练习里的跟读 / 口语题）**永远显示**，不再根据 `available()`、权限或平台做预检查，也不等挂载完成（服务端渲染的 HTML 里就有按钮）；控制器在首次点击时按需创建。
- `available()` 只作参考：不等待、不因 false / 挂起 / 报错而放弃，照样调用 `start()`；只有在“毫无反应”时用它给出更准确的提示（新增提示“语音识别没有反应，可能这台手机缺少语音识别服务…或直接打字”）。
- 权限：只有明确被拒绝（denied）才停下并提示；检查权限本身出错 / 超时就直接尝试 `start()`，由插件报错给出中文提示。
- 启动失败、没有反应（看门狗）、系统语音界面回退失败时，在按钮下方显示中文“请直接打字”提示，按钮保留。
- 原生插件判断改为 `isNativePlatform()` 或平台为 android 或插件已注册；拿不到插件时不再永久缓存 null，下次点击会重试。
- v4 的“点停止立即复位、保留已识别文字、静音/最长 30 秒自动结束、popup 回退”全部保留。

**测试**：`npm test` 共 33 项全部通过。`tests/speech.test.mts` 改为验证 `available()` 为 false / 挂起 / 报错时仍会 `start()` 并能识别、停止；新增 `tests/mic-button.test.mts`（jsdom）验证 SSR 输出里有按钮，`available()` 为 false / 挂起 / 报错时按钮都显示且点了能开始、停止后按钮还在，没有插件时按钮仍在并提示打字。lint、build、`cap sync`、`assembleDebug` 均通过。

版本 1.3.2（versionCode 5），签名与之前相同，可直接覆盖安装。需要真机验证：三个页面都能看到 🎤 按钮；点了能识别；没有识别服务的手机上点了会提示打字。

## v6（1.3.3）：语音输入改回第一版（v1.3.0）

**原因**：用户反馈 v5 的说话按钮虽然能点，但识别不出任何语音。按用户要求，**只把语音输入（语音识别 / 🎤 按钮）恢复成第一次在手机上用的版本**（提交 `40cb7d6`，v1.3.0，按钮显示“聆听中… 点击停止”的那一版），其他功能全部保留 HEAD 的版本。

**改动**：
- `src/lib/speech.ts`、`src/components/MicButton.tsx` 恢复为 `40cb7d6` 的内容。朗读（TTS）部分在 v4/v5 中从未改动，与 HEAD 完全一致，朗读照常可用。
- 删除 `src/lib/speech-session.ts`（SpeechController，已无任何地方使用）。
- 删除只针对 v4/v5 语音控制器的测试 `tests/speech.test.mts`、`tests/mic-button.test.mts`；`package.json` / `package-lock.json` 恢复为 `40cb7d6`（测试脚本只跑 `tests/adaptive.test.mts`，去掉仅测试用的 `jsdom` 依赖）。语音插件版本未变（`@capacitor-community/speech-recognition` 7.0.1）。
- 调用语音识别的页面（口语陪练、分级测评、练习）自 v1.3.0 以来没有改过，无需恢复。
- 自适应学习、AI 出题 / 批改、AI 设置等全部保持 HEAD 不变。

**注意**：这就是 v3 的语音输入，所以 v3 里“有的手机点停止后一直停在‘聆听中’”的老问题也会回来（v4/v5 修的就是这个）。如果再遇到，需要换别的方式修，不能直接用 v4/v5 的方案。

**测试**：lint 通过；`npm test` 共 11 项全部通过；build、`cap sync`、`assembleDebug` 均通过。

版本 1.3.3（versionCode 6），签名与之前相同（同一 debug keystore），可直接覆盖安装，数据保留。


## v7（1.3.4）：按住说话、松开自动识别，修好“聆听中”卡住

**原因**：`@capacitor-community/speech-recognition@7.0.1` 的 Android `stop()` 从未 `call.resolve()`，JS 里 `await stop()` 会永远挂起；再用 `partialResults: false` 时，`start()` 要等系统 `onResults`/`onError`，不少手机一直不回调，按钮就停在“聆听中… 点击停止”。

**改动**：
- 说话按钮改成 **按住说话、松开结束并自动识别**（口语陪练、分级测评、练习页共用同一个 `MicButton`）。空闲文案是「🎤 按住说话」，按住时显示「松开结束」，可显示实时识别文字。用 Pointer Events + `setPointerCapture`，手指滑出按钮松手也算结束；忽略随后的 `click`，避免又开一轮。
- 识别改用 `partialResults: true, popup: false`：先注册 `partialResults` 监听再 `start()`。松开后界面立刻离开聆听状态，`stop()` 只 fire-and-forget，再等约 500ms 收取最终结果；没识别到就提示再说一次或打字。按得很快、`start()` 在松手之后才返回时，也会再发一次 `stop()`，避免僵尸监听。
- 按钮始终显示，不再用 `available()` 预检查或“正在检测语音识别…”把按钮藏起来。权限在第一次按下时申请。语言仍是 `en-US`。网页版用 Web Speech API 做同样的按住说话。
- 给插件 `SpeechRecognition.java` 的 `stop()` 打了补丁：`stopListening()` 之后调用 `call.resolve()`（未在听也 resolve，只在异常时 reject），并通知 `listeningState: stopped`。用 `patch-package` 固化（`patches/` + `postinstall` / `apk:sync` 会自动重放），避免以后 `npm install` / `cap sync` 把修复冲掉。
- 应用 `AndroidManifest` 补了 `RecognitionService` 的 `<queries>`，保证 Android 11+ 能看见识别服务。
- 朗读（TTS）、自适应出题、AI 设置未改。

**测试**：`npm test`（自适应原有测试 + 新增语音会话 / 按钮测试）。模拟 `stop()` 永不返回时，松开后界面立刻回到空闲并交出识别文字；快速按放在 `start()` 返回后仍会 stop。未能在真机上实测。

版本 1.3.4（versionCode 7），签名与之前相同（同一 debug keystore），可直接覆盖安装，数据保留。
