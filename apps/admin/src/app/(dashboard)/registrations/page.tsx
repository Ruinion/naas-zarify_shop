'use client';

import { useCallback, useEffect, useState } from 'react';
import { App, Card, Select, Table, Tag } from 'antd';
import type { AdminUserListItem, Country, RegistrationStatus } from '@zarify/shared-types';
import { apiGet, labelledApiError } from '@/lib/api';
import { useAdminI18n } from '@/lib/i18n';
import { formatPhone } from '@/lib/formatPhone';
import { CountryTag, ScopeNotice } from '@/lib/regions';
import { RegistrationStatusTag } from '@/components/users/RegistrationStatusTag';

type StatusFilter = RegistrationStatus | 'ALL';

const QUEUE_STATUSES: StatusFilter[] = [
  'PENDING',
  'RESUBMIT_REQUIRED',
  'REJECTED',
  'APPROVED',
  'ALL',
];

function getDisplayName(u: AdminUserListItem): string {
  return (u.accountType === 'COMPANY'
    ? (u.companyName || u.fullName || '')
    : (u.fullName || '')).toLowerCase();
}

export default function RegistrationsPage() {
  const { message } = App.useApp();
  const { t } = useAdminI18n();
  const [rows, setRows] = useState<AdminUserListItem[]>([]);
  const [loading, setLoading] = useState(false);
  const [status, setStatus] = useState<StatusFilter>('PENDING');

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const data = await apiGet<AdminUserListItem[]>('/users/registrations', { status });
      setRows(data);
    } catch (err) {
      message.error(labelledApiError(err, t('users.registration.loadError')));
    } finally {
      setLoading(false);
    }
  }, [status, message, t]);

  useEffect(() => { load(); }, [load]);

  const columns = [
    {
      title: t('users.colType'),
      dataIndex: 'accountType',
      key: 'accountType',
      width: 100,
      render: (type: string) => (
        <Tag color={type === 'COMPANY' ? 'blue' : 'gold'}>
          {type === 'COMPANY' ? t('users.company') : t('users.individual')}
        </Tag>
      ),
    },
    {
      title: t('users.colName'),
      key: 'name',
      sorter: (a: AdminUserListItem, b: AdminUserListItem) =>
        getDisplayName(a).localeCompare(getDisplayName(b), 'ru'),
      render: (_: unknown, u: AdminUserListItem) => (
        <span style={{ fontSize: 13, fontWeight: 500, color: 'var(--text-primary)' }}>
          {u.accountType === 'COMPANY'
            ? (u.companyName || u.fullName || '—')
            : (u.fullName || '—')}
        </span>
      ),
    },
    {
      title: t('regions.colRegion'),
      dataIndex: 'region',
      key: 'region',
      width: 110,
      render: (region: Country | null | undefined) => <CountryTag country={region} />,
    },
    {
      title: t('users.colPhone'),
      dataIndex: 'phone',
      key: 'phone',
      width: 150,
      render: (phone: string | null) => {
        const formatted = formatPhone(phone);
        return formatted
          ? <span style={{ fontSize: 13, color: 'var(--text-secondary)', whiteSpace: 'nowrap' }}>{formatted}</span>
          : <span style={{ fontSize: 13, color: 'var(--text-tertiary)' }}>—</span>;
      },
    },
    {
      title: t('users.colEmail'),
      dataIndex: 'email',
      key: 'email',
      width: 180,
      ellipsis: true,
      render: (email: string) => (
        <span style={{ fontSize: 13, color: 'var(--text-secondary)' }}>{email}</span>
      ),
    },
    {
      title: t('users.registration.colSubmitted'),
      dataIndex: 'createdAt',
      key: 'createdAt',
      width: 140,
      sorter: (a: AdminUserListItem, b: AdminUserListItem) =>
        a.createdAt.localeCompare(b.createdAt),
      render: (d: string) => (
        <span style={{ fontSize: 12, color: 'var(--text-secondary)', whiteSpace: 'nowrap' }}>
          {new Date(d).toLocaleString(undefined, {
            day: '2-digit', month: '2-digit', year: 'numeric',
            hour: '2-digit', minute: '2-digit',
          })}
        </span>
      ),
    },
    {
      title: t('users.registration.colRegStatus'),
      dataIndex: 'registrationStatus',
      key: 'registrationStatus',
      width: 150,
      render: (s: RegistrationStatus | undefined) => <RegistrationStatusTag status={s} />,
    },
  ];

  return (
    <div>
      <div style={{ marginBottom: 16 }}>
        <h2 style={{ margin: 0, fontSize: 20, fontWeight: 600, color: 'var(--text-primary)' }}>
          {t('users.registration.title')}
        </h2>
        <p style={{ margin: '6px 0 0', fontSize: 13, color: 'var(--text-tertiary)' }}>
          {t('users.registration.intro')}
        </p>
      </div>

      <ScopeNotice />

      <Card
        size="small"
        style={{ border: '1px solid var(--border-light)' }}
        styles={{ body: { padding: 16 } }}
      >
        <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', alignItems: 'center', marginBottom: 12 }}>
          <Select
            size="small"
            value={status}
            onChange={(v) => setStatus(v)}
            style={{ width: 200 }}
            options={QUEUE_STATUSES.map((s) => ({
              value: s,
              label: s === 'ALL'
                ? t('users.registration.filterAll')
                : t(`users.registration.status.${s}`),
            }))}
          />
        </div>

        <Table
          dataSource={rows}
          columns={columns}
          rowKey="id"
          loading={loading}
          size="small"
          pagination={{ pageSize: 20, showSizeChanger: false }}
          onRow={(u) => ({
            onClick: () => window.open(`/users/${u.id}`, '_blank'),
            style: { cursor: 'pointer' },
          })}
        />
      </Card>
    </div>
  );
}
