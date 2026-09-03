import { Tabs } from 'expo-router';
import type { ColorValue } from 'react-native';
import Ionicons from '@expo/vector-icons/Ionicons';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useTranslation } from 'react-i18next';
import { useCartStore } from '@/store/cart';
import { useNotificationsStore } from '@/store/notifications';
import { COLORS, FONTS } from '@/lib/config';

type IoniconName = keyof typeof Ionicons.glyphMap;

interface TabIconProps {
  focused: boolean;
  color: ColorValue;
  active: IoniconName;
  idle: IoniconName;
}

// Filled glyph for the active tab, outline for idle ones — the standard
// iOS/Android affordance the emoji icons could not provide.
function TabIcon({ focused, color, active, idle }: TabIconProps) {
  return <Ionicons name={focused ? active : idle} size={24} color={color} />;
}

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
        tabBarInactiveTintColor: COLORS.textMuted,
        tabBarStyle: {
          backgroundColor: COLORS.surfaceDeep,
          borderTopColor: COLORS.border,
          paddingTop: 6,
          paddingBottom: Math.max(insets.bottom, 6),
          height: 60 + Math.max(insets.bottom, 6),
        },
        tabBarLabelStyle: {
          fontSize: 11,
          fontFamily: FONTS.serifMedium,
          marginTop: 2,
        },
        headerStyle: { backgroundColor: COLORS.surfaceDeep },
        headerShadowVisible: false,
        headerTintColor: COLORS.primary,
        headerTitleStyle: {
          fontFamily: FONTS.serifSemiBold,
          fontSize: 18,
          color: COLORS.cream,
        },
      }}
    >
      <Tabs.Screen
        name="index"
        options={{
          title: t('tabs.home'),
          headerTitle: t('home.title'),
          tabBarIcon: (props) => (
            <TabIcon {...props} active="home" idle="home-outline" />
          ),
        }}
      />
      <Tabs.Screen
        name="cart"
        options={{
          title: t('tabs.cart'),
          headerTitle: t('cart.title'),
          tabBarIcon: (props) => (
            <TabIcon {...props} active="cart" idle="cart-outline" />
          ),
          tabBarBadge: itemCount > 0 ? itemCount : undefined,
          // Item count is informational, not an alert — brand gold, not red.
          tabBarBadgeStyle: {
            backgroundColor: COLORS.primary,
            color: COLORS.ink,
            fontFamily: FONTS.serifSemiBold,
            fontSize: 11,
          },
        }}
      />
      <Tabs.Screen
        name="chat"
        options={{
          title: t('tabs.chat'),
          headerTitle: t('chat.title'),
          tabBarIcon: (props) => (
            <TabIcon
              {...props}
              active="chatbubble-ellipses"
              idle="chatbubble-ellipses-outline"
            />
          ),
        }}
      />
      <Tabs.Screen
        name="orders"
        options={{
          title: t('tabs.orders'),
          headerTitle: t('orders.title'),
          tabBarIcon: (props) => (
            <TabIcon {...props} active="cube" idle="cube-outline" />
          ),
          tabBarBadge: orderBadge > 0 ? orderBadge : undefined,
          tabBarBadgeStyle: {
            backgroundColor: COLORS.error,
            color: COLORS.white,
            fontFamily: FONTS.serifSemiBold,
            fontSize: 11,
          },
        }}
        listeners={{ tabPress: clearOrderBadge }}
      />
      <Tabs.Screen
        name="profile"
        options={{
          title: t('tabs.profile'),
          headerTitle: t('profile.title'),
          tabBarIcon: (props) => (
            <TabIcon {...props} active="person" idle="person-outline" />
          ),
        }}
      />
    </Tabs>
  );
}
