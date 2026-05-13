import './globals.css';
import type { Metadata } from 'next';
import { ToastProvider } from '@cs/shared-ui';

export const metadata: Metadata = {
  title: '客服工作台 · CS',
  description: 'Agent console for the AI-native customer service platform',
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="zh-CN">
      <body>
        <ToastProvider>{children}</ToastProvider>
      </body>
    </html>
  );
}
