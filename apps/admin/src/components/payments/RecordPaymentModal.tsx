'use client';

import { useEffect, useState } from 'react';
import { App, Checkbox, Form, Input, InputNumber, Modal, Select } from 'antd';
import type { OrderDetail, PaymentPurpose } from '@zarify/shared-types';
import { apiErrorMessage } from '@/lib/api';
import { useAdminI18n } from '@/lib/i18n';
import {
  dateToIso,
  formatRubExact,
  paymentsAdminApi,
  todayIsoDate,
} from '@/lib/payments';

interface FormValues {
  amount: number;
  purpose: PaymentPurpose;
  reference: string;
  receivedOn?: string;
  allowOverpayment?: boolean;
}

interface Props {
  order: OrderDetail;
  open: boolean;
  onClose: () => void;
  onDone: (order: OrderDetail) => void;
}

/**
 * Records money that reached the account outside the app. The API refuses a
 * duplicate bank reference and future dates, and an amount above what is owed
 * unless the manager ticks that it really arrived (the buyer paid twice).
 */
export function RecordPaymentModal({ order, open, onClose, onDone }: Props) {
  const { t } = useAdminI18n();
  const { message } = App.useApp();
  const [form] = Form.useForm<FormValues>();
  const [saving, setSaving] = useState(false);
  const amount = Form.useWatch('amount', form);
  // Same bound as the API: the final total once confirmed, else the estimate.
  const owed = Math.max(0, (order.payment.finalTotal ?? order.total) - order.payment.paidAmount);
  const exceedsOwed = typeof amount === 'number' && amount > owed + 0.004;

  useEffect(() => {
    if (!open) return;
    form.setFieldsValue({
      amount: order.payment.amountDue > 0 ? order.payment.amountDue : undefined,
      purpose: order.payment.purpose ?? (order.payment.finalTotal === null ? 'DEPOSIT' : 'BALANCE'),
      reference: '',
      receivedOn: todayIsoDate(),
      allowOverpayment: false,
    });
  }, [open, order, form]);

  const submit = async () => {
    const v = await form.validateFields();
    setSaving(true);
    try {
      const updated = await paymentsAdminApi.recordPayment(order.id, {
        amount: v.amount,
        purpose: v.purpose,
        reference: v.reference.trim(),
        receivedAt: dateToIso(v.receivedOn),
        ...(exceedsOwed && v.allowOverpayment ? { allowOverpayment: true } : {}),
      });
      message.success(t('payments.saved'));
      onDone(updated);
    } catch (error) {
      message.error(apiErrorMessage(error, t('payments.actionError')));
    } finally {
      setSaving(false);
    }
  };

  return (
    <Modal
      open={open}
      title={t('payments.recordModal.title')}
      okText={t('payments.recordModal.submit')}
      cancelText={t('common.cancel')}
      onOk={submit}
      onCancel={onClose}
      confirmLoading={saving}
      destroyOnHidden
    >
      <Form form={form} layout="vertical" requiredMark={false}>
        <Form.Item
          name="amount"
          label={t('payments.recordModal.amount')}
          extra={`${t('payments.recordModal.owed')}: ${formatRubExact(owed)}`}
          rules={[{ required: true }]}
        >
          <InputNumber min={0.01} step={100} precision={2} style={{ width: '100%' }} />
        </Form.Item>
        {exceedsOwed ? (
          <Form.Item
            name="allowOverpayment"
            valuePropName="checked"
            rules={[
              {
                validator: (_, checked: boolean) =>
                  checked
                    ? Promise.resolve()
                    : Promise.reject(new Error(t('payments.recordModal.overpaymentRequired'))),
              },
            ]}
          >
            <Checkbox>{t('payments.recordModal.overpayment')}</Checkbox>
          </Form.Item>
        ) : null}
        <Form.Item name="purpose" label={t('payments.recordModal.purpose')} rules={[{ required: true }]}>
          <Select
            options={(['DEPOSIT', 'BALANCE'] as const).map((p) => ({
              value: p,
              label: t(`payments.purpose.${p}`),
            }))}
          />
        </Form.Item>
        <Form.Item
          name="reference"
          label={t('payments.recordModal.reference')}
          rules={[{ required: true, whitespace: true, message: t('payments.recordModal.referenceRequired') }]}
        >
          <Input maxLength={200} />
        </Form.Item>
        <Form.Item name="receivedOn" label={t('payments.recordModal.receivedAt')}>
          <Input type="date" max={todayIsoDate()} />
        </Form.Item>
      </Form>
    </Modal>
  );
}
