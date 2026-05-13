import './globals.css';
import type { Metadata } from 'next';

export const metadata: Metadata = {
  title: '平台超管 · CS',
  description: 'Platform-level administration',
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="zh-CN">
      <body>{children}</body>
    </html>
  );
}
