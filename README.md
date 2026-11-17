# LinguaLoop AI

AI 原生英语学习应用（手机优先，可离线 APK）。根据入学测试建立六维能力画像，每日生成个性化学习计划，覆盖词汇、阅读、听力、口语与间隔复习。

当前 `apk` 分支为 **纯前端静态导出 + Capacitor Android**，数据存本机 IndexedDB，无需服务器。

## 环境要求

- Node.js 22+
- npm
- 打 APK 时另需 Android SDK / Android Studio（本仓库不强制本机安装）

## 快速开始（Web 静态）

```bash
npm install
npm run build
npm start   # 静态托管 out/
```

开发调试：

```bash
npm run dev
```

## 安卓同步

```bash
npm run apk:sync   # next build && npx cap sync android
```

然后在有 Android SDK 的环境用 Android Studio 打开 `android/` 编译 APK。

## AI 配置

在 App「我的」页填写 OpenAI 兼容的 Base URL / API Key / 模型。密钥仅保存在本机 `localStorage`。未填写时使用内置种子内容与规则评分，可完整离线使用。

## 主要功能（V1）

1. 本机注册登录（WebCrypto PBKDF2 + IndexedDB，支持多账号）
2. 自适应入学测试（六项技能、难度随对错升降）
3. 个人能力报告（CEFR 风格估计）
4. 每日个性化任务计划（15/30/60 分钟）
5. 阅读 / 听力 / 词汇 / 口语陪练 / 错误与单词复习
6. 间隔重复（0/1/3/7/14/30 天）与学后画像更新

界面文案为中文，学习内容为英文。

## 更多说明

见 `docs/REPORT_APK.md`、`docs/PRD.txt`。
