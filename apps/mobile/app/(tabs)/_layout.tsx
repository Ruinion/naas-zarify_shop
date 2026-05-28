import { Tabs } from 'expo-router';
import { Text } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useTranslation } from 'react-i18next';
import { useCartStore } from '@/store/cart';
import { useNotificationsStore } from '@/store/notifications';
import { COLORS } from '@/lib/config';

export default function TabsLayout() {
  const { t } = useTranslation();
  const itemCount = useCartStore((s) => s.itemCount());
  const insets = useSafeAreaInsets();
  const orderBadge = useNotificationsStore((s) => s.orderBadge);
  const clearOrderBadge = useNotificationsStore((s) => s.clearOrderBadge);

  return (
    <Tabs
      screenOptions={{
        tabBarActiveTintColor: COLORS.primary,
        tabBarInactiveTintColor: COLORS.gray400,
        tabBarStyle: {
          borderTopColor: COLORS.gray200,
          paddingBottom: insets.bottom,
          height: 56 + insets.bottom,
        },
        headerStyle: { backgroundColor: '#0A0A0A' },
        headerTintColor: COLORS.primary,
        headerTitleStyle: { fontWeight: '600', fontSize: 18, color: COLORS.white },
      }}
    >
      <Tabs.Screen
        name="index"
        options={{
          title: t('tabs.home'),
          headerTitle: t('home.title'),
          tabBarIcon: ({ color }) => (
            <Text style={{ color, fontSize: 22 }}>🏠</Text>
          ),
        }}
      />
      <Tabs.Screen
        name="cart"
        options={{
          title: t('tabs.cart'),
          headerTitle: t('cart.title'),
          tabBarIcon: ({ color }) => (
            <Text style={{ color, fontSize: 22 }}>🛒</Text>
          ),
          tabBarBadge: itemCount > 0 ? itemCount : undefined,
        }}
      />
      <Tabs.Screen
        name="chat"
        options={{
          title: t('tabs.chat'),
          headerTitle: t('chat.title'),
          tabBarIcon: ({ color }) => (
            <Text style={{ color, fontSize: 22 }}>💬</Text>
          ),
        }}
      />
      <Tabs.Screen
        name="orders"
        options={{
          title: t('tabs.orders'),
          headerTitle: t('orders.title'),
          tabBarIcon: ({ color }) => (
            <Text style={{ color, fontSize: 22 }}>📦</Text>
          ),
          tabBarBadge: orderBadge > 0 ? orderBadge : undefined,
          tabBarBadgeStyle: { backgroundColor: COLORS.error },
        }}
        listeners={{ tabPress: clearOrderBadge }}
      />
      <Tabs.Screen
        name="profile"
        options={{
          title: t('tabs.profile'),
          headerTitle: t('profile.title'),
          tabBarIcon: ({ color }) => (
            <Text style={{ color, fontSize: 22 }}>👤</Text>
          ),
        }}
      />
    </Tabs>
  );
}
