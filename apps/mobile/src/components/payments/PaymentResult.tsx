import { ActivityIndicator, StyleSheet, Text, View } from 'react-native';
import Ionicons from '@expo/vector-icons/Ionicons';
import { useTranslation } from 'react-i18next';
import { COLORS, FONTS, RADIUS } from '@/lib/config';
import type { PaymentResultState } from '@/lib/payments';

const LOOK: Record<
  Exclude<PaymentResultState, 'checking'>,
  { icon: keyof typeof Ionicons.glyphMap; color: string; titleKey: string; hintKey: string }
> = {
  succeeded: {
    icon: 'checkmark-circle',
    color: COLORS.success,
    titleKey: 'payments.success',
    hintKey: 'payments.successHint',
  },
  failed: {
    icon: 'close-circle',
    color: COLORS.error,
    titleKey: 'payments.failed',
    hintKey: 'payments.failedHint',
  },
  pending: {
    icon: 'time',
    color: COLORS.warning,
    titleKey: 'payments.pending',
    hintKey: 'payments.pendingHint',
  },
  notCompleted: {
    icon: 'alert-circle',
    color: COLORS.warning,
    titleKey: 'payments.notCompleted',
    hintKey: 'payments.notCompletedHint',
  },
};

/** What happened after the hosted checkout, announced to screen readers. */
export function PaymentResult({ state }: { state: PaymentResultState }) {
  const { t } = useTranslation();

  if (state === 'checking') {
    return (
      <View style={styles.card} accessibilityLiveRegion="polite">
        <ActivityIndicator color={COLORS.primary} />
        <Text style={styles.title}>{t('payments.checking')}</Text>
      </View>
    );
  }

  const look = LOOK[state];
  return (
    <View style={styles.card} accessibilityLiveRegion="polite">
      <Ionicons name={look.icon} size={44} color={look.color} />
      <Text style={styles.title}>{t(look.titleKey)}</Text>
      <Text style={styles.hint}>{t(look.hintKey)}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  card: {
    alignItems: 'center',
    gap: 8,
    paddingVertical: 24,
    paddingHorizontal: 16,
    backgroundColor: COLORS.surface,
    borderRadius: RADIUS.card,
    borderWidth: 1,
    borderColor: COLORS.border,
  },
  title: { fontSize: 17, fontFamily: FONTS.serifBold, color: COLORS.cream, textAlign: 'center' },
  hint: {
    fontSize: 14,
    lineHeight: 20,
    fontFamily: FONTS.serif,
    color: COLORS.creamDim,
    textAlign: 'center',
  },
});
