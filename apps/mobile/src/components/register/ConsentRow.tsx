import { Text, TouchableOpacity, View, StyleSheet } from 'react-native';
import { router } from 'expo-router';
import { useTranslation } from 'react-i18next';
import type { LegalDocumentSlug } from '@zarify/shared-types';
import { COLORS, FONTS } from '@/lib/config';

interface ConsentRowProps {
  checked: boolean;
  onChange: (checked: boolean) => void;
  label: string;
  /** The documents this box agrees to, linked under the label (opened in the app). */
  docs?: LegalDocumentSlug[];
}

// The document links sit under the label with room to tap them apart from the box.
const LINK_HIT_SLOP = { top: 6, bottom: 6, left: 4, right: 4 };

/** Checkbox + text; the row is the touch target, the document links open the text. */
export function ConsentRow({ checked, onChange, label, docs = [] }: ConsentRowProps) {
  const { t } = useTranslation();
  return (
    <View style={styles.row}>
      <TouchableOpacity
        style={styles.toggle}
        onPress={() => onChange(!checked)}
        accessibilityRole="checkbox"
        accessibilityState={{ checked }}
        accessibilityLabel={label}
      >
        <View style={[styles.box, checked && styles.boxChecked]}>
          {checked && <Text style={styles.tick}>✓</Text>}
        </View>
        <Text style={styles.label}>{label}</Text>
      </TouchableOpacity>
      {docs.length > 0 ? (
        <View style={styles.links}>
          {docs.map((slug) => (
            <TouchableOpacity
              key={slug}
              onPress={() => router.push({ pathname: '/legal/[doc]', params: { doc: slug } })}
              hitSlop={LINK_HIT_SLOP}
              accessibilityRole="link"
            >
              <Text style={styles.link}>{t(`legal.docs.${slug}`)}</Text>
            </TouchableOpacity>
          ))}
        </View>
      ) : null}
    </View>
  );
}

const BOX_SIZE = 22;
const BOX_GAP = 12;

const styles = StyleSheet.create({
  row: { paddingVertical: 6, gap: 4 },
  toggle: { flexDirection: 'row', alignItems: 'flex-start', gap: BOX_GAP, minHeight: 32 },
  box: {
    width: BOX_SIZE,
    height: BOX_SIZE,
    borderRadius: 6,
    borderWidth: 1.5,
    borderColor: COLORS.borderStrong,
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: 1,
  },
  boxChecked: { backgroundColor: COLORS.primary, borderColor: COLORS.primary },
  tick: { color: COLORS.ink, fontSize: 14, fontFamily: FONTS.serifBold, lineHeight: 16 },
  label: { flex: 1, color: COLORS.creamDim, fontSize: 14, fontFamily: FONTS.serif, lineHeight: 20 },
  // Lined up under the label, past the checkbox.
  links: { flexDirection: 'row', flexWrap: 'wrap', columnGap: 14, rowGap: 6, paddingStart: BOX_SIZE + BOX_GAP },
  link: {
    color: COLORS.primaryLight,
    fontSize: 13,
    fontFamily: FONTS.serifSemiBold,
    textDecorationLine: 'underline',
    lineHeight: 18,
  },
});
