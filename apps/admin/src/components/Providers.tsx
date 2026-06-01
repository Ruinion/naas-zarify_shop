'use client';

// Side-effect import — patches React 19 internals so antd v5 statics
// (message/notification/modal) work correctly. Must come before `antd`.
import '@ant-design/v5-patch-for-react-19';

import { useEffect, useState } from 'react';
import { App, ConfigProvider } from 'antd';
import { darkTheme, lightTheme } from '@/theme';
import { AdminI18nProvider } from '@/lib/i18n';

export function Providers({ children }: { children: React.ReactNode }) {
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
    <ConfigProvider theme={isDark ? darkTheme : lightTheme}>
      <App>
        <AdminI18nProvider>{children}</AdminI18nProvider>
      </App>
    </ConfigProvider>
  );
}
