import type { Metadata } from 'next';
import { Inter } from 'next/font/google';
import { AntdRegistry } from '@ant-design/nextjs-registry';
import { ConfigProvider } from 'antd';
import { theme } from '@/theme';
import './globals.css';

// Single, app-wide typeface shared with the buyer storefront and mobile app.
// Exposed as --font-app and consumed by both globals.css and the Antd theme.
const appFont = Inter({
  subsets: ['latin', 'cyrillic'],
  weight: ['400', '500', '600', '700'],
  variable: '--font-app',
});

export const metadata: Metadata = {
  title: 'Zarify Shop — Admin',
  description: 'Wholesale B2B Store — Admin Panel',
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="ru" className={appFont.variable}>
      <body>
        <AntdRegistry>
          <ConfigProvider theme={theme}>
            {children}
          </ConfigProvider>
        </AntdRegistry>
      </body>
    </html>
  );
}
