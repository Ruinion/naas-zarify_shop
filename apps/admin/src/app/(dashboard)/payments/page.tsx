'use client';

import { useCallback, useEffect, useState } from 'react';
import { Alert, App, Button, Card, InputNumber, Space, Switch, Table, Tag, Tooltip, Typography } from 'antd';
import type { ColumnsType } from 'antd/es/table';
import { EditOutlined, PlusOutlined } from '@ant-design/icons';
import type { PaymentMethodAdmin } from '@zarify/shared-types';
import { useAuth } from '@/lib/auth';
import { apiErrorMessage } from '@/lib/api';
import { useAdminI18n } from '@/lib/i18n';
import { paymentsAdminApi } from '@/lib/payments';
import { PaymentMethodDrawer } from '@/components/payments/PaymentMethodDrawer';

const { Text } = Typography;

/**
 * Payment settings: the deposit share of new orders and which methods are
 * offered in which country. Managers can look; only the owner can change.
 */
export default function PaymentsSettingsPage() {
  const { t } = useAdminI18n();
  const { message } = App.useApp();
  const isOwner = useAuth((s) => s.user?.role === 'OWNER');
  const [methods, setMethods] = useState<PaymentMethodAdmin[]>([]);
  const [deposit, setDeposit] = useState<number | null>(null);
  const [savedDeposit, setSavedDeposit] = useState<number | null>(null);
  const [loading, setLoading] = useState(true);
  const [savingDeposit, setSavingDeposit] = useState(false);
  const [editing, setEditing] = useState<PaymentMethodAdmin | null | undefined>(undefined);
  const s = (key: string) => t(`payments.settings.${key}`);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const [list, settings] = await Promise.all([
        paymentsAdminApi.listMethods(),
        paymentsAdminApi.getSettings(),
      ]);
      setMethods(list);
      setDeposit(settings.depositPercent);
      setSavedDeposit(settings.depositPercent);
    } catch (error) {
      message.error(apiErrorMessage(error, t('payments.actionError')));
    } finally {
      setLoading(false);
    }
  }, [message, t]);

  useEffect(() => {
    void load();
  }, [load]);

  const replace = (updated: PaymentMethodAdmin) =>
    setMethods((list) =>
      list.some((m) => m.id === updated.id)
        ? list.map((m) => (m.id === updated.id ? updated : m))
        : [...list, updated],
    );

  const saveDeposit = async () => {
    if (deposit === null) return;
    setSavingDeposit(true);
    try {
      const settings = await paymentsAdminApi.updateSettings(deposit);
      setSavedDeposit(settings.depositPercent);
      message.success(t('payments.saved'));
    } catch (error) {
      message.error(apiErrorMessage(error, t('payments.actionError')));
    } finally {
      setSavingDeposit(false);
    }
  };

  const toggle = async (method: PaymentMethodAdmin, isEnabled: boolean) => {
    try {
      replace(await paymentsAdminApi.updateMethod(method.id, { isEnabled }));
    } catch (error) {
      message.error(apiErrorMessage(error, t('payments.actionError')));
    }
  };

  const columns: ColumnsType<PaymentMethodAdmin> = [
    {
      title: s('enabled'),
      dataIndex: 'isEnabled',
      width: 90,
      render: (enabled: boolean, m) => (
        <Switch
          size="small"
          checked={enabled}
          disabled={!isOwner}
          aria-label={`${s('enabled')}: ${m.name}`}
          onChange={(v) => toggle(m, v)}
        />
      ),
    },
    {
      title: s('name'),
      dataIndex: 'name',
      render: (name: string, m) => (
        <div>
          <div style={{ fontWeight: 500 }}>{name}</div>
          <Text type="secondary" style={{ fontSize: 11 }}>
            {m.code} · {t(`payments.provider.${m.provider}`)}
          </Text>
        </div>
      ),
    },
    {
      title: s('countries'),
      dataIndex: 'countries',
      render: (countries: string[]) => countries.map((c) => <Tag key={c}>{c}</Tag>),
    },
    {
      title: s('accountTypes'),
      dataIndex: 'accountTypes',
      render: (types: string[]) =>
        types.length === 0
          ? <Text type="secondary">{s('everyone')}</Text>
          : types.map((a) => <Tag key={a}>{t(`payments.settings.accountType.${a}`)}</Tag>),
    },
    {
      title: s('purposes'),
      dataIndex: 'purposes',
      render: (purposes: string[]) =>
        purposes.length === 0
          ? <Text type="secondary">{s('both')}</Text>
          : purposes.map((p) => <Tag key={p}>{t(`payments.purpose.${p}`)}</Tag>),
    },
    { title: s('sortOrder'), dataIndex: 'sortOrder', width: 80, align: 'center' as const },
    {
      title: s('readiness'),
      key: 'readiness',
      render: (_: unknown, m) => {
        if (!m.providerReady) return <Tag color="default">{s('notConfigured')}</Tag>;
        if (m.settingsErrors.length > 0) {
          return (
            <Tooltip title={m.settingsErrors.join('; ')}>
              <Tag color="orange">{s('incomplete')}</Tag>
            </Tooltip>
          );
        }
        return <Tag color="green">{s('ready')}</Tag>;
      },
    },
    {
      key: 'edit',
      width: 56,
      render: (_: unknown, m) => (
        <Button type="text" size="small" icon={<EditOutlined />} aria-label={s('edit')} onClick={() => setEditing(m)} />
      ),
    },
  ];

  return (
    <>
      <div className="page-header">
        <h1>{s('title')}</h1>
      </div>

      {!isOwner ? <Alert type="info" showIcon message={s('readOnly')} style={{ marginBottom: 16 }} /> : null}

      <Card size="small" title={s('deposit')} style={{ marginBottom: 16 }} loading={loading}>
        <Space align="center" wrap>
          <InputNumber
            min={0}
            max={100}
            step={0.5}
            precision={2}
            value={deposit}
            onChange={setDeposit}
            disabled={!isOwner}
            addonAfter="%"
            style={{ width: 160 }}
          />
          {isOwner ? (
            <Button type="primary" loading={savingDeposit} disabled={deposit === savedDeposit} onClick={saveDeposit}>
              {t('common.save')}
            </Button>
          ) : null}
          <Text type="secondary">{s('depositHint')}</Text>
        </Space>
      </Card>

      <Card
        size="small"
        title={s('methods')}
        extra={
          isOwner ? (
            <Button size="small" icon={<PlusOutlined />} onClick={() => setEditing(null)}>
              {s('addBank')}
            </Button>
          ) : null
        }
      >
        <Table<PaymentMethodAdmin>
          dataSource={methods}
          columns={columns}
          rowKey="id"
          size="small"
          loading={loading}
          pagination={false}
          scroll={{ x: 'max-content' }}
        />
      </Card>

      <PaymentMethodDrawer
        method={editing ?? null}
        open={editing !== undefined}
        readOnly={!isOwner}
        onClose={() => setEditing(undefined)}
        onSaved={(m) => {
          replace(m);
          setEditing(undefined);
        }}
      />
    </>
  );
}
