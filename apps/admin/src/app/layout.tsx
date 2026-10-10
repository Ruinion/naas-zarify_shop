import type { Metadata } from 'next';
import { Inter } from 'next/font/google';
import { AntdRegistry } from '@ant-design/nextjs-registry';
import { Providers } from '@/components/Providers';
import './globals.css';

// Single, app-wide typeface shared with the buyer storefront and mobile app.
// Exposed as --font-app and consumed by both globals.css and the Antd theme.
const appFont = Inter({
  subsets: ['latin', 'cyrillic'],
  weight: ['400', '500', '600', '700'],
  variable: '--font-app',
});

export const metadata: Metadata = {
  title: 'Naas-Zarify — Admin',
  description: 'Wholesale B2B Store — Admin Panel',
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="ru" className={appFont.variable} suppressHydrationWarning>
      <head>
        {/* Apply saved theme before paint — prevents flash of wrong theme on reload. */}
        <script dangerouslySetInnerHTML={{ __html:
          "try{var t=localStorage.getItem('zarify-theme');document.documentElement.dataset.theme=(t==='light')?'light':'dark';}catch(e){document.documentElement.dataset.theme='dark';}"
        }} />
      </head>
      <body>
        <AntdRegistry>
          <Providers>
            {children}
          </Providers>
        </AntdRegistry>
      </body>
    </html>
  );
}
