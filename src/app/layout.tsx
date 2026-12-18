import type { Metadata, Viewport } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "頌主聖誕2026｜魔法拍貼 × 點亮聖誕樹",
  description:
    "歡迎來到頌主堂！掃碼製作專屬聖誕拍立得、可愛角色卡片或手指塗鴉，一起掛上發光吊飾點亮聖誕樹，分享以馬內利的平安與祝福！",
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  themeColor: "#064e3b",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="zh-Hant">
      <body className="antialiased min-h-screen bg-[#f8faf8] text-slate-900">
        {children}
      </body>
    </html>
  );
}
