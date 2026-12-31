import type { Metadata, Viewport } from 'next';
import './globals.css';
import { Header } from '@/components/layout/Header';
import { Footer } from '@/components/layout/Footer';
import { Toaster } from '@/components/ui/Toaster';
import { AuthBoundary } from '@/components/auth/AuthBoundary';
import { AppShell } from '@/components/shell/AppShell';
import { ShellProvider } from '@/components/shell/ShellProvider';
import { CookieConsent } from '@/components/analytics/CookieConsent';
import { YandexMetrika } from '@/components/analytics/YandexMetrika';
import { JsonLd } from '@/components/seo/JsonLd';
import { fontVariables } from '@/fonts';
import { I18nProvider } from '@/lib/i18n';
import { OG_IMAGE, SITE_DESCRIPTION, SITE_NAME, SITE_TITLE, SITE_URL } from '@/lib/site';
import { organizationJsonLd, websiteJsonLd } from '@/lib/structuredData';

// Ownership tags for Yandex Webmaster and Google Search Console, given to
// the image build per deployment; left out when empty.
const verification = {
  ...(process.env.NEXT_PUBLIC_YANDEX_VERIFICATION ? { yandex: process.env.NEXT_PUBLIC_YANDEX_VERIFICATION } : {}),
  ...(process.env.NEXT_PUBLIC_GOOGLE_SITE_VERIFICATION
    ? { google: process.env.NEXT_PUBLIC_GOOGLE_SITE_VERIFICATION }
    : {}),
};

// Site-wide defaults; product and catalog routes set their own title,
// description and canonical URL. No canonical here: every page without its
// own would inherit it and declare itself a copy of the home page.
export const metadata: Metadata = {
  metadataBase: new URL(SITE_URL),
  title: SITE_TITLE,
  description: SITE_DESCRIPTION,
  applicationName: SITE_NAME,
  manifest: '/manifest.webmanifest',
  appleWebApp: {
    capable: true,
    title: SITE_NAME,
    statusBarStyle: 'black',
  },
  openGraph: {
    type: 'website',
    siteName: SITE_NAME,
    locale: 'ru_RU',
    title: SITE_TITLE,
    description: SITE_DESCRIPTION,
    images: [OG_IMAGE],
  },
  twitter: { card: 'summary_large_image' },
  verification,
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
    // Russian until the pre-paint script applies a saved language: it is the
    // storefront's default and the language of the server-rendered catalog.
    <html lang="ru" style={fontVariables} suppressHydrationWarning>
      <head>
        <script dangerouslySetInnerHTML={{ __html: PRE_PAINT_SCRIPT }} />
      </head>
      <body className="flex min-h-[100dvh] flex-col bg-surface-deep font-sans text-cream antialiased">
        <JsonLd data={[organizationJsonLd(), websiteJsonLd()]} />
        <I18nProvider>
          <ShellProvider>
            {/* The desktop header stays mounted on phones (it hydrates auth and
                syncs the cart) but is hidden: the shell has the tab bar instead. */}
            <div className="hidden md:contents">
              <Header />
            </div>
            <AuthBoundary>
              <AppShell>{children}</AppShell>
            </AuthBoundary>
            <div className="hidden md:contents">
              <Footer />
            </div>
            <Toaster />
            <CookieConsent />
            <YandexMetrika />
          </ShellProvider>
        </I18nProvider>
      </body>
    </html>
  );
}
