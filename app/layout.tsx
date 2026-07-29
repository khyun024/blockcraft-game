import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "BlockCraft — 나만의 블록 세계",
  description: "짓고, 캐고, 마음껏 탐험하는 브라우저 블록 게임",
};

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="ko">
      <body>{children}</body>
    </html>
  );
}
