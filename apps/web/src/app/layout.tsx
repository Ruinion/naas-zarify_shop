import type { Metadata, Viewport } from 'next';
import { Inter } from 'next/font/google';
import './globals.css';
import { Header } from '@/components/layout/Header';
import { Footer } from '@/components/layout/Footer';
import { Toaster } from '@/components/ui/Toaster';
import { AppShell } from '@/components/shell/AppShell';
import { ShellProvider } from '@/components/shell/ShellProvider';
import { I18nProvider } from '@/lib/i18n';

// Single, app-wide typeface. Exposed as --font-app and used everywhere
// (body, headings, prices). The 800 / 900 cuts are the app's section titles,
// totals and screen headings (see the .t-* classes in globals.css).
const appFont = Inter({
  subsets: ['latin', 'cyrillic'],
  weight: ['400', '500', '600', '700', '800', '900'],
  variable: '--font-app',
});

export const metadata: Metadata = {
  title: 'Naas-Zarify — Wholesale Atelier',
  description: 'Curated wholesale fashion. Premium collections delivered at scale.',
  applicationName: 'Naas-Zarify',
  manifest: '/manifest.webmanifest',
  appleWebApp: {
    capable: true,
    title: 'Naas-Zarify',
    statusBarStyle: 'black',
  },
};

export const viewport: Viewport = {
  width: 'device-width',
  initialScale: 1,
  // Draw under the notch / home indicator; the shell pads with safe-area insets.
  viewportFit: 'cover',
  themeColor: '#080808',
};

// Runs before paint: the saved theme (no flash of the wrong one) and the
// shell the viewport starts in, so CSS keyed on html[data-shell] applies to
// the very first frame. ShellProvider keeps both in sync afterwards.
const PRE_PAINT_SCRIPT =
  "try{var t=localStorage.getItem('zarify-theme');document.documentElement.dataset.theme=(t==='light')?'light':'dark';}catch(e){document.documentElement.dataset.theme='dark';}" +
  "document.documentElement.dataset.shell=window.innerWidth<768?'mobile':'desktop';";

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" className={appFont.variable} suppressHydrationWarning>
      <head>
        <script dangerouslySetInnerHTML={{ __html: PRE_PAINT_SCRIPT }} />
      </head>
      <body className="flex min-h-[100dvh] flex-col bg-surface-deep font-sans text-cream antialiased">
        <I18nProvider>
          <ShellProvider>
            {/* The desktop header stays mounted on phones (it hydrates auth and
                syncs the cart) but is hidden: the shell has the tab bar instead. */}
            <div className="hidden md:contents">
              <Header />
            </div>
            <AppShell>{children}</AppShell>
            <div className="hidden md:contents">
              <Footer />
            </div>
            <Toaster />
          </ShellProvider>
        </I18nProvider>
      </body>
    </html>
  );
}
