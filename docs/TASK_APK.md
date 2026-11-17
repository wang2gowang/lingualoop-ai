# 任务：把 LinguaLoop AI 做成可离线运行的安卓 APK（在 apk 分支上）

背景：当前项目是 Next.js + SQLite + JWT Cookie 的 Web App（见 docs/PRD.txt、docs/REPORT.md）。用户想在安卓手机上直接安装 APK 使用，手机上没有服务器。

目标：
1. 改成纯前端可静态导出（next.config: output: 'export', images unoptimized, trailingSlash: true），`npm run build` 产出 `out/` 目录。删除/替换所有 API routes、服务端代码、better-sqlite3、cookie 鉴权的依赖。
2. 数据全部存在设备本地：用 IndexedDB（可用 idb 或 Dexie）或 localStorage 封装一个数据层，替代原 SQLite 表（用户、测评结果、能力画像、每日计划、词汇/SRS 复习记录、学习记录等）。刷新、关掉 App 再打开，数据不丢。
3. 本地账号：注册/登录在设备上完成，密码用 WebCrypto PBKDF2 加盐哈希保存，登录状态存本地；支持多账号、退出登录。
4. 保留所有 V1 功能：自适应测评、六维能力画像（CEFR 估计）、每日计划（15/30/60 分钟）、间隔复习（0/1/3/7/14/30 天）、听说读写语法词汇练习、规则评分的本地回退。AI 调用：如果设置页里用户填了 OpenAI 兼容的 API 地址和 Key（存本地），就从前端直接调用；没填就完全走本地内容和规则评分。界面中文、学习内容英文，保持原样式。
5. 加 Capacitor：安装 @capacitor/core @capacitor/cli @capacitor/android，appId `com.lingualoop.ai`，appName `LinguaLoop AI`，webDir `out`，执行 `npx cap add android` 和 `npx cap sync android`。在 AndroidManifest 里加 RECORD_AUDIO 和 INTERNET 权限（口语练习用麦克风、TTS 用浏览器语音）。如果 Web Speech 识别在 WebView 不可用，界面要优雅提示并允许文字输入代替，不能崩。
6. 在 package.json 加脚本 `"apk:sync": "next build && npx cap sync android"`。
7. 不要安装 Java 或 Android SDK，不要运行 gradle（电脑磁盘空间很紧张，只剩约 8GB），APK 会在别处编译。不要留下运行中的 dev server。
8. 确认 `npm run build` 成功、`out/index.html` 存在、`android/` 目录已生成。git commit 到 apk 分支。
9. 完成后用中文写 docs/REPORT_APK.md：改了什么、数据怎么存、已知限制。
