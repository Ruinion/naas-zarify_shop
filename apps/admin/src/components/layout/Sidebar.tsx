'use client';

import { Layout, Menu, Typography } from 'antd';
import {
  AppstoreOutlined,
  ShoppingCartOutlined,
  TagsOutlined,
  PictureOutlined,
  CarOutlined,
  MessageOutlined,
  DashboardOutlined,
  ShopOutlined,
  SwapOutlined,
} from '@ant-design/icons';
import { usePathname, useRouter } from 'next/navigation';
import { useAuth } from '@/lib/auth';

const { Sider } = Layout;
const { Text } = Typography;

export default function Sidebar() {
  const pathname = usePathname();
  const router = useRouter();
  const user = useAuth((s) => s.user);
  const isOwner = user?.role === 'OWNER';

  const menuItems = [
    { key: '/products',   icon: <TagsOutlined />,           label: 'Товары' },
    { key: '/categories', icon: <AppstoreOutlined />,       label: 'Категории' },
    { key: '/banners',    icon: <PictureOutlined />,        label: 'Баннеры' },
    { type: 'divider' as const },
    { key: '/orders',     icon: <ShoppingCartOutlined />,   label: 'Заказы' },
    { key: '/delivery',   icon: <CarOutlined />,            label: 'Доставка' },
    { key: '/chat',       icon: <MessageOutlined />,        label: 'Чат' },
    ...(isOwner ? [
      { type: 'divider' as const },
      { key: '/dashboard', icon: <DashboardOutlined />, label: 'Аналитика' },
      { key: '/currency',  icon: <SwapOutlined />,      label: 'Валюты' },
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
        left: 0,
        top: 0,
        bottom: 0,
        background: '#0A0A0A',
        borderRight: '1px solid #1F1B17',
      }}
      theme="dark"
    >
      {/* Logo */}
      <div
        onClick={() => router.push('/')}
        style={{
          height: 64,
          display: 'flex',
          alignItems: 'center',
          padding: '0 20px',
          gap: 10,
          cursor: 'pointer',
          borderBottom: '1px solid #1F1B17',
        }}
      >
        <div style={{
          width: 36, height: 36, borderRadius: 8,
          background: 'linear-gradient(135deg, #D4AF37 0%, #E5C766 100%)',
          display: 'flex', alignItems: 'center', justifyContent: 'center',
          flexShrink: 0,
        }}>
          <ShopOutlined style={{ fontSize: 20, color: '#0A0A0A' }} />
        </div>
        <div>
          <div style={{ fontSize: 16, fontWeight: 700, lineHeight: 1.2, color: '#F5F2E8' }}>
            Zarify
          </div>
          <div style={{ fontSize: 11, color: '#6B6355', lineHeight: 1 }}>wholesale</div>
        </div>
      </div>

      {/* Navigation */}
      <Menu
        mode="inline"
        selectedKeys={[selectedKey]}
        items={menuItems}
        onClick={({ key }) => router.push(key)}
        style={{
          border: 'none',
          marginTop: 8,
          padding: '0 8px',
        }}
      />

      {/* User info at bottom */}
      <div style={{
        position: 'absolute',
        bottom: 0,
        left: 0,
        right: 0,
        padding: '12px 20px',
        borderTop: '1px solid #1F1B17',
        background: '#111111',
      }}>
        <Text style={{ fontSize: 12, color: '#6B6355', display: 'block' }}>
          {user?.role === 'OWNER' ? '👑 Владелец' : '🔧 Менеджер'}
        </Text>
        <Text ellipsis style={{ fontSize: 13, color: '#A09880' }}>
          {user?.fullName || user?.email}
        </Text>
      </div>
    </Sider>
  );
}
