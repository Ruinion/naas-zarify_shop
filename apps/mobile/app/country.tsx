import { Redirect } from 'expo-router';

/**
 * Legacy guest country gate. Catalog browsing now requires an account;
 * registration already asks for country as its first step.
 */
export default function CountryScreen() {
  return <Redirect href="/(auth)/login" />;
}
