import { StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { useTranslation } from 'react-i18next';
import Ionicons from '@expo/vector-icons/Ionicons';
import { COLORS, FONTS, RADIUS } from '@/lib/config';

export type SignupAccountType = 'INDIVIDUAL' | 'LEGAL';

interface AccountTypeStepProps {
  onSelect: (type: SignupAccountType) => void;
}

/** Personal vs company — same catalog after approval. */
export function AccountTypeStep({ onSelect }: AccountTypeStepProps) {
  const { t } = useTranslation();

  return (
    <View style={styles.wrap}>
      <Text style={styles.desc}>{t('auth.stepTypeTitle')}</Text>
      <TouchableOpacity
        style={styles.card}
        onPress={() => onSelect('INDIVIDUAL')}
        accessibilityRole="button"
      >
        <Ionicons name="person-outline" size={24} color={COLORS.primary} />
        <View style={styles.copy}>
          <Text style={styles.title} numberOfLines={2}>
            {t('auth.individual')}
          </Text>
          <Text style={styles.sub} numberOfLines={3}>
            {t('auth.individualDesc')}
          </Text>
        </View>
        <Ionicons name="chevron-forward" size={18} color={COLORS.creamDim} />
      </TouchableOpacity>
      <TouchableOpacity
        style={styles.card}
        onPress={() => onSelect('LEGAL')}
        accessibilityRole="button"
      >
        <Ionicons name="business-outline" size={24} color={COLORS.primary} />
        <View style={styles.copy}>
          <Text style={styles.title} numberOfLines={2}>
            {t('auth.legal')}
          </Text>
          <Text style={styles.sub} numberOfLines={3}>
            {t('auth.legalDesc')}
          </Text>
        </View>
        <Ionicons name="chevron-forward" size={18} color={COLORS.creamDim} />
      </TouchableOpacity>
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { gap: 12 },
  desc: {
    fontSize: 14,
    fontFamily: FONTS.serif,
    color: COLORS.creamDim,
    lineHeight: 20,
    textAlign: 'center',
    marginBottom: 4,
  },
  card: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 14,
    borderWidth: 1,
    borderColor: COLORS.border,
    borderRadius: RADIUS.input,
    backgroundColor: COLORS.surface,
    paddingHorizontal: 16,
    paddingVertical: 16,
    minHeight: 72,
  },
  copy: { flex: 1, flexShrink: 1, gap: 2 },
  title: { fontSize: 16, lineHeight: 22, fontFamily: FONTS.serifBold, color: COLORS.cream },
  sub: { fontSize: 13, lineHeight: 18, fontFamily: FONTS.serif, color: COLORS.creamDim },
});
