import type { Metadata, Viewport } from 'next';
import './globals.css';
import { Header } from '@/components/layout/Header';
import { Footer } from '@/components/layout/Footer';
import { Toaster } from '@/components/ui/Toaster';
import { AppShell } from '@/components/shell/AppShell';
import { ShellProvider } from '@/components/shell/ShellProvider';
import { fontVariables } from '@/fonts';
import { I18nProvider } from '@/lib/i18n';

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

// Runs before paint: the saved theme (no flash of the wrong one), the saved
// language with its reading direction (no flash of a left-to-right layout in
// a Persian session), and the shell the viewport starts in, so CSS keyed on
// html[data-shell] applies to the very first frame. ShellProvider and
// I18nProvider keep them in sync afterwards.
const PRE_PAINT_SCRIPT =
  "try{var d=document.documentElement;var t=localStorage.getItem('zarify-theme');d.dataset.theme=(t==='light')?'light':'dark';" +
  "var l=localStorage.getItem('zarify-locale');if(l==='en'||l==='ru'||l==='tr'||l==='fa'||l==='es'){d.lang=l;d.dir=(l==='fa')?'rtl':'ltr';}}" +
  "catch(e){document.documentElement.dataset.theme='dark';}" +
  "document.documentElement.dataset.shell=window.innerWidth<768?'mobile':'desktop';";

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" style={fontVariables} suppressHydrationWarning>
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
