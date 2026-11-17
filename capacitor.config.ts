import type { CapacitorConfig } from '@capacitor/cli';

const config: CapacitorConfig = {
  appId: 'com.lingualoop.ai',
  appName: 'LinguaLoop AI',
  webDir: 'out',
  plugins: {
    // 用原生网络请求调用用户填写的 AI 接口，避免部分 OpenAI 兼容服务不支持浏览器跨域（CORS）
    CapacitorHttp: {
      enabled: true,
    },
  },
};

export default config;
