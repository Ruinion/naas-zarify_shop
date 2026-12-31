'use client';

import { useEffect, useMemo, useState } from 'react';
import {
  Card, Col, Row, Segmented, Space, Table, Progress,
  Skeleton, Empty, Typography, Badge,
} from 'antd';
import {
  RiseOutlined, ShoppingOutlined, TeamOutlined,
  UserAddOutlined, TrophyOutlined,
} from '@ant-design/icons';
import {
  BarChart, Bar, XAxis, YAxis, CartesianGrid,
  Tooltip, Legend, ResponsiveContainer,
} from 'recharts';
import { apiGet } from '@/lib/api';
import type { DashboardMetrics } from '@zarify/shared-types';
import { intlLocale, useAdminI18n } from '@/lib/i18n';

const { Text } = Typography;

type Period = DashboardMetrics['period'];
type Metrics = DashboardMetrics;

export default function DashboardPage() {
  const { t, locale } = useAdminI18n();
  const [period, setPeriod] = useState<Period>('week');
  const [data, setData] = useState<Metrics | null>(null);
  const [allData, setAllData] = useState<Record<Period, Metrics | null>>({
    day: null, week: null, month: null,
  });
  const [loading, setLoading] = useState(true);

  const periodLabels = useMemo(
    () => ({
      day: t('dashboard.periodDay'),
      week: t('dashboard.periodWeek'),
      month: t('dashboard.periodMonth'),
    }),
    [t],
  );

  const fmtNum = (n: number) =>
    new Intl.NumberFormat(intlLocale(locale), { maximumFractionDigits: 0 }).format(n);

  const fmtRub = (n: number) =>
    new Intl.NumberFormat(intlLocale(locale), {
      style: 'currency', currency: 'RUB', maximumFractionDigits: 0,
    }).format(n);

  // Fetch selected period (with cache)
  useEffect(() => {
    let cancelled = false;
    if (allData[period]) {
      setData(allData[period]);
      setLoading(false);
      return;
    }
    setLoading(true);
    apiGet<Metrics>(`/dashboard?period=${period}`)
      .then((d) => {
        if (cancelled) return;
        setData(d);
        setAllData((prev) => ({ ...prev, [period]: d }));
      })
      .catch(() => {})
      .finally(() => { if (!cancelled) setLoading(false); });
    return () => { cancelled = true; };
  }, [period]);

  // Pre-fetch all three periods for the comparison chart
  useEffect(() => {
    (['day', 'week', 'month'] as Period[]).forEach((p) => {
      apiGet<Metrics>(`/dashboard?period=${p}`)
        .then((d) => setAllData((prev) => ({ ...prev, [p]: d })))
        .catch(() => {});
    });
  }, []);

  const dayKey = periodLabels.day;
  const weekKey = periodLabels.week;
  const monthKey = periodLabels.month;

  const chartData = [
    {
      name: t('dashboard.revenueK'),
      [dayKey]: allData.day ? +(allData.day.revenue / 1000).toFixed(1) : 0,
      [weekKey]: allData.week ? +(allData.week.revenue / 1000).toFixed(1) : 0,
      [monthKey]: allData.month ? +(allData.month.revenue / 1000).toFixed(1) : 0,
    },
    {
      name: t('dashboard.ordersCount'),
      [dayKey]: allData.day?.ordersCount ?? 0,
      [weekKey]: allData.week?.ordersCount ?? 0,
      [monthKey]: allData.month?.ordersCount ?? 0,
    },
    {
      name: t('dashboard.buyers'),
      [dayKey]: allData.day?.uniqueBuyers ?? 0,
      [weekKey]: allData.week?.uniqueBuyers ?? 0,
      [monthKey]: allData.month?.uniqueBuyers ?? 0,
    },
    {
      name: t('dashboard.newBuyers'),
      [dayKey]: allData.day?.newBuyers ?? 0,
      [weekKey]: allData.week?.newBuyers ?? 0,
      [monthKey]: allData.month?.newBuyers ?? 0,
    },
  ];

  const maxRevenue = data?.topProducts[0]?.revenue ?? 1;

  const topColumns = [
    {
      title: '#',
      width: 44,
      render: (_: unknown, __: unknown, i: number) => (
        <Badge
          count={i + 1}
          style={{
            backgroundColor:
              i === 0 ? '#FF6A00' : i === 1 ? '#8c8c8c' : i === 2 ? '#cd7f32' : '#d9d9d9',
            color: i > 2 ? '#555' : '#fff',
            boxShadow: 'none',
          }}
        />
      ),
    },
    { title: t('dashboard.product'), dataIndex: 'name', ellipsis: true },
    {
      title: t('dashboard.soldPcs'),
      dataIndex: 'totalSold',
      width: 110,
      align: 'end' as const,
      render: (v: number) => fmtNum(v),
    },
    {
      title: t('dashboard.revenue'),
      dataIndex: 'revenue',
      width: 200,
      render: (v: number) => (
        <Space direction="vertical" size={2} style={{ width: '100%' }}>
          <Text style={{ color: '#CC0C39', fontWeight: 600, fontSize: 13 }}>
            {fmtRub(v)}
          </Text>
          <Progress
            percent={Math.round((v / maxRevenue) * 100)}
            showInfo={false}
            strokeColor="#FF6A00"
            size="small"
          />
        </Space>
      ),
    },
  ];

  return (
    <div>
      {/* Header */}
      <div className="page-header">
        <h1>{t('dashboard.title')}</h1>
        <Segmented
          value={period}
          onChange={(v) => setPeriod(v as Period)}
          options={[
            { label: periodLabels.day, value: 'day' },
            { label: periodLabels.week, value: 'week' },
            { label: periodLabels.month, value: 'month' },
          ]}
          size="large"
        />
      </div>

      {/* KPI stat cards */}
      <Row gutter={[16, 16]} style={{ marginBottom: 24 }}>
        {([
          { title: t('dashboard.revenue'), value: fmtRub(data?.revenue ?? 0), icon: <RiseOutlined />, color: '#F87171', bg: 'rgba(248,113,113,0.15)' },
          { title: t('dashboard.ordersCount'), value: fmtNum(data?.ordersCount ?? 0), icon: <ShoppingOutlined />, color: '#FF8533', bg: 'rgba(255,133,51,0.15)' },
          { title: t('dashboard.buyers'), value: fmtNum(data?.uniqueBuyers ?? 0), icon: <TeamOutlined />, color: '#60A5FA', bg: 'rgba(96,165,250,0.15)' },
          { title: t('dashboard.newBuyers'), value: fmtNum(data?.newBuyers ?? 0), icon: <UserAddOutlined />, color: '#4ADE80', bg: 'rgba(74,222,128,0.15)' },
        ] as { title: string; value: string; icon: React.ReactNode; color: string; bg: string }[]).map(
          ({ title, value, icon, color, bg }) => (
            <Col xs={24} sm={12} xl={6} key={title}>
              <Card
                style={{ borderRadius: 12 }}
                styles={{ body: { padding: '20px 24px' } }}
              >
                {loading ? (
                  <Skeleton active paragraph={false} title={{ width: 130 }} />
                ) : (
                  <div style={{ display: 'flex', alignItems: 'center', gap: 16 }}>
                    <div style={{
                      width: 48, height: 48, borderRadius: 12,
                      background: bg, color,
                      display: 'flex', alignItems: 'center', justifyContent: 'center',
                      fontSize: 22, flexShrink: 0,
                    }}>
                      {icon}
                    </div>
                    <div>
                      <Text type="secondary" style={{ fontSize: 12 }}>{title}</Text>
                      <div style={{ fontSize: 24, fontWeight: 700, lineHeight: 1.2 }}>
                        {value}
                      </div>
                      <Text type="secondary" style={{ fontSize: 11 }}>
                        {periodLabels[period].toLowerCase()}
                      </Text>
                    </div>
                  </div>
                )}
              </Card>
            </Col>
          )
        )}
      </Row>

      {/* Chart + Top 5 */}
      <Row gutter={[16, 16]}>
        {/* Grouped bar chart: day / week / month comparison */}
        <Col xs={24} xl={14}>
          <Card
            title={t('dashboard.comparePeriods')}
            style={{ borderRadius: 12 }}
            styles={{ body: { padding: '16px 20px' } }}
          >
            {Object.values(allData).every((d) => d === null) ? (
              <Skeleton active paragraph={{ rows: 7 }} />
            ) : (
              <ResponsiveContainer width="100%" height={300}>
                <BarChart data={chartData} margin={{ top: 8, right: 16, left: 0, bottom: 0 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#2A2520" />
                  <XAxis dataKey="name" tick={{ fontSize: 12, fill: '#A09880' }} />
                  <YAxis tick={{ fontSize: 11, fill: '#A09880' }} />
                  <Tooltip
                    contentStyle={{
                      borderRadius: 8,
                      border: '1px solid #2A2520',
                      background: '#1A1A1A',
                      color: '#F5F2E8',
                      fontSize: 13,
                    }}
                    labelStyle={{ color: '#F5F2E8' }}
                    itemStyle={{ color: '#A09880' }}
                  />
                  <Legend wrapperStyle={{ fontSize: 12, paddingTop: 8, color: '#A09880' }} />
                  <Bar dataKey={dayKey} fill="#D4AF37" radius={[4, 4, 0, 0]} />
                  <Bar dataKey={weekKey} fill="#FF8533" radius={[4, 4, 0, 0]} />
                  <Bar dataKey={monthKey} fill="#F87171" radius={[4, 4, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            )}
          </Card>
        </Col>

        {/* Top 5 products */}
        <Col xs={24} xl={10}>
          <Card
            title={
              <Space>
                <TrophyOutlined style={{ color: '#FF8533' }} />
                {t('dashboard.topProducts')}
                <Text type="secondary" style={{ fontSize: 12, fontWeight: 400 }}>
                  · {periodLabels[period].toLowerCase()}
                </Text>
              </Space>
            }
            style={{ borderRadius: 12 }}
            styles={{ body: { padding: '0 0 8px' } }}
          >
            {loading ? (
              <div style={{ padding: '0 20px' }}>
                <Skeleton active paragraph={{ rows: 5 }} />
              </div>
            ) : !data?.topProducts.length ? (
              <Empty
                description={t('dashboard.noSales')}
                image={Empty.PRESENTED_IMAGE_SIMPLE}
                style={{ padding: '24px 0' }}
              />
            ) : (
              <Table
                dataSource={data.topProducts}
                columns={topColumns}
                rowKey="productId"
                pagination={false}
                size="small"
              />
            )}
          </Card>
        </Col>
      </Row>
    </div>
  );
}
