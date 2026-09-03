import { useEffect, useState } from 'react';
import { ActivityIndicator, View } from 'react-native';
import { Redirect } from 'expo-router';
import { isAuthenticated } from '@/lib/auth';
import { COLORS } from '@/lib/config';

/**
 * Entry gate: reads the stored session before routing. Unauthenticated users
 * go to login instead of landing in (tabs) and being ejected by the first 401.
 */
export default function Index() {
  const [authState, setAuthState] = useState<'checking' | 'authed' | 'anonymous'>('checking');

  useEffect(() => {
    let cancelled = false;
    isAuthenticated()
      .then((authed) => {
        if (!cancelled) setAuthState(authed ? 'authed' : 'anonymous');
      })
      .catch(() => {
        if (!cancelled) setAuthState('anonymous');
      });
    return () => {
      cancelled = true;
    };
  }, []);

  if (authState === 'checking') {
    return (
      <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center', backgroundColor: COLORS.surfaceDeep }}>
        <ActivityIndicator size="large" color={COLORS.primary} />
      </View>
    );
  }

  return <Redirect href={authState === 'authed' ? '/(tabs)' : '/(auth)/login'} />;
}
