import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { router } from 'expo-router';
import Ionicons from '@expo/vector-icons/Ionicons';
import { useTranslation } from 'react-i18next';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { LEGAL_DOCUMENTS, LEGAL_DOCUMENT_SLUGS, LEGAL_REQUISITES } from '@zarify/shared-types';
import { COLORS, FONTS } from '@/lib/config';
import { directional, tracking } from '@/lib/rtl';

/**
 * Legal information: the four documents and the operator's requisites.
 * Reachable signed out (login screen) and from Profile.
 */
export default function LegalIndexScreen() {
  const { t } = useTranslation();
  const insets = useSafeAreaInsets();

  return (
    <ScrollView
      style={styles.container}
      contentContainerStyle={[styles.content, { paddingBottom: insets.bottom + 24 }]}
    >
      <View style={styles.group}>
        {LEGAL_DOCUMENT_SLUGS.map((slug, i) => (
          <Pressable
            key={slug}
            onPress={() => router.push({ pathname: '/legal/[doc]', params: { doc: slug } })}
            style={({ pressed }) => [
              styles.row,
              i < LEGAL_DOCUMENT_SLUGS.length - 1 && styles.rowDivider,
              pressed && styles.pressed,
            ]}
            accessibilityRole="button"
          >
            <Ionicons name="document-text-outline" size={22} color={COLORS.cream} />
            <View style={styles.rowBody}>
              <Text style={styles.rowTitle}>{t(`legal.docs.${slug}`)}</Text>
              <Text style={styles.rowEdition}>{LEGAL_DOCUMENTS[slug].edition}</Text>
            </View>
            <Ionicons name={directional('chevron-forward', 'chevron-back')} size={18} color={COLORS.textMuted} />
          </Pressable>
        ))}
      </View>

      <Text style={styles.sectionTitle}>{t('legal.requisites')}</Text>
      <View style={[styles.group, styles.requisites]}>
        {LEGAL_REQUISITES.map((line) => (
          <Text key={line} style={styles.requisite}>{line}</Text>
        ))}
      </View>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: COLORS.surfaceDeep },
  content: { paddingTop: 14 },
  group: {
    marginHorizontal: 14,
    backgroundColor: COLORS.surface,
    borderRadius: 16,
    borderWidth: 1,
    borderColor: COLORS.border,
    overflow: 'hidden',
  },
  row: { flexDirection: 'row', alignItems: 'center', gap: 14, paddingVertical: 14, paddingHorizontal: 16, minHeight: 56 },
  rowDivider: { borderBottomWidth: 1, borderBottomColor: COLORS.border },
  pressed: { backgroundColor: COLORS.surfaceElevated },
  rowBody: { flex: 1, gap: 2 },
  rowTitle: { fontSize: 16, fontFamily: FONTS.serifMedium, color: COLORS.cream },
  // Edition lines are Russian, like the documents themselves.
  rowEdition: { fontSize: 12, fontFamily: FONTS.serif, color: COLORS.creamDim, writingDirection: 'ltr' },
  sectionTitle: {
    marginTop: 22,
    marginBottom: 8,
    marginHorizontal: 18,
    fontSize: 11,
    fontFamily: FONTS.serif,
    color: COLORS.textMuted,
    textTransform: 'uppercase',
    letterSpacing: tracking(2),
  },
  requisites: { padding: 16, gap: 4 },
  requisite: {
    fontSize: 14,
    fontFamily: FONTS.serif,
    color: COLORS.creamDim,
    writingDirection: 'ltr',
    textAlign: directional('left', 'right'),
  },
});
