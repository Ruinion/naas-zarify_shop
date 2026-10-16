'use client';

import { useCallback, useEffect, useState } from 'react';
import {
  App, Button, Checkbox, Dropdown, Form, Input, Modal, Table, Tag, Typography,
} from 'antd';
import type { MenuProps } from 'antd';
import {
  EditOutlined, KeyOutlined, LockOutlined, MoreOutlined, PlusOutlined, UnlockOutlined,
} from '@ant-design/icons';
import type { Country, CreatedStaffMember, StaffMember } from '@zarify/shared-types';
import { apiGet, apiPatch, apiPost } from '@/lib/api';
import { useAdminI18n } from '@/lib/i18n';
import { ALL_COUNTRIES, COUNTRY_FLAG, CountryTag } from '@/lib/regions';
import { formatPhone } from '@/lib/formatPhone';

const { Text, Paragraph } = Typography;

interface NewManagerForm {
  email: string;
  fullName?: string;
  phone?: string;
  countries: Country[];
}

/** The API's own message when it has one (e.g. "This email is already registered"). */
function apiMessage(err: unknown): string | null {
  const data = (err as { response?: { data?: { message?: unknown } } })?.response?.data;
  return typeof data?.message === 'string' ? data.message : null;
}

/**
 * The owner's team: who the managers are and which countries each works
 * with. A manager sees the orders, buyers and chats of their countries only.
 */
export default function StaffTab() {
  const { t } = useAdminI18n();
  const { message, modal } = App.useApp();
  const [staff, setStaff] = useState<StaffMember[]>([]);
  const [loading, setLoading] = useState(false);
  const [adding, setAdding] = useState(false);
  const [saving, setSaving] = useState(false);
  const [editing, setEditing] = useState<StaffMember | null>(null);
  const [editCountries, setEditCountries] = useState<Country[]>([]);
  const [form] = Form.useForm<NewManagerForm>();

  const load = useCallback(async () => {
    setLoading(true);
    try {
      setStaff(await apiGet<StaffMember[]>('/users/staff'));
    } catch {
      message.error(t('users.loadError'));
    } finally {
      setLoading(false);
    }
  }, [message, t]);

  useEffect(() => { load(); }, [load]);

  const replace = (member: StaffMember) =>
    setStaff((prev) => prev.map((m) => (m.id === member.id ? member : m)));

  const countryOptions = ALL_COUNTRIES.map((c) => ({
    value: c,
    label: `${COUNTRY_FLAG[c]} ${t(`regions.countries.${c}`)}`,
  }));

  const createManager = async (values: NewManagerForm) => {
    setSaving(true);
    try {
      const created = await apiPost<CreatedStaffMember>('/users/staff', {
        email: values.email.trim(),
        fullName: values.fullName?.trim() || undefined,
        phone: values.phone?.trim() || undefined,
        countries: values.countries ?? [],
      });
      setStaff((prev) => [...prev, created.member]);
      setAdding(false);
      form.resetFields();
      Modal.success({
        title: t('staff.createdTitle'),
        content: (
          <div>
            <Paragraph style={{ marginBottom: 8 }}>{t('staff.createdHint')}</Paragraph>
            <Paragraph style={{ marginBottom: 4 }}>
              {t('users.colEmail')}: <Text strong copyable>{created.member.email}</Text>
            </Paragraph>
            <Paragraph style={{ marginBottom: 0 }}>
              {t('staff.password')}: <Text strong code copyable>{created.temporaryPassword}</Text>
            </Paragraph>
          </div>
        ),
      });
    } catch (err) {
      message.error(apiMessage(err) ?? t('users.actionError'));
    } finally {
      setSaving(false);
    }
  };

  const saveCountries = async () => {
    if (!editing) return;
    setSaving(true);
    try {
      replace(await apiPatch<StaffMember>(`/users/${editing.id}/countries`, { countries: editCountries }));
      setEditing(null);
      message.success(t('staff.countriesSaved'));
    } catch (err) {
      message.error(apiMessage(err) ?? t('users.actionError'));
    } finally {
      setSaving(false);
    }
  };

  const toggleBlock = (member: StaffMember) => {
    const next = !member.isBlocked;
    modal.confirm({
      title: next ? t('users.blockConfirm') : t('users.unblockConfirm'),
      okButtonProps: { danger: next },
      onOk: async () => {
        try {
          await apiPatch(`/users/${member.id}/block`, { isBlocked: next });
          replace({ ...member, isBlocked: next });
          message.success(t('users.actionSuccess'));
        } catch {
          message.error(t('users.actionError'));
        }
      },
    });
  };

  const resetPassword = (member: StaffMember) => {
    modal.confirm({
      title: t('users.resetConfirm'),
      onOk: async () => {
        try {
          const result = await apiPost<{ message: string }>(`/users/${member.id}/reset-password`, {});
          Modal.success({ title: t('users.tempPasswordMsg'), content: result.message });
        } catch {
          message.error(t('users.actionError'));
        }
      },
    });
  };

  const columns = [
    {
      title: t('users.colName'),
      key: 'name',
      render: (_: unknown, m: StaffMember) => (
        <div>
          <div style={{ fontSize: 13, fontWeight: 500, color: 'var(--text-primary)' }}>
            {m.fullName || m.email}
          </div>
          {m.fullName && <div style={{ fontSize: 12, color: 'var(--text-tertiary)' }}>{m.email}</div>}
        </div>
      ),
    },
    {
      title: t('staff.role'),
      key: 'role',
      width: 140,
      render: (_: unknown, m: StaffMember) =>
        m.role === 'OWNER'
          ? <Tag color="gold">{t('nav.owner')}</Tag>
          : <Tag>{t('nav.manager')}</Tag>,
    },
    {
      title: t('staff.countries'),
      key: 'countries',
      render: (_: unknown, m: StaffMember) => {
        if (m.role === 'OWNER') return <Text type="secondary" style={{ fontSize: 13 }}>{t('staff.allCountries')}</Text>;
        if (m.managedCountries.length === 0) return <Tag color="orange">{t('staff.noCountries')}</Tag>;
        return (
          <span style={{ display: 'inline-flex', gap: 4, flexWrap: 'wrap' }}>
            {m.managedCountries.map((c) => <CountryTag key={c} country={c} />)}
          </span>
        );
      },
    },
    {
      title: t('users.colPhone'),
      dataIndex: 'phone',
      key: 'phone',
      width: 170,
      render: (phone: string | null) => (
        <span style={{ fontSize: 13, color: phone ? 'var(--text-secondary)' : 'var(--text-tertiary)' }}>
          {formatPhone(phone) || '—'}
        </span>
      ),
    },
    {
      title: t('users.colStatus'),
      key: 'status',
      width: 120,
      render: (_: unknown, m: StaffMember) => m.isBlocked
        ? <Tag color="red">{t('users.statusBlocked')}</Tag>
        : <Tag color="green">{t('users.statusActive')}</Tag>,
    },
    {
      key: 'actions',
      width: 48,
      render: (_: unknown, m: StaffMember) => {
        if (m.role === 'OWNER') return null;
        const items: MenuProps['items'] = [
          {
            key: 'countries',
            icon: <EditOutlined />,
            label: t('staff.editCountries'),
            onClick: () => { setEditing(m); setEditCountries(m.managedCountries); },
          },
          { key: 'reset', icon: <KeyOutlined />, label: t('users.resetPassword'), onClick: () => resetPassword(m) },
          { type: 'divider' as const },
          {
            key: 'block',
            icon: m.isBlocked ? <UnlockOutlined /> : <LockOutlined />,
            label: m.isBlocked ? t('users.unblock') : t('users.block'),
            danger: !m.isBlocked,
            onClick: () => toggleBlock(m),
          },
        ];
        return (
          <Dropdown menu={{ items }} trigger={['click']} placement="bottomRight">
            <Button type="text" icon={<MoreOutlined />} size="small" aria-label={t('staff.actions')} />
          </Dropdown>
        );
      },
    },
  ];

  return (
    <>
      <div style={{ display: 'flex', alignItems: 'center', gap: 12, padding: '12px 0 4px', flexWrap: 'wrap' }}>
        <Text type="secondary" style={{ fontSize: 13, flex: 1, minWidth: 240 }}>{t('staff.intro')}</Text>
        <Button type="primary" icon={<PlusOutlined />} onClick={() => setAdding(true)}>
          {t('staff.add')}
        </Button>
      </div>

      <Table
        dataSource={staff}
        columns={columns}
        rowKey="id"
        loading={loading}
        size="small"
        className="users-table"
        pagination={false}
        rowClassName={(m) => (m.isBlocked ? 'row-blocked' : '')}
        style={{ marginTop: 8 }}
      />

      <Modal
        title={t('staff.addTitle')}
        open={adding}
        onCancel={() => setAdding(false)}
        onOk={() => form.submit()}
        okText={t('staff.create')}
        confirmLoading={saving}
        destroyOnHidden
      >
        <Form form={form} layout="vertical" onFinish={createManager} initialValues={{ countries: [] }} preserve={false}>
          <Form.Item
            name="email"
            label={t('users.colEmail')}
            rules={[{ required: true, type: 'email', message: t('staff.emailRequired') }]}
          >
            <Input autoComplete="off" placeholder="manager@naas-zarify.com" />
          </Form.Item>
          <Form.Item name="fullName" label={t('users.colName')}>
            <Input autoComplete="off" maxLength={200} />
          </Form.Item>
          <Form.Item name="phone" label={t('users.colPhone')}>
            <Input autoComplete="off" maxLength={32} />
          </Form.Item>
          <Form.Item name="countries" label={t('staff.countries')} extra={t('staff.countriesHint')}>
            <Checkbox.Group options={countryOptions} />
          </Form.Item>
        </Form>
      </Modal>

      <Modal
        title={editing ? `${t('staff.editCountries')}: ${editing.fullName || editing.email}` : ''}
        open={editing !== null}
        onCancel={() => setEditing(null)}
        onOk={saveCountries}
        okText={t('staff.save')}
        confirmLoading={saving}
      >
        <Paragraph type="secondary" style={{ fontSize: 13 }}>{t('staff.countriesHint')}</Paragraph>
        <Checkbox.Group
          options={countryOptions}
          value={editCountries}
          onChange={(values) => setEditCountries(values as Country[])}
        />
        {editCountries.length === 0 && (
          <Paragraph type="warning" style={{ marginTop: 12, marginBottom: 0, fontSize: 13 }}>
            {t('staff.noCountriesWarning')}
          </Paragraph>
        )}
      </Modal>
    </>
  );
}
