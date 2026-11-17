import { useEffect } from 'react';
import { ActivityIndicator, View } from 'react-native';
import { Redirect, Tabs } from 'expo-router';
import type { ColorValue } from 'react-native';
import Ionicons from '@expo/vector-icons/Ionicons';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useTranslation } from 'react-i18next';
import { useCartStore } from '@/store/cart';
import { COLORS, FONTS } from '@/lib/config';
import { isAuthenticated } from '@/lib/auth';
import { useAuthStore } from '@/store/auth';

type IoniconName = keyof typeof Ionicons.glyphMap;

interface TabIconProps {
  focused: boolean;
  color: ColorValue;
  active: IoniconName;
  idle: IoniconName;
}

// Filled glyph for the active tab, outline for idle ones.
function TabIcon({ focused, color, active, idle }: TabIconProps) {
  return <Ionicons name={focused ? active : idle} size={26} color={color} />;
}

/**
 * Six tabs, mirroring the prototype: Home · Categories · Chat · Favorites ·
 * Cart · Profile. Orders moved to a stack route (/orders) reached from the
 * Home quick tile, the Profile menu and order push notifications.
 * The whole tab shell is members-only.
 */
export default function TabsLayout() {
  const { t } = useTranslation();
  const itemCount = useCartStore((s) => s.itemCount());
  const insets = useSafeAreaInsets();
  const authStatus = useAuthStore((s) => s.status);

  useEffect(() => {
    if (authStatus === 'unknown') {
      isAuthenticated().catch(() => useAuthStore.getState().setStatus('anonymous'));
    }
  }, [authStatus]);

  if (authStatus === 'unknown') {
    return (
      <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center', backgroundColor: COLORS.surfaceDeep }}>
        <ActivityIndicator size="large" color={COLORS.primary} />
      </View>
    );
  }

  if (authStatus !== 'authenticated') {
    return <Redirect href="/(auth)/login" />;
  }

  return (
    <Tabs
      screenOptions={{
        tabBarActiveTintColor: COLORS.primary,
        // Idle glyphs stay clearly present (8.6:1), only the active one is gold.
        tabBarInactiveTintColor: COLORS.creamDim,
        tabBarShowLabel: false,
        tabBarStyle: {
          backgroundColor: COLORS.surfaceDeep,
          borderTopColor: COLORS.border,
          paddingTop: 8,
          paddingBottom: Math.max(insets.bottom, 8),
          height: 56 + Math.max(insets.bottom, 8),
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
          headerShown: false,
          tabBarIcon: (props) => <TabIcon {...props} active="home" idle="home-outline" />,
        }}
      />
      <Tabs.Screen
        name="catalog"
        options={{
          title: t('catalog.title'),
          headerShown: false,
          tabBarIcon: (props) => <TabIcon {...props} active="grid" idle="grid-outline" />,
        }}
      />
      <Tabs.Screen
        name="chat"
        options={{
          title: t('tabs.chat'),
          headerShown: false,
          tabBarIcon: (props) => (
            <TabIcon {...props} active="chatbubble-ellipses" idle="chatbubble-ellipses-outline" />
          ),
        }}
      />
      <Tabs.Screen
        name="favorites"
        options={{
          title: t('favorites.title'),
          headerShown: false,
          tabBarIcon: (props) => <TabIcon {...props} active="heart" idle="heart-outline" />,
        }}
      />
      <Tabs.Screen
        name="cart"
        options={{
          title: t('tabs.cart'),
          headerShown: false,
          tabBarIcon: (props) => <TabIcon {...props} active="cart" idle="cart-outline" />,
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
        name="profile"
        options={{
          title: t('tabs.profile'),
          headerShown: false,
          tabBarIcon: (props) => <TabIcon {...props} active="person" idle="person-outline" />,
        }}
      />
    </Tabs>
  );
}
