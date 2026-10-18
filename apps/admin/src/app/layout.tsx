import type { Metadata } from 'next';
import { AntdRegistry } from '@ant-design/nextjs-registry';
import { Providers } from '@/components/Providers';
import { fontVariables } from '@/fonts';
import './globals.css';

export const metadata: Metadata = {
  title: 'Naas-Zarify — Admin',
  description: 'Wholesale B2B Store — Admin Panel',
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="ru" style={fontVariables} suppressHydrationWarning>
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
