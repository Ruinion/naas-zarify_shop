import { useEffect, useState } from 'react';
import { ActivityIndicator, View } from 'react-native';
import { Redirect } from 'expo-router';
import { isAuthenticated } from '@/lib/auth';
import { COLORS } from '@/lib/config';
import { getSelectedCountry, type StoreCountry } from '@/lib/country';
import { useAuthStore } from '@/store/auth';

/** Entry gate: country first, then the public storefront for guests and members. */
export default function Index() {
  const authStatus = useAuthStore((state) => state.status);
  const [countryState, setCountryState] = useState<'checking' | StoreCountry | null>('checking');

  useEffect(() => {
    let cancelled = false;
    isAuthenticated().catch(() => {
      useAuthStore.getState().setStatus('anonymous');
    });
    getSelectedCountry()
      .then((country) => {
        if (!cancelled) setCountryState(country);
      })
      .catch(() => {
        if (!cancelled) setCountryState(null);
      });
    return () => {
      cancelled = true;
    };
  }, []);

  if (authStatus === 'unknown' || countryState === 'checking') {
    return (
      <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center', backgroundColor: COLORS.surfaceDeep }}>
        <ActivityIndicator size="large" color={COLORS.primary} />
      </View>
    );
  }

  return <Redirect href={countryState ? '/(tabs)' : '/country'} />;
}
