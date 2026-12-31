'use client';

import { useEffect, useState, useCallback, useMemo } from 'react';
import {
  App, Button, Card, Input, Modal, Select, Tabs, Table, Tag, Tooltip, Dropdown,
} from 'antd';
import type { MenuProps } from 'antd';
import { CloseOutlined, MoreOutlined, LockOutlined, UnlockOutlined, KeyOutlined, SearchOutlined } from '@ant-design/icons';
import type { AdminUserListItem, Country, RegistrationStatus } from '@zarify/shared-types';
import { apiGet, apiPatch, apiPost, labelledApiError } from '@/lib/api';
import { useAdminI18n } from '@/lib/i18n';
import { formatPhone } from '@/lib/formatPhone';
import { ALL_COUNTRIES, COUNTRY_FLAG, CountryTag, ScopeNotice, scopeCovers, useMyScope } from '@/lib/regions';
import { RegistrationStatusTag } from '@/components/users/RegistrationStatusTag';
import StaffTab from './StaffTab';

interface BuyerFilters {
  type: 'ALL' | 'INDIVIDUAL' | 'COMPANY';
  /** 'ALL', a country, or 'NONE' (buyers with no region: the owner's alone). */
  region: 'ALL' | 'NONE' | Country;
  name: string;
  inn: string;
  phone: string;
  email: string;
}

const EMPTY_FILTERS: BuyerFilters = { type: 'ALL', region: 'ALL', name: '', inn: '', phone: '', email: '' };

// The email column's ellipsis makes the buyers table fixed-layout, so the name
// column, the only one without a width, gets just what the others leave. Below
// this width the table scrolls sideways instead of squeezing the name.
const BUYER_TABLE_MIN_WIDTH = 1180;

function getDisplayName(u: AdminUserListItem): string {
  return (u.accountType === 'COMPANY'
    ? (u.companyName || u.fullName || '')
    : (u.fullName || '')).toLowerCase();
}

export default function UsersPage() {
  const { message, modal } = App.useApp();
  const { t } = useAdminI18n();
  const scope = useMyScope();

  const [buyers, setBuyers] = useState<AdminUserListItem[]>([]);
  const [loading, setLoading] = useState(false);
  const [filters, setFilters] = useState<BuyerFilters>(EMPTY_FILTERS);

  const loadBuyers = useCallback(async () => {
    setLoading(true);
    try {
      const data = await apiGet<AdminUserListItem[]>('/users/buyers');
      setBuyers(data);
    } catch (err) {
      message.error(labelledApiError(err, t('users.loadError')));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => { loadBuyers(); }, [loadBuyers]);

  const filteredBuyers = useMemo(() => {
    return buyers.filter((u) => {
      if (filters.type !== 'ALL' && u.accountType !== filters.type) return false;
      if (filters.region === 'NONE' && u.region) return false;
      if (filters.region !== 'ALL' && filters.region !== 'NONE' && u.region !== filters.region) return false;
      if (filters.name && !getDisplayName(u).includes(filters.name.toLowerCase())) return false;
      if (filters.inn && !(u.inn ?? '').toLowerCase().includes(filters.inn.toLowerCase())) return false;
      if (filters.phone && !(u.phone ?? '').toLowerCase().includes(filters.phone.toLowerCase())) return false;
      if (filters.email && !u.email.toLowerCase().includes(filters.email.toLowerCase())) return false;
      return true;
    });
  }, [buyers, filters]);

  const isFiltered = filters.type !== 'ALL' || filters.region !== 'ALL'
    || filters.name || filters.inn || filters.phone || filters.email;

  const setFilter = <K extends keyof BuyerFilters>(key: K, value: BuyerFilters[K]) =>
    setFilters((prev) => ({ ...prev, [key]: value }));

  const handleBlock = (user: AdminUserListItem) => {
    const isBlocked = user.isBlocked;
    modal.confirm({
      title: isBlocked ? t('users.unblockConfirm') : t('users.blockConfirm'),
      okButtonProps: { danger: !isBlocked },
      onOk: async () => {
        try {
          await apiPatch(`/users/${user.id}/block`, { isBlocked: !isBlocked });
          message.success(t('users.actionSuccess'));
          setBuyers((prev) =>
            prev.map((u) => u.id === user.id ? { ...u, isBlocked: !isBlocked } : u),
          );
        } catch (err) {
          message.error(labelledApiError(err, t('users.actionError')));
        }
      },
    });
  };

  const handleResetPassword = (user: AdminUserListItem) => {
    modal.confirm({
      title: t('users.resetConfirm'),
      onOk: async () => {
        try {
          const result = await apiPost<{ message: string }>(`/users/${user.id}/reset-password`, {});
          Modal.success({
            title: t('users.tempPasswordMsg'),
            content: result.message,
          });
        } catch (err) {
          message.error(labelledApiError(err, t('users.actionError')));
        }
      },
    });
  };

  const buyerColumns = [
    {
      title: t('users.colType'),
      dataIndex: 'accountType',
      key: 'accountType',
      width: 90,
      sorter: (a: AdminUserListItem, b: AdminUserListItem) => a.accountType.localeCompare(b.accountType),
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
      sorter: (a: AdminUserListItem, b: AdminUserListItem) =>
        (a.region ?? '').localeCompare(b.region ?? ''),
      render: (region: Country | null | undefined) => <CountryTag country={region} />,
    },
    {
      title: t('users.colInn'),
      dataIndex: 'inn',
      key: 'inn',
      width: 120,
      sorter: (a: AdminUserListItem, b: AdminUserListItem) =>
        (a.inn ?? '').localeCompare(b.inn ?? ''),
      render: (inn: string | null) => inn
        ? <span style={{ fontFamily: 'monospace', fontSize: 13, color: 'var(--text-secondary)' }}>{inn}</span>
        : <span style={{ fontSize: 13, color: 'var(--text-tertiary)' }}>—</span>,
    },
    {
      title: t('users.colPhone'),
      dataIndex: 'phone',
      key: 'phone',
      width: 150,
      sorter: (a: AdminUserListItem, b: AdminUserListItem) =>
        (a.phone ?? '').localeCompare(b.phone ?? ''),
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
      width: 150,
      ellipsis: true,
      sorter: (a: AdminUserListItem, b: AdminUserListItem) => a.email.localeCompare(b.email),
      render: (email: string) => (
        <span style={{ fontSize: 13, color: 'var(--text-secondary)', whiteSpace: 'nowrap' }}>{email}</span>
      ),
    },
    {
      title: <span style={{ whiteSpace: 'nowrap' }}>{t('users.colTotal')}</span>,
      dataIndex: 'ordersTotal',
      key: 'ordersTotal',
      width: 150,
      align: 'end' as const,
      sorter: (a: AdminUserListItem, b: AdminUserListItem) => a.ordersTotal - b.ordersTotal,
      render: (total: number) => total > 0
        ? <span style={{ fontSize: 13, color: 'var(--text-secondary)', fontWeight: 500 }}>
            {total.toLocaleString('ru-RU', { minimumFractionDigits: 2, maximumFractionDigits: 2 })} ₽
          </span>
        : <span style={{ fontSize: 13, color: 'var(--text-tertiary)' }}>—</span>,
    },
    {
      title: t('users.colOrders'),
      dataIndex: 'ordersCount',
      key: 'ordersCount',
      width: 90,
      align: 'end' as const,
      sorter: (a: AdminUserListItem, b: AdminUserListItem) => a.ordersCount - b.ordersCount,
      render: (count: number) => (
        <span style={{ fontSize: 13, fontWeight: count > 0 ? 500 : 400, color: count > 0 ? 'var(--text-secondary)' : 'var(--text-tertiary)' }}>
          {count}
        </span>
      ),
    },
    {
      title: t('users.colStatus'),
      key: 'status',
      width: 160,
      sorter: (a: AdminUserListItem, b: AdminUserListItem) =>
        Number(a.isBlocked) - Number(b.isBlocked),
      render: (_: unknown, u: AdminUserListItem) => {
        const reg = u.registrationStatus as RegistrationStatus | undefined;
        if (reg && reg !== 'APPROVED') {
          return <RegistrationStatusTag status={reg} />;
        }
        return u.isBlocked
          ? <Tag color="red">{t('users.statusBlocked')}</Tag>
          : <Tag color="green">{t('users.statusActive')}</Tag>;
      },
    },
    {
      key: 'actions',
      width: 48,
      render: (_: unknown, u: AdminUserListItem) => {
        // A buyer of another country (seen through an order) is changed by their own country's managers.
        if (!scopeCovers(scope, u.region)) return null;
        const items: MenuProps['items'] = [
          {
            key: 'reset',
            icon: <KeyOutlined />,
            label: t('users.resetPassword'),
            onClick: () => handleResetPassword(u),
          },
          { type: 'divider' as const },
          {
            key: 'block',
            icon: u.isBlocked ? <UnlockOutlined /> : <LockOutlined />,
            label: u.isBlocked ? t('users.unblock') : t('users.block'),
            danger: !u.isBlocked,
            onClick: () => handleBlock(u),
          },
        ];
        return (
          <Dropdown menu={{ items }} trigger={['click']} placement="bottomRight">
            <Tooltip title="Действия">
              <Button type="text" icon={<MoreOutlined />} size="small" />
            </Tooltip>
          </Dropdown>
        );
      },
    },
  ];

  const filterBar = (
    <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', alignItems: 'center', padding: '12px 0 4px' }}>
      <Select
        size="small"
        value={filters.type}
        onChange={(v) => setFilter('type', v)}
        style={{ width: 130 }}
        options={[
          { value: 'ALL', label: t('users.filterAll') },
          { value: 'INDIVIDUAL', label: t('users.individual') },
          { value: 'COMPANY', label: t('users.company') },
        ]}
      />
      {(scope.isOwner || scope.countries.length > 1) && (
        <Select
          size="small"
          value={filters.region}
          onChange={(v) => setFilter('region', v)}
          style={{ width: 150 }}
          aria-label={t('regions.colRegion')}
          options={[
            { value: 'ALL', label: t('regions.allRegions') },
            ...(scope.isOwner ? ALL_COUNTRIES : scope.countries).map((c) => ({
              value: c,
              label: `${COUNTRY_FLAG[c]} ${t(`regions.countries.${c}`)}`,
            })),
            ...(scope.isOwner ? [{ value: 'NONE', label: t('regions.unassigned') }] : []),
          ]}
        />
      )}
      <Input
        size="small"
        placeholder={t('users.colName')}
        prefix={<SearchOutlined style={{ color: 'var(--text-tertiary)', fontSize: 12 }} />}
        value={filters.name}
        onChange={(e) => setFilter('name', e.target.value)}
        allowClear
        style={{ width: 180 }}
      />
      <Input
        size="small"
        placeholder={t('users.colInn')}
        value={filters.inn}
        onChange={(e) => setFilter('inn', e.target.value)}
        allowClear
        style={{ width: 130 }}
      />
      <Input
        size="small"
        placeholder={t('users.colPhone')}
        value={filters.phone}
        onChange={(e) => setFilter('phone', e.target.value)}
        allowClear
        style={{ width: 150 }}
      />
      <Input
        size="small"
        placeholder={t('users.colEmail')}
        value={filters.email}
        onChange={(e) => setFilter('email', e.target.value)}
        allowClear
        style={{ width: 180 }}
      />
      {isFiltered && (
        <Button
          size="small"
          type="text"
          icon={<CloseOutlined />}
          onClick={() => setFilters(EMPTY_FILTERS)}
          style={{ color: 'var(--text-tertiary)' }}
        >
          {t('users.clearFilters')}
        </Button>
      )}
    </div>
  );

  const tabItems = [
    {
      key: 'buyers',
      label: t('users.tabs.buyers'),
      children: (
        <>
          {filterBar}
          <Table
            dataSource={filteredBuyers}
            columns={buyerColumns}
            rowKey="id"
            loading={loading}
            size="small"
            className="users-table"
            scroll={{ x: BUYER_TABLE_MIN_WIDTH }}
            pagination={{ pageSize: 20, showSizeChanger: false }}
            rowClassName={(u) => u.isBlocked ? 'row-blocked' : ''}
            onRow={(u) => ({ onClick: () => window.open(`/users/${u.id}`, '_blank'), style: { cursor: 'pointer' } })}
            style={{ marginTop: 8 }}
          />
        </>
      ),
    },
    // The team and their countries: the owner's to manage.
    ...(scope.isOwner
      ? [{ key: 'managers', label: t('users.tabs.managers'), children: <StaffTab /> }]
      : []),
  ];

  return (
    <div>
      <div style={{ marginBottom: 16 }}>
        <h2 style={{ margin: 0, fontSize: 20, fontWeight: 600, color: 'var(--text-primary)' }}>
          {t('users.title')}
        </h2>
      </div>

      <ScopeNotice />

      <Card
        size="small"
        style={{ border: '1px solid var(--border-light)' }}
        styles={{ body: { padding: '0 16px 16px' } }}
      >
        <Tabs items={tabItems} />
      </Card>

      <style>{`
        .row-blocked td { opacity: 0.5; }
        .users-table .ant-table-thead th { white-space: nowrap; }
      `}</style>
    </div>
  );
}
