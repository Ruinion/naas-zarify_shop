import { useEffect } from 'react';
import { ActivityIndicator, View } from 'react-native';
import { Redirect } from 'expo-router';
import { isAuthenticated } from '@/lib/auth';
import { COLORS } from '@/lib/config';
import { useAuthStore } from '@/store/auth';

/** Entry gate: catalog is members-only — guests land on login. */
export default function Index() {
  const authStatus = useAuthStore((state) => state.status);

  useEffect(() => {
    if (authStatus === 'unknown') {
      isAuthenticated().catch(() => {
        useAuthStore.getState().setStatus('anonymous');
      });
    }
  }, [authStatus]);

  if (authStatus === 'unknown') {
    return (
      <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center', backgroundColor: COLORS.surfaceDeep }}>
        <ActivityIndicator size="large" color={COLORS.primary} />
      </View>
    );
  }

  return <Redirect href={authStatus === 'authenticated' ? '/(tabs)' : '/(auth)/login'} />;
}
