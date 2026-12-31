import { StyleSheet, Text, View } from 'react-native';
import { useTranslation } from 'react-i18next';
import { COLORS, FONTS, RADIUS } from '@/lib/config';
import { stageTone, type StageTone } from '@/lib/payments';
import type { PaymentStage } from '@/types';

export const TONE_COLOR: Record<StageTone, string> = {
  warning: COLORS.warning,
  info: COLORS.info,
  success: COLORS.success,
  danger: COLORS.error,
  muted: COLORS.textMuted,
};

/** Where the order stands money-wise, as a tinted pill (same recipe as the status chip). */
export function StageChip({ stage }: { stage: PaymentStage }) {
  const { t } = useTranslation();
  const color = TONE_COLOR[stageTone(stage)];

  return (
    <View style={[styles.chip, { backgroundColor: color + '22' }]}>
      <Text style={[styles.text, { color }]} numberOfLines={1}>
        {t(`payments.stage.${stage}`)}
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  chip: { flexShrink: 0, paddingHorizontal: 10, paddingVertical: 4, borderRadius: RADIUS.pill },
  text: { fontSize: 12, fontFamily: FONTS.serifBold },
});
