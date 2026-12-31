'use client';

// Side-effect import — patches React 19 internals so antd v5 statics
// (message/notification/modal) work correctly. Must come before `antd`.
import '@ant-design/v5-patch-for-react-19';

import { useEffect, useState } from 'react';
import { App, ConfigProvider } from 'antd';
import { darkTheme, lightTheme } from '@/theme';
import { AdminI18nProvider, useAdminI18n } from '@/lib/i18n';

export function Providers({ children }: { children: React.ReactNode }) {
  return (
    <AdminI18nProvider>
      <ThemedApp>{children}</ThemedApp>
    </AdminI18nProvider>
  );
}

/** Antd's theme follows data-theme, its layout direction the admin language (Persian is RTL). */
function ThemedApp({ children }: { children: React.ReactNode }) {
  const { dir } = useAdminI18n();
  const [isDark, setIsDark] = useState(true);

  useEffect(() => {
    const sync = () => {
      setIsDark(document.documentElement.dataset.theme !== 'light');
    };
    sync();
    const observer = new MutationObserver(sync);
    observer.observe(document.documentElement, { attributes: true, attributeFilter: ['data-theme'] });
    return () => observer.disconnect();
  }, []);

  return (
    <ConfigProvider theme={isDark ? darkTheme : lightTheme} direction={dir}>
      <App>{children}</App>
    </ConfigProvider>
  );
}
