import './globals.css';
import type { Metadata } from 'next';
import { ToastProvider } from '@cs/shared-ui';

export const metadata: Metadata = {
  title: '客户后台 · CS',
  description: 'Tenant administration console',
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
