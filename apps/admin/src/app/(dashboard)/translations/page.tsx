'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Alert, App, Button, Card, Input, Progress, Select, Space, Table, Tag, Tooltip, Typography,
} from 'antd';
import { CheckOutlined, ReloadOutlined, ThunderboltOutlined } from '@ant-design/icons';
import { labelledApiError } from '@/lib/api';
import { useAdminI18n } from '@/lib/i18n';
import { TranslationsTransfer } from '@/components/i18n/TranslationsTransfer';
import {
  TARGET_LANGS,
  TRANSLATABLE_ENTITIES,
  approveTranslation,
  batchTranslateAll,
  fetchQueue,
  fetchReport,
  isProviderUnavailable,
  saveTranslations,
  type CoverageRow,
  type ProviderStatus,
  type QueueItem,
  type TargetLang,
  type TranslatableEntity,
} from '@/components/i18n/translations-api';

const { Text } = Typography;

/** One screenful of review. The API caps both the queue and a batch at 200. */
const QUEUE_LIMIT = 100;
const BATCH_LIMIT = 50;

const LANG_LABEL: Record<TargetLang, string> = { en: 'EN', tr: 'TR', fa: 'FA', es: 'ES' };

const ENTITY_LABEL_KEY: Record<TranslatableEntity, string> = {
  category: 'translations.entityCategory',
  subcategory: 'translations.entitySubcategory',
  sub_subcategory: 'translations.entitySubSubcategory',
  product: 'translations.entityProduct',
};

const rowKeyOf = (item: QueueItem) => `${item.entity}:${item.id}:${item.lang}`;

// ─── Coverage matrix ───

interface MatrixRow {
  entity: TranslatableEntity;
  cells: Partial<Record<TargetLang, CoverageRow>>;
}

function CoverageCell({ row, reviewedLabel }: { row?: CoverageRow; reviewedLabel: string }) {
  if (!row || row.total === 0) {
    return <Text style={{ color: 'var(--text-tertiary)' }}>—</Text>;
  }

  const translatedPct = Math.round((row.translated / row.total) * 100);
  const reviewedPct = Math.round((row.reviewed / row.total) * 100);

  return (
    <div>
      <Progress
        percent={translatedPct}
        size="small"
        showInfo={false}
        strokeColor={translatedPct === 100 ? '#4ADE80' : '#D4AF37'}
      />
      <div style={{ fontSize: 12, color: 'var(--text-tertiary)', fontVariantNumeric: 'tabular-nums' }}>
        {row.translated}/{row.total} · {reviewedPct}% {reviewedLabel}
      </div>
    </div>
  );
}

// ─────────────────────────────────────────
// Page
// ─────────────────────────────────────────

export default function TranslationsPage() {
  const { message, modal } = App.useApp();
  const { t } = useAdminI18n();

  const [provider, setProvider] = useState<ProviderStatus | null>(null);
  const [coverage, setCoverage] = useState<CoverageRow[]>([]);
  const [coverageLoading, setCoverageLoading] = useState(true);

  const [items, setItems] = useState<QueueItem[]>([]);
  const [queueLoading, setQueueLoading] = useState(true);
  const [entityFilter, setEntityFilter] = useState<TranslatableEntity>();
  const [langFilter, setLangFilter] = useState<TargetLang>();

  // Only rows the manager actually retyped; everything else is left untouched
  // on save, because a blank field clears a translation server-side.
  const [drafts, setDrafts] = useState<Record<string, string>>({});
  const [busyRow, setBusyRow] = useState<string | null>(null);
  const [batching, setBatching] = useState(false);

  const loadReport = useCallback(async () => {
    setCoverageLoading(true);
    try {
      const report = await fetchReport();
      setProvider(report.provider);
      setCoverage(report.rows);
    } catch (err) {
      message.error(labelledApiError(err, t('translations.loadError')));
    } finally {
      setCoverageLoading(false);
    }
  }, [message, t]);

  const loadQueue = useCallback(async () => {
    setQueueLoading(true);
    try {
      const res = await fetchQueue({ entity: entityFilter, lang: langFilter, limit: QUEUE_LIMIT });
      setItems(res.items);
      setDrafts({});
    } catch (err) {
      message.error(labelledApiError(err, t('translations.loadError')));
    } finally {
      setQueueLoading(false);
    }
  }, [entityFilter, langFilter, message, t]);

  useEffect(() => { loadReport(); }, [loadReport]);
  useEffect(() => { loadQueue(); }, [loadQueue]);

  const matrix = useMemo<MatrixRow[]>(
    () => TRANSLATABLE_ENTITIES.map((entity) => ({
      entity,
      cells: Object.fromEntries(
        coverage.filter((r) => r.entity === entity).map((r) => [r.lang, r]),
      ) as Partial<Record<TargetLang, CoverageRow>>,
    })),
    [coverage],
  );

  /** Replaces one queue row with what the write returned, so the grid keeps its place. */
  const patchItem = (key: string, next: Partial<QueueItem>) => {
    setItems((prev) => prev.map((item) => (rowKeyOf(item) === key ? { ...item, ...next } : item)));
  };

  const handleSaveRow = async (item: QueueItem) => {
    const key = rowKeyOf(item);
    const draft = drafts[key];
    if (draft === undefined) return;

    setBusyRow(key);
    try {
      const view = await saveTranslations(item.entity, item.id, { [item.lang]: { name: draft } });
      const language = view.translations[item.lang];
      patchItem(key, {
        translated: language.name,
        origin: language.origin ?? 'HUMAN',
        reviewedAt: language.reviewedAt,
        stale: language.stale,
      });
      setDrafts((prev) => {
        const { [key]: _saved, ...rest } = prev;
        return rest;
      });
      message.success(t('translations.saved'));
    } catch (err) {
      message.error(labelledApiError(err, t('translations.saveError')));
    } finally {
      setBusyRow(null);
    }
  };

  const handleApproveRow = async (item: QueueItem) => {
    const key = rowKeyOf(item);
    setBusyRow(key);
    try {
      const view = await approveTranslation(item.entity, item.id, item.lang);
      const language = view.translations[item.lang];
      patchItem(key, {
        origin: language.origin ?? 'HUMAN',
        reviewedAt: language.reviewedAt,
        stale: language.stale,
      });
      message.success(t('translations.approved'));
    } catch (err) {
      message.error(labelledApiError(err, t('translations.saveError')));
    } finally {
      setBusyRow(null);
    }
  };

  /**
   * Machine-fills one entity type and language, every page of it. The dry run
   * comes first so the manager sees how many rows are about to change before
   * anything is written; rows whose machine output is rejected stay empty.
   */
  const handleBatch = async () => {
    if (!entityFilter || !langFilter) return;

    setBatching(true);
    try {
      const preview = await batchTranslateAll(entityFilter, langFilter, {
        dryRun: true,
        limit: BATCH_LIMIT,
      });

      if (preview.candidates === 0) {
        message.info(t('translations.batchNothing'));
        return;
      }

      modal.confirm({
        title: t('translations.batchTitle'),
        content: `${t('translations.batchConfirm')} ${preview.candidates}`,
        okText: t('translations.batchRun'),
        cancelText: t('common.cancel'),
        onOk: async () => {
          try {
            const result = await batchTranslateAll(entityFilter, langFilter, {
              limit: BATCH_LIMIT,
            });
            message.success(`${t('translations.batchDone')} ${result.translated}`);
            await Promise.all([loadReport(), loadQueue()]);
          } catch (error) {
            message.warning(
              isProviderUnavailable(error)
                ? t('translations.providerOffHint')
                : t('translations.machineError'),
            );
          }
        },
      });
    } catch (error) {
      message.warning(
        isProviderUnavailable(error)
          ? t('translations.providerOffHint')
          : t('translations.machineError'),
      );
    } finally {
      setBatching(false);
    }
  };

  const coverageColumns = [
    {
      title: t('translations.colEntity'),
      key: 'entity',
      width: 200,
      render: (_: unknown, row: MatrixRow) => (
        <span style={{ fontSize: 13, color: 'var(--text-secondary)' }}>
          {t(ENTITY_LABEL_KEY[row.entity])}
        </span>
      ),
    },
    ...TARGET_LANGS.map((lang) => ({
      title: LANG_LABEL[lang],
      key: lang,
      render: (_: unknown, row: MatrixRow) => (
        <CoverageCell row={row.cells[lang]} reviewedLabel={t('translations.reviewedShort')} />
      ),
    })),
  ];

  const queueColumns = [
    {
      title: t('translations.colEntity'),
      key: 'entity',
      width: 150,
      render: (_: unknown, item: QueueItem) => (
        <Space size={6}>
          <Text style={{ fontSize: 12, color: 'var(--text-tertiary)' }}>
            {t(ENTITY_LABEL_KEY[item.entity])}
          </Text>
          <Tag style={{ margin: 0 }}>{LANG_LABEL[item.lang]}</Tag>
        </Space>
      ),
    },
    {
      title: t('translations.colSource'),
      key: 'source',
      render: (_: unknown, item: QueueItem) => (
        <span style={{ fontSize: 13, color: 'var(--text-secondary)' }}>{item.source}</span>
      ),
    },
    {
      title: t('translations.colTranslation'),
      key: 'translated',
      width: 320,
      render: (_: unknown, item: QueueItem) => {
        const key = rowKeyOf(item);
        return (
          <Input
            size="small"
            value={drafts[key] ?? item.translated ?? ''}
            onChange={(e) => setDrafts((prev) => ({ ...prev, [key]: e.target.value }))}
            onPressEnter={() => handleSaveRow(item)}
          />
        );
      },
    },
    {
      title: t('translations.colStatus'),
      key: 'status',
      width: 150,
      render: (_: unknown, item: QueueItem) => (
        <Space size={4} wrap>
          {item.stale && <Tag color="warning" style={{ margin: 0 }}>{t('translations.stale')}</Tag>}
          {item.origin === 'MACHINE' && !item.reviewedAt && (
            <Tag color="processing" style={{ margin: 0 }}>{t('translations.unreviewed')}</Tag>
          )}
          {!item.stale && item.reviewedAt && (
            <Tag color="success" style={{ margin: 0 }}>{t('translations.reviewedShort')}</Tag>
          )}
        </Space>
      ),
    },
    {
      title: t('common.actions'),
      key: 'actions',
      width: 150,
      align: 'right' as const,
      render: (_: unknown, item: QueueItem) => {
        const key = rowKeyOf(item);
        const dirty = drafts[key] !== undefined && drafts[key] !== (item.translated ?? '');
        return (
          <Space size={4}>
            <Button
              size="small"
              type="primary"
              disabled={!dirty}
              loading={busyRow === key}
              onClick={() => handleSaveRow(item)}
            >
              {t('common.save')}
            </Button>
            <Tooltip title={t('translations.approve')}>
              <Button
                size="small"
                icon={<CheckOutlined />}
                disabled={!item.translated || (!item.stale && !!item.reviewedAt)}
                loading={busyRow === key}
                onClick={() => handleApproveRow(item)}
              />
            </Tooltip>
          </Space>
        );
      },
    },
  ];

  return (
    <>
      <div className="page-header">
        <h1>{t('translations.title')}</h1>
        <Button icon={<ReloadOutlined />} onClick={() => { loadReport(); loadQueue(); }}>
          {t('translations.refresh')}
        </Button>
      </div>

      {provider && !provider.configured && (
        <Alert
          type="info"
          showIcon
          style={{ marginBottom: 16 }}
          message={t('translations.providerOffTitle')}
          description={t('translations.providerOffHint')}
        />
      )}

      <Card title={t('translations.coverage')} style={{ marginBottom: 24 }}>
        <Table<MatrixRow>
          dataSource={matrix}
          columns={coverageColumns}
          rowKey="entity"
          loading={coverageLoading}
          pagination={false}
          size="middle"
        />
      </Card>

      <Card
        title={t('translations.queue')}
        extra={
          <Space size={8} wrap>
            <Select<TranslatableEntity>
              allowClear
              placeholder={t('translations.filterEntity')}
              value={entityFilter}
              onChange={setEntityFilter}
              style={{ width: 180 }}
              options={TRANSLATABLE_ENTITIES.map((entity) => ({
                value: entity,
                label: t(ENTITY_LABEL_KEY[entity]),
              }))}
            />
            <Select<TargetLang>
              allowClear
              placeholder={t('translations.filterLang')}
              value={langFilter}
              onChange={setLangFilter}
              style={{ width: 120 }}
              options={TARGET_LANGS.map((lang) => ({ value: lang, label: LANG_LABEL[lang] }))}
            />
            <Tooltip
              title={
                !entityFilter || !langFilter
                  ? t('translations.batchPickFilters')
                  : t('translations.batchTitle')
              }
            >
              <Button
                icon={<ThunderboltOutlined />}
                loading={batching}
                disabled={!entityFilter || !langFilter || provider?.configured === false}
                onClick={handleBatch}
              >
                {t('translations.batch')}
              </Button>
            </Tooltip>
            <TranslationsTransfer
              entity={entityFilter}
              lang={langFilter}
              onImported={() => { loadReport(); loadQueue(); }}
            />
          </Space>
        }
      >
        <Table<QueueItem>
          dataSource={items}
          columns={queueColumns}
          rowKey={rowKeyOf}
          loading={queueLoading}
          pagination={false}
          size="small"
          locale={{ emptyText: t('translations.queueEmpty') }}
        />
      </Card>
    </>
  );
}
