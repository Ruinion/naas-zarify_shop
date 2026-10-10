import type { Metadata } from 'next';
import { Inter } from 'next/font/google';
import './globals.css';
import { Header } from '@/components/layout/Header';
import { Footer } from '@/components/layout/Footer';
import { Toaster } from '@/components/ui/Toaster';
import { I18nProvider } from '@/lib/i18n';

// Single, app-wide typeface. Exposed as --font-app and used everywhere
// (body, headings, prices) so the whole app shares one consistent font.
const appFont = Inter({
  subsets: ['latin', 'cyrillic'],
  weight: ['400', '500', '600', '700'],
  variable: '--font-app',
});

export const metadata: Metadata = {
  title: 'Naas-Zarify — Wholesale Atelier',
  description: 'Curated wholesale fashion. Premium collections delivered at scale.',
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" className={appFont.variable} suppressHydrationWarning>
      <head>
        {/* Apply saved theme before paint to avoid a flash of the wrong theme. */}
        <script
          dangerouslySetInnerHTML={{
            __html:
              "try{var t=localStorage.getItem('zarify-theme');document.documentElement.dataset.theme=(t==='light')?'light':'dark';}catch(e){document.documentElement.dataset.theme='dark';}",
          }}
        />
      </head>
      <body className="flex min-h-screen flex-col bg-surface-deep font-sans text-cream antialiased">
        <I18nProvider>
          <Header />
          <main className="flex-1">{children}</main>
          <Footer />
          <Toaster />
        </I18nProvider>
      </body>
    </html>
  );
}
