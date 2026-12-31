'use client';

import { useEffect, useMemo, useState } from 'react';
import { App, Button, Image, Popconfirm, Space, Switch, Table, Tag, Typography } from 'antd';
import { DeleteOutlined, EditOutlined, PlusOutlined } from '@ant-design/icons';
import Link from 'next/link';
import {
  BANNER_AUTOPLAY_MS,
  BANNER_DESKTOP_SIZE,
  BANNER_MOBILE_SIZE,
  bannerStatus,
  parseBannerLink,
  type BannerStatus,
} from '@zarify/shared-types';
import { apiDelete, apiGet, apiPatchUpload, labelledApiError } from '@/lib/api';
import { fill, intlLocale, useAdminI18n, type Locale } from '@/lib/i18n';
import { BannerModal } from '@/components/banners/BannerModal';
import {
  LANGUAGE_NAMES,
  categoryNodes,
  nodeKeyOf,
  type AdminBanner,
  type CategoryNode,
  type CategoryTree,
} from '@/components/banners/banner-form';

const STATUS_TAG: Record<BannerStatus, { color: string; key: string }> = {
  live: { color: 'success', key: 'banners.statusLive' },
  scheduled: { color: 'processing', key: 'banners.statusScheduled' },
  ended: { color: 'default', key: 'banners.statusEnded' },
  off: { color: 'default', key: 'banners.statusOff' },
};

const THUMB_HEIGHT = 36;

export default function BannersPage() {
  const { message } = App.useApp();
  const { t, locale } = useAdminI18n();
  const [banners, setBanners] = useState<AdminBanner[]>([]);
  const [categories, setCategories] = useState<CategoryTree[]>([]);
  const [loading, setLoading] = useState(true);
  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<AdminBanner | null>(null);
  const [toggling, setToggling] = useState<string | null>(null);

  const nodes = useMemo(() => categoryNodes(categories), [categories]);

  const fetchBanners = async () => {
    setLoading(true);
    try {
      setBanners(await apiGet<AdminBanner[]>('/banners/all'));
    } catch (err) {
      message.error(labelledApiError(err, t('banners.loadError')));
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchBanners();
    apiGet<CategoryTree[]>('/categories').then(setCategories).catch(() => {});
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  const openModal = (banner: AdminBanner | null) => {
    setEditing(banner);
    setModalOpen(true);
  };

  const toggleActive = async (banner: AdminBanner, isActive: boolean) => {
    const body = new FormData();
    body.append('isActive', String(isActive));
    setToggling(banner.id);
    try {
      await apiPatchUpload(`/banners/${banner.id}`, body);
      setBanners((prev) => prev.map((b) => (b.id === banner.id ? { ...b, isActive } : b)));
      message.success(t(isActive ? 'banners.switchedOn' : 'banners.switchedOff'));
    } catch (err) {
      message.error(labelledApiError(err, t('banners.saveError')));
    } finally {
      setToggling(null);
    }
  };

  const deleteBanner = async (id: string) => {
    try {
      await apiDelete(`/banners/${id}`);
      message.success(t('banners.deleted'));
      fetchBanners();
    } catch (err) {
      message.error(labelledApiError(err, t('banners.deleteError')));
    }
  };

  const columns = [
    {
      title: t('common.preview'),
      key: 'preview',
      width: 240,
      render: (_: unknown, b: AdminBanner) => (
        <Space size={8} align="center">
          <Image
            src={b.imageUrl}
            alt=""
            width={(THUMB_HEIGHT * BANNER_DESKTOP_SIZE.width) / BANNER_DESKTOP_SIZE.height}
            height={THUMB_HEIGHT}
            style={{ objectFit: 'cover', borderRadius: 4 }}
          />
          {b.mobileImageUrl && (
            <Image
              src={b.mobileImageUrl}
              alt=""
              width={(THUMB_HEIGHT * BANNER_MOBILE_SIZE.width) / BANNER_MOBILE_SIZE.height}
              height={THUMB_HEIGHT}
              style={{ objectFit: 'cover', borderRadius: 4 }}
            />
          )}
        </Space>
      ),
    },
    {
      title: t('banners.columnBanner'),
      key: 'banner',
      width: 240,
      render: (_: unknown, b: AdminBanner) => (
        <div>
          <Typography.Text type={b.title ? undefined : 'secondary'}>{b.title || t('banners.untitled')}</Typography.Text>
          <div style={{ fontSize: 12 }}>
            <LinkSummary linkUrl={b.linkUrl} nodes={nodes} />
          </div>
        </div>
      ),
    },
    {
      title: t('banners.languages'),
      key: 'languages',
      width: 170,
      render: (_: unknown, b: AdminBanner) =>
        b.languages.length === 0 ? (
          <Typography.Text type="secondary">{t('banners.allLanguages')}</Typography.Text>
        ) : (
          <Space size={[4, 4]} wrap>
            {b.languages.map((lang) => <Tag key={lang} style={{ margin: 0 }}>{LANGUAGE_NAMES[lang]}</Tag>)}
          </Space>
        ),
    },
    {
      title: t('banners.schedule'),
      key: 'schedule',
      width: 210,
      render: (_: unknown, b: AdminBanner) => {
        const status = STATUS_TAG[bannerStatus(b)];
        return (
          <div>
            <Tag color={status.color} style={{ margin: 0 }}>{t(status.key)}</Tag>
            <div style={{ fontSize: 12, marginTop: 4, color: 'var(--text-tertiary)' }}>
              {scheduleText(b, locale, t('banners.always'))}
            </div>
          </div>
        );
      },
    },
    { title: t('common.sortOrder'), dataIndex: 'sortOrder', width: 90 },
    {
      title: t('common.active'),
      key: 'isActive',
      width: 90,
      render: (_: unknown, b: AdminBanner) => (
        <Switch
          checked={b.isActive}
          loading={toggling === b.id}
          onChange={(checked) => toggleActive(b, checked)}
          aria-label={t('common.active')}
        />
      ),
    },
    {
      title: t('common.actions'),
      key: 'actions',
      width: 110,
      render: (_: unknown, b: AdminBanner) => (
        <Space>
          <Button size="small" type="primary" icon={<EditOutlined />} onClick={() => openModal(b)} aria-label={t('banners.editBanner')} />
          <Popconfirm title={t('banners.deleteConfirm')} onConfirm={() => deleteBanner(b.id)}>
            <Button size="small" danger icon={<DeleteOutlined />} aria-label={t('common.delete')} />
          </Popconfirm>
        </Space>
      ),
    },
  ];

  return (
    <>
      <div className="page-header">
        <h1>{t('banners.title')}</h1>
        <Button type="primary" icon={<PlusOutlined />} onClick={() => openModal(null)}>
          {t('banners.addBanner')}
        </Button>
      </div>
      <Typography.Paragraph type="secondary">
        {fill(t('banners.pageHint'), { s: BANNER_AUTOPLAY_MS / 1000 })}
      </Typography.Paragraph>

      <Table
        dataSource={banners}
        columns={columns}
        rowKey="id"
        loading={loading}
        pagination={false}
        scroll={{ x: 1200 }}
      />

      <BannerModal
        open={modalOpen}
        banner={editing}
        categories={categories}
        onClose={() => setModalOpen(false)}
        onSaved={() => {
          setModalOpen(false);
          fetchBanners();
        }}
      />
    </>
  );
}

/** Where a banner leads, in a few words; a product links to its admin page. */
function LinkSummary({ linkUrl, nodes }: { linkUrl: string | null; nodes: Map<string, CategoryNode> }) {
  const { t } = useAdminI18n();
  const link = linkUrl ? parseBannerLink(linkUrl) : null;
  // A link saved before the store-link rules: shown as is; the storefronts ignore it.
  if (!link && linkUrl) return <Typography.Text type="warning" dir="ltr">{linkUrl}</Typography.Text>;
  if (!link) return <Typography.Text type="secondary">{t('banners.linkNone')}</Typography.Text>;

  const kind = (key: string) => <Typography.Text type="secondary">{t(key)}: </Typography.Text>;
  switch (link.kind) {
    case 'product':
      return <>{kind('banners.linkProduct')}<Link href={`/products/${link.productId}`}>{t('banners.openProduct')}</Link></>;
    case 'category': {
      const key = nodeKeyOf(link);
      const node = key ? nodes.get(key) : undefined;
      return <>{kind('banners.linkCategory')}{node ? node.path.join(' / ') : '—'}</>;
    }
    case 'search':
      return <>{kind('banners.linkSearch')}«{link.query}»</>;
    case 'url':
      return (
        <>
          {kind('banners.linkWebsite')}
          <a href={link.url} target="_blank" rel="noopener noreferrer" dir="ltr">{link.url}</a>
        </>
      );
  }
}

function scheduleText(b: AdminBanner, locale: Locale, always: string): string {
  if (!b.startsAt && !b.endsAt) return always;
  const format = new Intl.DateTimeFormat(intlLocale(locale), { dateStyle: 'medium', timeStyle: 'short' });
  const from = b.startsAt ? format.format(new Date(b.startsAt)) : '…';
  const to = b.endsAt ? format.format(new Date(b.endsAt)) : '…';
  return `${from} — ${to}`;
}
