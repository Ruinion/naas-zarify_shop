'use client';

import { useState } from 'react';
import { Alert, App, Button, Card, Space, Table, Tag, Tooltip } from 'antd';
import { CheckOutlined, DollarOutlined, EditOutlined } from '@ant-design/icons';
import type { OrderDetail, PaymentView } from '@zarify/shared-types';
import { apiErrorMessage } from '@/lib/api';
import { intlLocale, useAdminI18n } from '@/lib/i18n';
import {
  ATTEMPT_STATUS_COLORS,
  STAGE_COLORS,
  formatRubExact,
  paymentsAdminApi,
} from '@/lib/payments';
import { ConfirmOrderModal } from './ConfirmOrderModal';
import { RecordPaymentModal } from './RecordPaymentModal';
import { MarkReceivedModal } from './MarkReceivedModal';

interface Props {
  order: OrderDetail;
  onChange: (order: OrderDetail) => void;
}

const CONFIRMABLE = new Set(['NEW', 'CONFIRMED']);

/**
 * Everything about an order's money for a manager: the stage, the deposit,
 * the final price once confirmed, every attempt — and the actions that move
 * money forward. Each action returns the updated order.
 */
export function PaymentsPanel({ order, onChange }: Props) {
  const { t } = useAdminI18n();
  const { message, modal } = App.useApp();
  const [confirmOpen, setConfirmOpen] = useState(false);
  const [recordOpen, setRecordOpen] = useState(false);
  const [receiving, setReceiving] = useState<PaymentView | null>(null);
  const p = order.payment;

  const canConfirm = CONFIRMABLE.has(order.status);
  const depositMissing = p.stage === 'AWAITING_DEPOSIT';

  const done = (updated: OrderDetail) => {
    setConfirmOpen(false);
    setRecordOpen(false);
    setReceiving(null);
    onChange(updated);
  };

  const cancelAttempt = (attempt: PaymentView) =>
    modal.confirm({
      title: t('payments.cancelConfirm'),
      okButtonProps: { danger: true },
      onOk: async () => {
        try {
          onChange(await paymentsAdminApi.cancelAttempt(attempt.id));
        } catch (error) {
          message.error(apiErrorMessage(error, t('payments.actionError')));
        }
      },
    });

  return (
    <Card
      size="small"
      title={
        <Space size={8}>
          {t('payments.panelTitle')}
          <Tag color={STAGE_COLORS[p.stage]}>{t(`payments.stage.${p.stage}`)}</Tag>
        </Space>
      }
      extra={
        <Space size={8}>
          {canConfirm ? (
            <Tooltip title={depositMissing ? t('payments.confirmBlocked') : undefined}>
              <Button
                size="small"
                type={order.status === 'NEW' ? 'primary' : 'default'}
                icon={order.status === 'NEW' ? <CheckOutlined /> : <EditOutlined />}
                disabled={depositMissing}
                onClick={() => setConfirmOpen(true)}
              >
                {order.status === 'NEW' ? t('payments.confirm') : t('payments.reprice')}
              </Button>
            </Tooltip>
          ) : null}
          {order.status !== 'CANCELLED' ? (
            <Button size="small" icon={<DollarOutlined />} onClick={() => setRecordOpen(true)}>
              {t('payments.recordPayment')}
            </Button>
          ) : null}
        </Space>
      }
      style={{ border: '1px solid var(--border-light)' }}
    >
      {p.stage === 'REFUND_REVIEW' || p.stage === 'OVERPAID' ? (
        <Alert type="warning" showIcon message={t('payments.refundReview')} style={{ marginBottom: 12 }} />
      ) : null}

      <MoneyGrid order={order} />

      <div style={{ marginTop: 16, fontWeight: 500 }}>{t('payments.attempts')}</div>
      <AttemptsTable
        payments={p.payments}
        onMarkReceived={setReceiving}
        onCancel={cancelAttempt}
      />

      <ConfirmOrderModal order={order} open={confirmOpen} onClose={() => setConfirmOpen(false)} onDone={done} />
      <RecordPaymentModal order={order} open={recordOpen} onClose={() => setRecordOpen(false)} onDone={done} />
      <MarkReceivedModal payment={receiving} onClose={() => setReceiving(null)} onDone={done} />
    </Card>
  );
}

function MoneyGrid({ order }: { order: OrderDetail }) {
  const { t } = useAdminI18n();
  const p = order.payment;
  const cells: Array<{ label: string; value: string; note?: string | null; strong?: boolean }> = [
    { label: t('payments.estimatedTotal'), value: formatRubExact(order.total) },
    {
      label: `${t('payments.deposit')} ${p.depositPercent}%`,
      value: formatRubExact(p.depositAmount),
      note: p.depositAmount > 0 && p.paidAmount >= p.depositAmount ? t('payments.depositReceived') : null,
    },
    ...(p.finalTotal !== null
      ? [
          { label: t('payments.finalDelivery'), value: formatRubExact(p.finalDeliveryCost ?? 0) },
          {
            label: t('payments.adjustment'),
            value: formatRubExact(p.priceAdjustment ?? 0),
            note: p.adjustmentNote,
          },
          { label: t('payments.finalTotal'), value: formatRubExact(p.finalTotal), strong: true },
        ]
      : []),
    { label: t('payments.paid'), value: formatRubExact(p.paidAmount) },
    { label: t('payments.due'), value: formatRubExact(p.amountDue), strong: p.amountDue > 0 },
  ];

  return (
    <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(160px, 1fr))', gap: 12 }}>
      {cells.map((cell) => (
        <div key={cell.label}>
          <div style={{ fontSize: 11, color: 'var(--text-tertiary)' }}>{cell.label}</div>
          <div
            style={{
              fontSize: cell.strong ? 15 : 13,
              fontWeight: cell.strong ? 700 : 500,
              fontVariantNumeric: 'tabular-nums',
              color: 'var(--text-primary)',
            }}
          >
            {cell.value}
          </div>
          {cell.note ? <div style={{ fontSize: 11, color: 'var(--text-secondary)' }}>{cell.note}</div> : null}
        </div>
      ))}
    </div>
  );
}

function AttemptsTable({
  payments,
  onMarkReceived,
  onCancel,
}: {
  payments: PaymentView[];
  onMarkReceived: (payment: PaymentView) => void;
  onCancel: (payment: PaymentView) => void;
}) {
  const { t, locale } = useAdminI18n();
  const date = (iso: string | null) => (iso ? new Date(iso).toLocaleString(intlLocale(locale)) : '—');

  return (
    <Table<PaymentView>
      dataSource={payments}
      rowKey="id"
      size="small"
      pagination={false}
      locale={{ emptyText: t('payments.noAttempts') }}
      scroll={{ x: 'max-content' }}
      style={{ marginTop: 8 }}
      columns={[
        {
          title: t('payments.col.provider'),
          dataIndex: 'provider',
          render: (provider: PaymentView['provider'], row) => (
            <span>
              {t(`payments.provider.${provider}`)}
              {row.methodCode ? (
                <span style={{ color: 'var(--text-tertiary)', fontSize: 11 }}> · {row.methodCode}</span>
              ) : null}
            </span>
          ),
        },
        {
          title: t('payments.col.purpose'),
          dataIndex: 'purpose',
          render: (purpose: PaymentView['purpose']) => t(`payments.purpose.${purpose}`),
        },
        {
          title: t('payments.col.amount'),
          dataIndex: 'amount',
          align: 'end' as const,
          render: (amount: number) => (
            <span style={{ fontVariantNumeric: 'tabular-nums' }}>{formatRubExact(amount)}</span>
          ),
        },
        {
          title: t('payments.col.status'),
          dataIndex: 'status',
          render: (status: PaymentView['status'], row) => (
            <Tooltip title={row.failureReason ?? undefined}>
              <Tag color={ATTEMPT_STATUS_COLORS[status]}>{t(`payments.attemptStatus.${status}`)}</Tag>
            </Tooltip>
          ),
        },
        { title: t('payments.col.reference'), dataIndex: 'reference', render: (r: string | null) => r ?? '—' },
        { title: t('payments.col.created'), dataIndex: 'createdAt', render: date },
        { title: t('payments.col.paidAt'), dataIndex: 'paidAt', render: date },
        {
          key: 'actions',
          render: (_: unknown, row) =>
            row.provider === 'BANK_TRANSFER' && row.status === 'PENDING' ? (
              <Space size={4}>
                <Button size="small" type="link" onClick={() => onMarkReceived(row)}>
                  {t('payments.markReceived')}
                </Button>
                <Button size="small" type="link" danger onClick={() => onCancel(row)}>
                  {t('payments.cancelAttempt')}
                </Button>
              </Space>
            ) : null,
        },
      ]}
    />
  );
}
