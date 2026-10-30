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
        {/* Apply saved theme and language direction before paint — prevents a flash of
            the wrong theme, or of a left-to-right layout for Persian, on reload. */}
        <script dangerouslySetInnerHTML={{ __html:
          "try{var t=localStorage.getItem('zarify-theme');document.documentElement.dataset.theme=(t==='light')?'light':'dark';}catch(e){document.documentElement.dataset.theme='dark';}" +
          "try{var d=document.documentElement,l=localStorage.getItem('zarify-locale');if(l==='en'||l==='ru'||l==='tr'||l==='es'||l==='fa'){d.lang=l;d.dir=(l==='fa')?'rtl':'ltr';}}catch(e){}"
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
