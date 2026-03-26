import type { Metadata } from 'next';
import './globals.css';

export const metadata: Metadata = {
  title: '行程规划 · 飞猪酒店预订',
  description: '输入出发地和目的地，AI 自动生成行程，并直接预订推荐酒店',
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="zh-CN">
      <body className="min-h-screen bg-slate-50 antialiased">{children}</body>
    </html>
  );
}
