'use client';

import { useEffect, useState } from 'react';
import { App, Button, Divider, Drawer, Form, Input, InputNumber, Select, Space, Switch } from 'antd';
import type { PaymentMethodAdmin } from '@zarify/shared-types';
import { apiErrorMessage } from '@/lib/api';
import { useAdminI18n } from '@/lib/i18n';
import {
  paymentsAdminApi,
  type PaymentMethodChanges,
} from '@/lib/payments';

const COUNTRIES = ['RU', 'BY', 'TR', 'AF', 'CN'] as const;
const ACCOUNT_TYPES = ['INDIVIDUAL', 'LEGAL'] as const;
const PURPOSES = ['DEPOSIT', 'BALANCE'] as const;
const REQUISITES = ['recipient', 'inn', 'kpp', 'bankName', 'bik', 'account', 'corrAccount', 'swift', 'iban'] as const;
const NAME_LANGS = [
  ['name', 'langRu'], ['nameEn', 'langEn'], ['nameTr', 'langTr'], ['nameFa', 'langFa'], ['nameEs', 'langEs'],
] as const;
const DESCRIPTION_LANGS = [
  ['description', 'langRu'], ['descriptionEn', 'langEn'], ['descriptionTr', 'langTr'],
  ['descriptionFa', 'langFa'], ['descriptionEs', 'langEs'],
] as const;

// `settings` is edited through the requisites fields, never as raw JSON.
type FormValues = Omit<PaymentMethodChanges, 'settings'> & {
  code?: string;
  requisites?: Partial<Record<(typeof REQUISITES)[number], string>>;
};

interface Props {
  /** The method to edit, or null to add a new bank account. */
  method: PaymentMethodAdmin | null;
  open: boolean;
  readOnly: boolean;
  onClose: () => void;
  onSaved: (method: PaymentMethodAdmin) => void;
}

/**
 * Edits where and to whom a method is offered, its names in every language,
 * and — for bank transfers — the requisites buyers pay to. The API refuses to
 * enable a method whose settings are incomplete and says why.
 */
export function PaymentMethodDrawer({ method, open, readOnly, onClose, onSaved }: Props) {
  const { t } = useAdminI18n();
  const { message } = App.useApp();
  const [form] = Form.useForm<FormValues>();
  const [saving, setSaving] = useState(false);
  const creating = method === null;
  const isBankTransfer = creating || method.provider === 'BANK_TRANSFER';

  useEffect(() => {
    if (!open) return;
    form.resetFields();
    if (method) {
      form.setFieldsValue(editableFields(method));
    } else {
      form.setFieldsValue({ countries: [], accountTypes: [], purposes: [], isEnabled: false, sortOrder: 30 });
    }
  }, [open, method, form]);

  const save = async () => {
    const { code, requisites, ...fields } = await form.validateFields();
    const settings = isBankTransfer ? cleanRequisites(requisites) : undefined;
    setSaving(true);
    try {
      const saved = creating
        ? await paymentsAdminApi.createMethod({
            ...fields,
            code: code as string,
            provider: 'BANK_TRANSFER',
            name: fields.name as string,
            settings,
          })
        : await paymentsAdminApi.updateMethod(method.id, { ...fields, ...(settings ? { settings } : {}) });
      message.success(t('payments.saved'));
      onSaved(saved);
    } catch (error) {
      message.error(apiErrorMessage(error, t('payments.actionError')));
    } finally {
      setSaving(false);
    }
  };

  const s = (key: string) => t(`payments.settings.${key}`);

  return (
    <Drawer
      open={open}
      onClose={onClose}
      width={560}
      title={creating ? s('addBank') : `${s('edit')}: ${method.code}`}
      destroyOnHidden
      extra={
        readOnly ? null : (
          <Space>
            <Button onClick={onClose}>{t('common.cancel')}</Button>
            <Button type="primary" loading={saving} onClick={save}>{t('common.save')}</Button>
          </Space>
        )
      }
    >
      <Form form={form} layout="vertical" disabled={readOnly} requiredMark={false}>
        {creating ? (
          <Form.Item
            name="code"
            label={s('code')}
            extra={s('codeHint')}
            rules={[{ required: true, pattern: /^[a-z0-9_]{2,40}$/, message: s('codeHint') }]}
          >
            <Input placeholder="bank_transfer_tr" />
          </Form.Item>
        ) : null}

        <Form.Item name="isEnabled" label={s('enabled')} valuePropName="checked">
          <Switch />
        </Form.Item>

        <Divider orientation="left" plain>{s('name')}</Divider>
        {NAME_LANGS.map(([field, lang]) => (
          <Form.Item
            key={field}
            name={field}
            label={s(lang)}
            rules={field === 'name' ? [{ required: true, whitespace: true }] : undefined}
          >
            <Input maxLength={120} />
          </Form.Item>
        ))}

        <Divider orientation="left" plain>{s('description')}</Divider>
        {DESCRIPTION_LANGS.map(([field, lang]) => (
          <Form.Item key={field} name={field} label={s(lang)}>
            <Input.TextArea rows={2} maxLength={500} />
          </Form.Item>
        ))}

        <Divider />
        <Form.Item name="countries" label={s('countries')} rules={[{ required: true, type: 'array', min: 1 }]}>
          <Select mode="multiple" options={COUNTRIES.map((c) => ({ value: c, label: t(`orders.countryLabels.${c}`) }))} />
        </Form.Item>
        <Form.Item name="accountTypes" label={s('accountTypes')} extra={s('everyone')}>
          <Select
            mode="multiple"
            allowClear
            options={ACCOUNT_TYPES.map((a) => ({ value: a, label: t(`payments.settings.accountType.${a}`) }))}
          />
        </Form.Item>
        <Form.Item name="purposes" label={s('purposes')} extra={s('both')}>
          <Select
            mode="multiple"
            allowClear
            options={PURPOSES.map((p) => ({ value: p, label: t(`payments.purpose.${p}`) }))}
          />
        </Form.Item>
        <Space size={12} wrap>
          <Form.Item name="minAmount" label={`${s('amounts')} · ${s('minAmount')}`}>
            <InputNumber min={0} precision={2} style={{ width: 160 }} />
          </Form.Item>
          <Form.Item name="maxAmount" label={s('maxAmount')}>
            <InputNumber min={0} precision={2} style={{ width: 160 }} />
          </Form.Item>
          <Form.Item name="sortOrder" label={s('sortOrder')}>
            <InputNumber min={0} max={1000} style={{ width: 100 }} />
          </Form.Item>
        </Space>

        {method?.provider === 'YOOKASSA' ? (
          <Form.Item name="providerMethod" label={s('providerMethod')} extra={s('providerMethodHint')}>
            <Input maxLength={40} placeholder="sbp" />
          </Form.Item>
        ) : null}

        {isBankTransfer ? (
          <>
            <Divider orientation="left" plain>{s('requisites')}</Divider>
            {REQUISITES.map((field) => (
              <Form.Item key={field} name={['requisites', field]} label={t(`payments.req.${field}`)}>
                <Input maxLength={200} />
              </Form.Item>
            ))}
          </>
        ) : null}
      </Form>
    </Drawer>
  );
}

/** The form's view of a method: only what the drawer edits, requisites unpacked. */
function editableFields(m: PaymentMethodAdmin): FormValues {
  return {
    isEnabled: m.isEnabled,
    name: m.name,
    nameEn: m.nameEn,
    nameTr: m.nameTr,
    nameFa: m.nameFa,
    nameEs: m.nameEs,
    description: m.description,
    descriptionEn: m.descriptionEn,
    descriptionTr: m.descriptionTr,
    descriptionFa: m.descriptionFa,
    descriptionEs: m.descriptionEs,
    countries: m.countries,
    accountTypes: m.accountTypes,
    purposes: m.purposes,
    minAmount: m.minAmount,
    maxAmount: m.maxAmount,
    sortOrder: m.sortOrder,
    providerMethod: m.providerMethod,
    requisites: Object.fromEntries(
      REQUISITES.map((field) => [field, typeof m.settings?.[field] === 'string' ? (m.settings[field] as string) : '']),
    ),
  };
}

/** Drops blank requisites; the API validates what remains. */
function cleanRequisites(requisites: FormValues['requisites']): Record<string, string> {
  return Object.fromEntries(
    Object.entries(requisites ?? {})
      .map(([key, value]) => [key, (value ?? '').trim()] as const)
      .filter(([, value]) => value !== ''),
  );
}
