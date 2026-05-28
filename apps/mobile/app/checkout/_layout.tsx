import { Stack } from 'expo-router';
import { COLORS } from '@/lib/config';

export default function CheckoutLayout() {
  return (
    <Stack
      screenOptions={{
        headerStyle: { backgroundColor: COLORS.primary },
        headerTintColor: COLORS.white,
        headerTitleStyle: { fontWeight: 'bold' },
      }}
    >
      <Stack.Screen name="address" options={{ title: 'Delivery Address' }} />
      <Stack.Screen name="delivery" options={{ title: 'Delivery Method' }} />
      <Stack.Screen name="confirm" options={{ title: 'Confirm Order' }} />
    </Stack>
  );
}
