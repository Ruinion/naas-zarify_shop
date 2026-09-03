import { Stack } from 'expo-router';
import { useTranslation } from 'react-i18next';
import { COLORS, FONTS } from '@/lib/config';

// The root Stack hides headers globally, so this nested stack must render its
// own: each checkout step gets a visible header with native back navigation
// and a step title, so users are never trapped mid-flow.
export default function CheckoutLayout() {
  const { t } = useTranslation();

  return (
    <Stack
      screenOptions={{
        headerShown: true,
        headerStyle: { backgroundColor: COLORS.surfaceDeep },
        headerShadowVisible: false,
        headerTintColor: COLORS.primary,
        headerTitleStyle: { fontFamily: FONTS.serifSemiBold, color: COLORS.cream },
        contentStyle: { backgroundColor: COLORS.surfaceDeep },
        // Chevron-only back button — step titles are long enough already.
        headerBackButtonDisplayMode: 'minimal',
      }}
    >
      <Stack.Screen name="address" options={{ title: t('checkout.stepAddress') }} />
      <Stack.Screen name="delivery" options={{ title: t('checkout.stepDelivery') }} />
      <Stack.Screen name="confirm" options={{ title: t('checkout.stepConfirm') }} />
    </Stack>
  );
}
