import { ScrollView, StyleSheet, Text, TouchableOpacity } from 'react-native';
import { Redirect, Stack, useLocalSearchParams } from 'expo-router';
import * as WebBrowser from 'expo-web-browser';
import { useTranslation } from 'react-i18next';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { LEGAL_DOCUMENTS, LEGAL_SITE_URL, isLegalDocumentSlug } from '@zarify/shared-types';
import { LegalDocumentView } from '@/components/legal/LegalDocumentView';
import { COLORS, FONTS } from '@/lib/config';

/** One legal document, opened from login, sign-up, checkout or Profile → Legal information. */
export default function LegalDocumentScreen() {
  const { t } = useTranslation();
  const insets = useSafeAreaInsets();
  const { doc: slug } = useLocalSearchParams<{ doc: string }>();

  if (!isLegalDocumentSlug(slug)) return <Redirect href="/legal" />;
  const doc = LEGAL_DOCUMENTS[slug];
  const url = `${LEGAL_SITE_URL}${doc.path}`;

  return (
    <ScrollView
      style={styles.container}
      contentContainerStyle={[styles.content, { paddingBottom: insets.bottom + 32 }]}
    >
      <Stack.Screen options={{ title: t(`legal.docs.${slug}`) }} />
      <LegalDocumentView doc={doc} />
      <TouchableOpacity
        style={styles.siteLink}
        onPress={() => WebBrowser.openBrowserAsync(url).catch(() => undefined)}
        accessibilityRole="link"
      >
        <Text style={styles.siteLinkText}>{t('legal.openOnSite')}</Text>
        <Text style={styles.siteUrl}>{url.replace('https://', '')}</Text>
      </TouchableOpacity>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: COLORS.surfaceDeep },
  content: { paddingHorizontal: 18, paddingTop: 16 },
  siteLink: {
    marginTop: 28,
    minHeight: 44,
    justifyContent: 'center',
    borderTopWidth: 1,
    borderTopColor: COLORS.border,
    paddingTop: 14,
  },
  siteLinkText: { fontSize: 15, fontFamily: FONTS.serifBold, color: COLORS.primaryLight },
  siteUrl: { fontSize: 13, fontFamily: FONTS.serif, color: COLORS.textMuted, marginTop: 2, writingDirection: 'ltr' },
});
