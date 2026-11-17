import type { Metadata, Viewport } from "next";
import { DM_Sans, Fraunces, Noto_Sans_SC } from "next/font/google";
import "./globals.css";

const dmSans = DM_Sans({
  subsets: ["latin"],
  variable: "--font-dm",
});

const fraunces = Fraunces({
  subsets: ["latin"],
  variable: "--font-fraunces",
});

const notoSansSc = Noto_Sans_SC({
  subsets: ["latin"],
  weight: ["400", "500", "700"],
  variable: "--font-noto",
});

export const metadata: Metadata = {
  title: "LinguaLoop AI · 私人英语老师",
  description: "AI 原生个性化英语学习应用",
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  maximumScale: 1,
  themeColor: "#0f7a5f",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="zh-CN">
      <body
        className={`${dmSans.variable} ${fraunces.variable} ${notoSansSc.variable} antialiased`}
        style={{
          fontFamily:
            "var(--font-dm), var(--font-noto), 'Noto Sans SC', sans-serif",
        }}
      >
        <div className="app-shell">{children}</div>
      </body>
    </html>
  );
}
