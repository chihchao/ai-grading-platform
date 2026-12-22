import type { Metadata, Viewport } from "next";
import { Huninn, Noto_Sans_TC } from "next/font/google";
import "./globals.css";

const title = Huninn({ weight: "400", subsets: ["latin"], variable: "--font-title", preload: false, adjustFontFallback: false });
const body = Noto_Sans_TC({ subsets: ["latin"], variable: "--font-body", preload: false });

export const metadata: Metadata = {
  title: { default: "AI 評分冒險公會", template: "%s｜AI 評分冒險公會" },
  description: "上傳作業、由 AI 評分回饋，在課程島嶼上累積經驗值與徽章。",
};

export const viewport: Viewport = {
  themeColor: [
    { media: "(prefers-color-scheme: light)", color: "#f6efe2" },
    { media: "(prefers-color-scheme: dark)", color: "#16130f" },
  ],
};

// Server Action 與背景評分（after）共用這個上限；Vercel Hobby 最多 300 秒（SPEC 1）
export const maxDuration = 300;

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="zh-Hant" className={`${title.variable} ${body.variable} h-full`}>
      <body className="flex min-h-full flex-col">{children}</body>
    </html>
  );
}
