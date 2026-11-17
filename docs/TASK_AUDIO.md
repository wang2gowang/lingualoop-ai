# 任务：修复 APK 里无法播放音频（朗读）的问题（apk 分支）

原因：src/lib/speech.ts 用的是 window.speechSynthesis / SpeechRecognition。安卓 WebView 里没有 speechSynthesis，所以函数直接 return，听力和单词朗读全都没声音；语音识别在 WebView 里通常也不可用。

要求：
1. 在 Capacitor 原生环境（Capacitor.isNativePlatform()）下，朗读改用原生 TTS 插件（优先 @capacitor-community/text-to-speech，选与 @capacitor/core 8.x 兼容的版本；不兼容就找兼容的替代或在 android/ 里写一个最小的本地 Capacitor 插件调用 android.speech.tts.TextToSpeech）。语言 en-US，支持调语速（保留现有的慢速/正常参数），支持停止。网页环境继续用 speechSynthesis。
2. 语音识别同理：原生环境用 @capacitor-community/speech-recognition（或兼容替代），en-US，运行时申请麦克风权限；不可用时优雅提示并可文字输入。
3. 如果手机没有英文 TTS 语音包，要给出中文提示（例如引导去系统设置安装 Google 文字转语音引擎/英文语音包），不要静默失败。
4. 检查所有调用朗读/识别的页面（听力、词汇、口语等），确保都走新的封装，并处理 async。
5. 运行 `npm run build` 和 `npx cap sync android`，确认成功。不要安装 Java/Android SDK，不要跑 gradle，不要留 dev server。git commit 到 apk 分支。
6. 用中文把改动和已知限制追加到 docs/REPORT_APK.md。
