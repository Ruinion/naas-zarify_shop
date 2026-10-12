import { useEffect, useState, type ReactNode } from 'react';
import {
  ActivityIndicator, Alert, ScrollView, StyleSheet, Text, TouchableOpacity, View,
} from 'react-native';
import { router, useLocalSearchParams } from 'expo-router';
import * as Linking from 'expo-linking';
import * as WebBrowser from 'expo-web-browser';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { isAxiosError } from 'axios';
import { useTranslation } from 'react-i18next';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { ordersApi, paymentsApi } from '@/lib/api';
import { COLORS, FONTS, RADIUS } from '@/lib/config';
import { getUserErrorMessage } from '@/lib/errors';
import { formatExactRub } from '@/lib/formatters';
import { currentAppLanguage } from '@/lib/language';
import {
  attemptOutcome, isPayable, payErrorKey, paymentResultState, payScreenPath, pollBudgetMs,
  shouldKeepPolling, POLL_INTERVAL_MS, type PaymentResultState, type TrackedVia,
} from '@/lib/payments';
import { queryKeys } from '@/lib/queryKeys';
import { isolateLTR } from '@/lib/rtl';
import { usePrice } from '@/lib/usePrice';
import { useCurrencyStore } from '@/store/currency';
import { useToast } from '@/components/Toast';
import { StageChip } from '@/components/payments/StageChip';
import { PaymentMethodPicker } from '@/components/payments/PaymentMethodPicker';
import { BankTransferDetails } from '@/components/payments/BankTransferDetails';
import { PaymentResult } from '@/components/payments/PaymentResult';
import type { BankTransferInstructions, OrderDetail } from '@/types';

/** First-frame guess; the footer's real height is measured on layout. */
const FOOTER_HEIGHT_ESTIMATE = 140;

/** States after which the buyer may pick a method again. */
const RETRYABLE: ReadonlySet<PaymentResultState> = new Set(['failed', 'notCompleted']);

interface Tracking {
  id: string;
  via: TrackedVia;
}

/**
 * Pays what the order is waiting for — the deposit, or the balance once a
 * manager fixed the price. Hosted methods open in an in-app browser that comes
 * back to this screen (with `?paymentId=`); bank transfers show the invoice.
 */
export default function PayScreen() {
  const { t } = useTranslation();
  const insets = useSafeAreaInsets();
  const qc = useQueryClient();
  const params = useLocalSearchParams<{ id?: string; paymentId?: string }>();
  const orderId = typeof params.id === 'string' ? params.id : undefined;
  const [selected, setSelected] = useState<string | null>(null);
  const [tracking, setTracking] = useState<Tracking | null>(
    typeof params.paymentId === 'string' ? { id: params.paymentId, via: 'returned' } : null,
  );
  const [timedOut, setTimedOut] = useState(false);
  const [instructions, setInstructions] = useState<BankTransferInstructions | null>(null);
  const [footerHeight, setFooterHeight] = useState(FOOTER_HEIGHT_ESTIMATE);

  // A return deep link can land while this screen is already open.
  useEffect(() => {
    if (typeof params.paymentId === 'string') setTracking({ id: params.paymentId, via: 'returned' });
  }, [params.paymentId]);

  // Every new tracking gets a fresh, time-based budget.
  useEffect(() => {
    setTimedOut(false);
    if (!tracking) return undefined;
    const timer = setTimeout(() => setTimedOut(true), pollBudgetMs(tracking.via));
    return () => clearTimeout(timer);
  }, [tracking]);

  // Order money changes on the server (a manager confirms, a payment
  // settles), so this screen always revalidates what it shows.
  const orderQuery = useQuery({
    queryKey: queryKeys.order(orderId),
    queryFn: () => ordersApi.get(orderId as string),
    enabled: Boolean(orderId),
    staleTime: 0,
  });
  const order = orderQuery.data;
  const stage = order?.payment.stage;
  const payable = order ? isPayable(order.payment.stage, order.payment.amountDue) : false;

  const methodsQuery = useQuery({
    queryKey: queryKeys.paymentMethods(currentAppLanguage(), orderId, stage),
    queryFn: () => paymentsApi.methods(orderId as string),
    enabled: Boolean(orderId) && payable,
  });
  const methods = methodsQuery.data ?? [];
  const selectedCode = methods.some((m) => m.code === selected) ? selected : methods[0]?.code ?? null;

  const trackedId = tracking?.id ?? null;
  const attemptQuery = useQuery({
    queryKey: queryKeys.paymentAttempt(orderId, trackedId),
    queryFn: () => paymentsApi.get(orderId as string, trackedId as string),
    enabled: Boolean(orderId && trackedId),
    staleTime: 0,
    refetchInterval: (query) => {
      const status = query.state.data?.status;
      return shouldKeepPolling(status ? attemptOutcome(status) : null, {
        timedOut,
        errored: query.state.status === 'error',
      })
        ? POLL_INTERVAL_MS
        : false;
    },
  });
  const outcome = attemptQuery.data ? attemptOutcome(attemptQuery.data.status) : null;

  // A settled attempt changed the order: refresh everything that shows it.
  useEffect(() => {
    if (outcome === 'succeeded' || outcome === 'failed') {
      qc.invalidateQueries({ queryKey: queryKeys.order(orderId) });
      qc.invalidateQueries({ queryKey: queryKeys.orders() });
    }
  }, [outcome, orderId, qc]);

  const pay = useMutation({
    mutationFn: () =>
      paymentsApi.create(orderId as string, {
        methodCode: selectedCode as string,
        returnUrl: Linking.createURL(payScreenPath(orderId as string)),
      }),
    onSuccess: async (created) => {
      if (created.action.type === 'bank_transfer') {
        setInstructions(created.action.instructions);
        return;
      }
      if (created.action.type !== 'redirect') return;

      const via = await openCheckout(created.action.url, orderId as string);
      // Whatever the browser reports, the server knows the truth: poll it. A
      // return deep link may already have started tracking this attempt; a
      // late "closed" must not shorten that budget.
      const id = created.payment.id;
      setTracking((current) =>
        current?.id === id && current.via === 'returned' ? current : { id, via },
      );
    },
    onError: (error: unknown) => {
      const status = isAxiosError(error) ? error.response?.status : undefined;
      const key = isAxiosError(error) ? payErrorKey(status) : null;
      Alert.alert(
        t('payments.title'),
        key ? t(key) : getUserErrorMessage(error, t('common.genericError')),
      );
      if (status === 409) qc.invalidateQueries({ queryKey: queryKeys.order(orderId) });
    },
  });

  const { toast, showToast } = useToast();

  if (!orderId) return <Centered text={t('orders.notFound')} />;
  if (orderQuery.isLoading) {
    return (
      <View style={styles.centered}>
        <ActivityIndicator color={COLORS.primary} />
      </View>
    );
  }
  if (orderQuery.isError || !order) {
    return <Centered text={t('orders.loadError')} onRetry={() => orderQuery.refetch()} />;
  }

  const result: PaymentResultState | null = tracking
    ? paymentResultState({ outcome, timedOut, errored: attemptQuery.isError, via: tracking.via })
    : null;

  // Back to the order screen if it is underneath, else replace this one with it.
  const goToOrder = () => router.dismissTo({ pathname: '/orders/[id]', params: { id: order.id } });
  const tryAgain = () => {
    setTracking(null);
    router.setParams({ paymentId: undefined });
  };
  const choosing = !result && !instructions && payable;

  return (
    <View style={styles.flex}>
      <ScrollView
        contentContainerStyle={[
          styles.scroll,
          { paddingBottom: (choosing ? footerHeight : 24) + insets.bottom },
        ]}
      >
        <Intro order={order} />

        {result ? <PaymentResult state={result} /> : null}
        {instructions && !result ? (
          <BankTransferDetails
            instructions={instructions}
            onCopied={() => showToast(t('payments.copied'))}
            onCopyFailed={() => showToast(t('payments.copyFailed'))}
          />
        ) : null}

        {choosing ? (
          <MethodsSection
            loading={methodsQuery.isLoading}
            failed={methodsQuery.isError}
            onRetry={() => methodsQuery.refetch()}
            empty={methods.length === 0}
          >
            <PaymentMethodPicker
              methods={methods}
              selected={selectedCode}
              onSelect={setSelected}
              disabled={pay.isPending}
            />
          </MethodsSection>
        ) : null}

        {!choosing ? (
          <View style={styles.actions}>
            {result && RETRYABLE.has(result) && payable ? (
              <PrimaryButton label={t('payments.tryAgain')} onPress={tryAgain} />
            ) : null}
            <SecondaryButton label={t('payments.toOrder')} onPress={goToOrder} />
          </View>
        ) : null}
      </ScrollView>

      {choosing ? (
        <PayFooter
          amountDue={order.payment.amountDue}
          disabled={!selectedCode || pay.isPending}
          busy={pay.isPending}
          onPay={() => pay.mutate()}
          onLater={goToOrder}
          onHeight={setFooterHeight}
          bottomInset={insets.bottom}
        />
      ) : null}
      {toast}
    </View>
  );
}

/** Opens the hosted checkout and says whether it sent the buyer back or they closed it. */
async function openCheckout(url: string, orderId: string): Promise<TrackedVia> {
  try {
    const session = await WebBrowser.openAuthSessionAsync(
      url,
      Linking.createURL(payScreenPath(orderId)),
    );
    return session.type === 'success' ? 'returned' : 'closed';
  } catch {
    // The browser never opened, so nothing can have been paid there.
    return 'closed';
  }
}

// ─── Pieces ───

function Intro({ order }: { order: OrderDetail }) {
  const { t } = useTranslation();
  const { stage, depositPercent, adjustmentNote } = order.payment;
  const text =
    stage === 'AWAITING_DEPOSIT'
      ? t('payments.depositIntro', { percent: depositPercent })
      : stage === 'AWAITING_BALANCE'
        ? t('payments.balanceIntro')
        : stage === 'AWAITING_CONFIRMATION'
          ? t('payments.awaitingConfirmation')
          : t('payments.nothingDue');

  return (
    <View style={styles.card}>
      <View style={styles.headerRow}>
        <Text style={styles.orderNumber} numberOfLines={1}>{order.orderNumber}</Text>
        <StageChip stage={stage} />
      </View>
      <Text style={styles.body}>{text}</Text>
      {stage === 'AWAITING_BALANCE' && adjustmentNote ? (
        <Text style={styles.note}>{adjustmentNote}</Text>
      ) : null}
    </View>
  );
}

function MethodsSection({
  loading, failed, empty, onRetry, children,
}: {
  loading: boolean;
  failed: boolean;
  empty: boolean;
  onRetry: () => void;
  children: ReactNode;
}) {
  const { t } = useTranslation();
  return (
    <View style={styles.section}>
      <Text style={styles.sectionTitle}>{t('payments.chooseMethod')}</Text>
      {loading ? <ActivityIndicator color={COLORS.primary} /> : null}
      {failed ? (
        <TouchableOpacity onPress={onRetry} accessibilityRole="button">
          <Text style={styles.link}>{t('common.retry')}</Text>
        </TouchableOpacity>
      ) : null}
      {!loading && !failed && empty ? <Text style={styles.body}>{t('payments.noMethods')}</Text> : null}
      {!loading && !failed && !empty ? children : null}
    </View>
  );
}

function PayFooter({
  amountDue, disabled, busy, onPay, onLater, onHeight, bottomInset,
}: {
  amountDue: number;
  disabled: boolean;
  busy: boolean;
  onPay: () => void;
  onLater: () => void;
  onHeight: (height: number) => void;
  bottomInset: number;
}) {
  const { t } = useTranslation();
  const price = usePrice();
  const displayCode = useCurrencyStore((s) => s.code);
  const exact = isolateLTR(formatExactRub(amountDue));
  const payLabel = t('payments.payAmount', { amount: exact });

  return (
    <View
      style={[styles.footer, { paddingBottom: 12 + bottomInset }]}
      // The scroll content pads by this so the last method stays reachable.
      onLayout={(e) => onHeight(e.nativeEvent.layout.height - bottomInset)}
    >
      <Text style={styles.footerNote} numberOfLines={1}>
        {displayCode === 'RUB'
          ? t('payments.chargedInRub', { amount: exact })
          : `${t('payments.approx', { amount: isolateLTR(price(amountDue)) })} · ${t('payments.chargedInRub', { amount: exact })}`}
      </Text>
      <TouchableOpacity
        style={[styles.payBtn, disabled && styles.payBtnDisabled]}
        onPress={onPay}
        disabled={disabled}
        accessibilityRole="button"
        accessibilityLabel={payLabel}
        accessibilityState={{ disabled, busy }}
      >
        {busy ? (
          <ActivityIndicator color={COLORS.ink} />
        ) : (
          <Text style={styles.payBtnText} numberOfLines={1}>
            {payLabel}
          </Text>
        )}
      </TouchableOpacity>
      <TouchableOpacity onPress={onLater} accessibilityRole="button" style={styles.laterBtn}>
        <Text style={styles.link}>{t('payments.payLater')}</Text>
      </TouchableOpacity>
    </View>
  );
}

function PrimaryButton({ label, onPress }: { label: string; onPress: () => void }) {
  return (
    <TouchableOpacity style={styles.payBtn} onPress={onPress} accessibilityRole="button">
      <Text style={styles.payBtnText}>{label}</Text>
    </TouchableOpacity>
  );
}

function SecondaryButton({ label, onPress }: { label: string; onPress: () => void }) {
  return (
    <TouchableOpacity style={styles.secondaryBtn} onPress={onPress} accessibilityRole="button">
      <Text style={styles.secondaryBtnText}>{label}</Text>
    </TouchableOpacity>
  );
}

function Centered({ text, onRetry }: { text: string; onRetry?: () => void }) {
  const { t } = useTranslation();
  return (
    <View style={styles.centered}>
      <Text style={styles.body}>{text}</Text>
      {onRetry ? <SecondaryButton label={t('common.retry')} onPress={onRetry} /> : null}
    </View>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1, backgroundColor: COLORS.surfaceDeep },
  scroll: { padding: 12, gap: 12 },
  centered: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 12,
    padding: 24,
    backgroundColor: COLORS.surfaceDeep,
  },
  card: {
    backgroundColor: COLORS.surface,
    borderRadius: RADIUS.card,
    borderWidth: 1,
    borderColor: COLORS.border,
    padding: 14,
    gap: 8,
  },
  headerRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: 8 },
  orderNumber: { flex: 1, fontSize: 16, fontFamily: FONTS.serifBold, color: COLORS.cream },
  body: { fontSize: 14, lineHeight: 20, fontFamily: FONTS.serif, color: COLORS.creamDim },
  note: { fontSize: 13, lineHeight: 18, fontFamily: FONTS.serifMedium, color: COLORS.cream },
  section: { gap: 10 },
  sectionTitle: { fontSize: 15, fontFamily: FONTS.serifSemiBold, color: COLORS.cream },
  link: { fontSize: 14, fontFamily: FONTS.serifSemiBold, color: COLORS.primaryLight },
  actions: { gap: 10 },
  footer: {
    position: 'absolute',
    left: 0,
    right: 0,
    bottom: 0,
    paddingHorizontal: 12,
    paddingTop: 10,
    gap: 8,
    backgroundColor: COLORS.surface,
    borderTopWidth: 1,
    borderTopColor: COLORS.border,
  },
  footerNote: { fontSize: 12, fontFamily: FONTS.serif, color: COLORS.creamDim, textAlign: 'center' },
  payBtn: {
    minHeight: 52,
    borderRadius: RADIUS.button,
    backgroundColor: COLORS.primary,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 16,
  },
  payBtnDisabled: { backgroundColor: COLORS.surfaceElevated },
  payBtnText: { fontSize: 16, fontFamily: FONTS.serifBold, color: COLORS.ink },
  laterBtn: { alignItems: 'center', paddingVertical: 6, minHeight: 32, justifyContent: 'center' },
  secondaryBtn: {
    minHeight: 48,
    borderRadius: RADIUS.button,
    borderWidth: 1,
    borderColor: COLORS.primaryTintBorder,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 16,
  },
  secondaryBtnText: { fontSize: 15, fontFamily: FONTS.serifSemiBold, color: COLORS.primaryLight },
});
