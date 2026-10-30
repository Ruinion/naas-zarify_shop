'use client';

import { useEffect, useMemo, useState, type ReactNode } from 'react';
import {
  Alert, App, Button, Card, Skeleton, Space, Table, Tag, Tooltip, Typography,
} from 'antd';
import type { ColumnsType } from 'antd/es/table';
import { EditOutlined, GlobalOutlined, ReloadOutlined, SafetyCertificateOutlined } from '@ant-design/icons';
import { apiGet, apiPost, apiErrorMessage, labelledApiError } from '@/lib/api';
import { useAdminI18n, intlLocale, type Locale } from '@/lib/i18n';
import ManualRateModal from './ManualRateModal';

const { Text } = Typography;

interface CbrRate {
  code: string;
  name: string;
  rateToRub: number;
  rateToCny: number;
  payable: boolean;
  /** Set by the owner by hand; `cbrRateToRub` keeps the Central Bank's own figure. */
  manual?: boolean;
  cbrRateToRub?: number;
}

interface CbrResponse {
  date: string | null;
  updatedAt: string;
  source: string;
  manualCount?: number;
  rates: CbrRate[];
}

interface RefreshResult {
  date: string | null;
  manualCleared: number;
}

// First table: home currency + currencies a buyer can pay with — fixed order.
const PRIMARY_ORDER = ['RUB', 'USD', 'CNY', 'TRY'];

// BCP-47 tags for locale-aware number/region formatting.
const LOCALE_BCP47: Record<Locale, string> = {
  en: 'en-US',
  ru: 'ru-RU',
  tr: 'tr-TR',
  es: 'es-ES',
  fa: intlLocale('fa'),
};

// Most ISO currency codes start with their ISO-3166 country code. A few need an
// explicit mapping (or have no country at all, e.g. the IMF's XDR).
const COUNTRY_CODE_OVERRIDE: Record<string, string> = { EUR: 'eu', XDR: '' };

function countryCodeFor(code: string): string {
  if (code in COUNTRY_CODE_OVERRIDE) return COUNTRY_CODE_OVERRIDE[code];
  const cc = code.slice(0, 2).toLowerCase();
  return /^[a-z]{2}$/.test(cc) ? cc : '';
}

// Real flag images render consistently across platforms (Windows does not draw
// regional-indicator flag emoji, so those collapse to misaligned letter pairs).
function FlagIcon({ code }: { code: string }) {
  const cc = countryCodeFor(code);
  const [errored, setErrored] = useState(false);

  if (!cc || errored) {
    return (
      <span style={{ width: 24, textAlign: 'center', flexShrink: 0, fontSize: 16 }}>
        🌐
      </span>
    );
  }

  return (
    <img
      src={`https://flagcdn.com/24x18/${cc}.png`}
      srcSet={`https://flagcdn.com/48x36/${cc}.png 2x`}
      width={24}
      height={18}
      alt={code}
      loading="lazy"
      onError={() => setErrored(true)}
      style={{ borderRadius: 2, display: 'block', flexShrink: 0, objectFit: 'cover' }}
    />
  );
}

/**
 * Exchange rates (owner). The Central Bank's rates load daily; the owner may
 * set any currency's rate by hand, and "Update from the Central Bank" (after a
 * confirmation) replaces every rate, manual ones included, with today's.
 */
export default function CurrencyPage() {
  const { message, modal } = App.useApp();
  const { t, locale } = useAdminI18n();
  const bcp47 = LOCALE_BCP47[locale] ?? 'ru-RU';

  const [data, setData] = useState<CbrResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [editing, setEditing] = useState<CbrRate | null>(null);

  // Locale-aware helpers.
  const fmtRate = (v: number) =>
    v.toLocaleString(bcp47, { minimumFractionDigits: 2, maximumFractionDigits: 2 });

  const regionNames = useMemo(() => {
    if (typeof Intl === 'undefined' || !('DisplayNames' in Intl)) return null;
    try {
      return new Intl.DisplayNames([bcp47], { type: 'region' });
    } catch {
      return null;
    }
  }, [bcp47]);

  const countryNameFor = (code: string): string => {
    const cc = countryCodeFor(code).toUpperCase();
    if (!cc) return '—';
    try {
      return regionNames?.of(cc) ?? cc;
    } catch {
      return cc;
    }
  };

  const fetchRates = async () => {
    setLoading(true);
    try {
      const res = await apiGet<CbrResponse>('/currency/cbr');
      setData(res);
    } catch (err) {
      message.error(labelledApiError(err, t('currency.loadError')));
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchRates();
  }, []);

  const refreshAll = async () => {
    setRefreshing(true);
    try {
      const result = await apiPost<RefreshResult>('/currency/refresh');
      message.success(
        result.manualCleared > 0
          ? `${t('currency.refreshSuccess')}. ${t('currency.manualReplaced')}: ${result.manualCleared}`
          : t('currency.refreshSuccess'),
      );
      await fetchRates();
    } catch (err) {
      message.error(apiErrorMessage(err, t('currency.refreshError')));
    } finally {
      setRefreshing(false);
    }
  };

  // Every rate changes for every buyer at once: ask first.
  const confirmRefresh = () => {
    const manualCount = data?.manualCount ?? 0;
    modal.confirm({
      title: t('currency.confirmTitle'),
      content: (
        <div>
          <p style={{ marginBottom: manualCount > 0 ? 8 : 0 }}>{t('currency.confirmBody')}</p>
          {manualCount > 0 && (
            <p style={{ marginBottom: 0, fontWeight: 500 }}>
              {t('currency.confirmManual')}: {manualCount}
            </p>
          )}
        </div>
      ),
      okText: t('currency.confirmOk'),
      cancelText: t('common.cancel'),
      onOk: refreshAll,
    });
  };

  // Primary group (fixed order) and the decorative group (alphabetical).
  const { primary, decorative } = useMemo(() => {
    const rates = data?.rates ?? [];
    const primaryRows = PRIMARY_ORDER.map((code) =>
      rates.find((r) => r.code === code),
    ).filter((r): r is CbrRate => Boolean(r));

    const decorativeRows = rates
      .filter((r) => !PRIMARY_ORDER.includes(r.code))
      .sort((a, b) => a.code.localeCompare(b.code));

    return { primary: primaryRows, decorative: decorativeRows };
  }, [data]);

  // Shared columns. `offset` keeps the № column continuous across both tables.
  const makeColumns = (offset: number): ColumnsType<CbrRate> => [
    {
      title: '№',
      width: 64,
      align: 'center',
      render: (_v, _r, index) => (
        <Text type="secondary" style={{ fontVariantNumeric: 'tabular-nums' }}>
          {offset + index + 1}
        </Text>
      ),
    },
    {
      title: t('currency.colCurrency'),
      dataIndex: 'name',
      render: (name: string, r) => (
        <Space size={10} align="center">
          <FlagIcon code={r.code} />
          <span style={{ fontWeight: 600 }}>{name}</span>
        </Space>
      ),
    },
    {
      title: t('currency.colCountry'),
      width: 220,
      render: (_v, r) => <Text type="secondary">{countryNameFor(r.code)}</Text>,
    },
    {
      title: t('currency.colCode'),
      dataIndex: 'code',
      width: 110,
      render: (code: string) => (
        <Tag style={{ fontFamily: 'monospace', fontWeight: 600 }}>{code}</Tag>
      ),
    },
    {
      title: t('currency.colRateRub'),
      dataIndex: 'rateToRub',
      width: 220,
      align: 'end',
      render: (v: number, r) => (
        <Space size={8} align="center">
          {r.manual && (
            <Tooltip
              title={r.cbrRateToRub !== undefined ? `${t('currency.cbrRate')}: ${fmtRate(r.cbrRateToRub)} ₽` : undefined}
            >
              <Tag color="orange" style={{ marginInlineEnd: 0 }}>{t('currency.manualTag')}</Tag>
            </Tooltip>
          )}
          <Text style={{ fontSize: 15, fontVariantNumeric: 'tabular-nums' }}>
            {fmtRate(v)}
          </Text>
        </Space>
      ),
    },
    {
      title: t('currency.colRateCny'),
      dataIndex: 'rateToCny',
      width: 180,
      align: 'end',
      render: (v: number) => (
        <Text style={{ fontSize: 15, fontVariantNumeric: 'tabular-nums' }}>
          {fmtRate(v)}
        </Text>
      ),
    },
    {
      key: 'edit',
      width: 56,
      align: 'center',
      // The rouble is the base currency: always 1.
      render: (_v, r) => r.code === 'RUB' ? null : (
        <Tooltip title={t('currency.editRate')}>
          <Button
            type="text"
            size="small"
            icon={<EditOutlined />}
            aria-label={`${t('currency.editRate')} ${r.code}`}
            onClick={() => setEditing(r)}
          />
        </Tooltip>
      ),
    },
  ];

  // One self-contained table with its own icon + title header.
  const renderSection = (
    icon: ReactNode,
    title: string,
    rows: CbrRate[],
    offset: number,
  ) => (
    <Card
      style={{ borderRadius: 12, border: '1px solid var(--border-light)' }}
      styles={{ body: { padding: 0 } }}
    >
      <div style={{ padding: '14px 24px', borderBottom: '1px solid var(--border-light)' }}>
        <Space size={8} align="center">
          {icon}
          <Text strong style={{ fontSize: 15 }}>{title}</Text>
        </Space>
      </div>
      <Table
        dataSource={rows}
        columns={makeColumns(offset)}
        rowKey="code"
        pagination={false}
        size="middle"
      />
    </Card>
  );

  const dateLabel = data?.date ? `${t('currency.rateOn')} ${data.date}` : '';
  const syncedLabel = data?.updatedAt
    ? `${t('currency.updated')} ${new Date(data.updatedAt).toLocaleString(bcp47)}`
    : '';

  return (
    <>
      <div className="page-header">
        <div>
          <h1>{t('currency.title')}</h1>
          <Text type="secondary" style={{ fontSize: 13 }}>
            {t('currency.sourceName')}
            {dateLabel && ` · ${dateLabel}`}
            {syncedLabel && ` · ${syncedLabel}`}
          </Text>
        </div>
        <Tooltip title={t('currency.refreshTooltip')}>
          <Button
            icon={<ReloadOutlined />}
            loading={refreshing}
            onClick={confirmRefresh}
            type="primary"
          >
            {t('currency.refresh')}
          </Button>
        </Tooltip>
      </div>

      {(data?.manualCount ?? 0) > 0 && (
        <Alert
          type="warning"
          showIcon
          style={{ marginBottom: 16 }}
          message={`${t('currency.manualNoticeLabel')}: ${data?.manualCount}. ${t('currency.manualNotice')}`}
        />
      )}

      <ManualRateModal<CbrResponse>
        rate={editing}
        onClose={() => setEditing(null)}
        onSaved={setData}
        formatRate={fmtRate}
      />

      {loading ? (
        <Card style={{ borderRadius: 12, border: '1px solid var(--border-light)' }}>
          <Skeleton active paragraph={{ rows: 8 }} />
        </Card>
      ) : !data || data.rates.length === 0 ? (
        <Card style={{ borderRadius: 12, border: '1px solid var(--border-light)' }}>
          <div style={{ padding: 24, textAlign: 'center' }}>
            <Text type="secondary">{t('currency.unavailable')}</Text>
          </div>
        </Card>
      ) : (
        <Space direction="vertical" size={16} style={{ display: 'flex' }}>
          {renderSection(
            <SafetyCertificateOutlined style={{ color: '#52c41a', fontSize: 18 }} />,
            t('currency.payableGroup'),
            primary,
            0,
          )}
          {renderSection(
            <GlobalOutlined style={{ color: '#8c8c8c', fontSize: 18 }} />,
            t('currency.infoGroup'),
            decorative,
            primary.length,
          )}
        </Space>
      )}
    </>
  );
}
