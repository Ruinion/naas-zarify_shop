'use client';

import { Layout, Menu, Typography } from 'antd';
import {
  AppstoreOutlined, ShoppingCartOutlined, TagsOutlined,
  CarOutlined, MessageOutlined, DashboardOutlined, ShopOutlined, SwapOutlined,
  FilterOutlined, TeamOutlined, TranslationOutlined, WalletOutlined, PictureOutlined,
  CustomerServiceOutlined, AuditOutlined,
} from '@ant-design/icons';
import { usePathname, useRouter } from 'next/navigation';
import { useAuth } from '@/lib/auth';
import { useAdminI18n } from '@/lib/i18n';
import { COUNTRY_FLAG } from '@/lib/regions';

const { Sider } = Layout;
const { Text } = Typography;

export default function Sidebar() {
  const pathname = usePathname();
  const router = useRouter();
  const user = useAuth((s) => s.user);
  const { t } = useAdminI18n();
  const isOwner = user?.role === 'OWNER';

  const menuItems = [
    ...(isOwner ? [
      { key: '/dashboard', icon: <DashboardOutlined />, label: t('nav.analytics') },
      { type: 'divider' as const },
    ] : []),
    { key: '/orders',         icon: <ShoppingCartOutlined />, label: t('nav.orders') },
    { key: '/registrations',  icon: <AuditOutlined />,        label: t('nav.registrations') },
    { key: '/users',          icon: <TeamOutlined />,         label: t('nav.users') },
    { key: '/chat',           icon: <MessageOutlined />,      label: t('nav.chat') },
    { type: 'divider' as const },
    { key: '/categories',      icon: <AppstoreOutlined />, label: t('nav.categories') },
    { key: '/products',        icon: <TagsOutlined />,     label: t('nav.products') },
    { key: '/characteristics', icon: <FilterOutlined />,   label: t('nav.characteristics') },
    { key: '/translations',    icon: <TranslationOutlined />, label: t('nav.translations') },
    { key: '/banners',         icon: <PictureOutlined />,  label: t('nav.banners') },
    { type: 'divider' as const },
    { key: '/delivery',   icon: <CarOutlined />,          label: t('nav.delivery') },
    // Managers see the payment methods read-only; only the owner edits them.
    { key: '/payments',   icon: <WalletOutlined />,       label: t('nav.payments') },
    ...(isOwner ? [
      { key: '/currency', icon: <SwapOutlined />, label: t('nav.currencies') },
      { key: '/contacts', icon: <CustomerServiceOutlined />, label: t('nav.contacts') },
    ] : []),
  ];

  const selectedKey = menuItems
    .filter((item): item is { key: string; icon: any; label: string } => 'key' in item)
    .find((item) => pathname.startsWith(item.key))?.key || '/products';

  return (
    <Sider
      width={240}
      style={{
        height: '100vh',
        position: 'fixed',
        insetInlineStart: 0, top: 0, bottom: 0,
        background: 'var(--bg-page)',
        borderInlineEnd: '1px solid var(--border-light)',
      }}
    >
      <div
        onClick={() => router.push('/')}
        style={{
          height: 64, display: 'flex', alignItems: 'center',
          padding: '0 20px', gap: 10, cursor: 'pointer',
          borderBottom: '1px solid var(--border-light)',
        }}
      >
        <div style={{
          width: 36, height: 36, borderRadius: 8,
          background: 'linear-gradient(135deg, #D4AF37 0%, #E5C766 100%)',
          display: 'flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0,
        }}>
          <ShopOutlined style={{ fontSize: 20, color: '#0A0A0A' }} />
        </div>
        <div>
          <div style={{ fontSize: 16, fontWeight: 700, lineHeight: 1.2, color: 'var(--text-primary)', whiteSpace: 'nowrap' }}>
            Naas-Zarify
          </div>
          <div style={{ fontSize: 11, color: 'var(--text-tertiary)', lineHeight: 1 }}>wholesale</div>
        </div>
      </div>

      <Menu
        mode="inline"
        selectedKeys={[selectedKey]}
        items={menuItems}
        onClick={({ key }) => router.push(key)}
        style={{ border: 'none', marginTop: 8, padding: '0 8px', background: 'transparent' }}
      />

      <div style={{
        position: 'absolute', bottom: 0, insetInline: 0,
        padding: '12px 20px',
        borderTop: '1px solid var(--border-light)',
        background: 'var(--bg-card)',
      }}>
        <Text style={{ fontSize: 12, color: 'var(--text-tertiary)', display: 'block' }}>
          {user?.role === 'OWNER' ? t('nav.owner') : t('nav.manager')}
        </Text>
        <Text ellipsis style={{ fontSize: 13, color: 'var(--text-secondary)' }}>
          {user?.fullName || user?.email}
        </Text>
        {user?.role === 'MANAGER' && (
          <Text style={{ fontSize: 12, color: 'var(--text-tertiary)', display: 'block' }}>
            {user.managedCountries?.length
              ? user.managedCountries.map((c) => `${COUNTRY_FLAG[c]} ${c}`).join('  ')
              : t('regions.noCountriesShort')}
          </Text>
        )}
      </div>
    </Sider>
  );
}
