'use client';

import { useEffect, useMemo, useState } from 'react';
import { Alert, App, Button, Drawer, Empty, Input, Space, Spin, Tabs, Tag, Tooltip, Typography } from 'antd';
import { CheckOutlined, TranslationOutlined } from '@ant-design/icons';
import { labelledApiError } from '@/lib/api';
import { useAdminI18n } from '@/lib/i18n';
import {
  TARGET_LANGS,
  approveTranslation,
  isProviderUnavailable,
  joinKeywords,
  machineTranslate,
  saveTranslations,
  splitKeywords,
  type LanguageView,
  type TargetLang,
  type TranslatableEntity,
  type TranslationFields,
  type TranslationOrigin,
  type TranslationsPatch,
  type TranslationsView,
} from './translations-api';

const { TextArea } = Input;
const { Text } = Typography;

type FieldKey = 'name' | 'description' | 'keywords';

const LANG_LABEL: Record<TargetLang, string> = { en: 'EN', tr: 'TR', fa: 'FA', es: 'ES' };

const FIELD_LABEL_KEY: Record<FieldKey, string> = {
  name: 'translations.fieldName',
  description: 'translations.fieldDescription',
  keywords: 'translations.fieldKeywords',
};

const ORIGIN_LABEL_KEY: Record<TranslationOrigin, string> = {
  MACHINE: 'translations.originMachine',
  HUMAN: 'translations.originHuman',
  IMPORT: 'translations.originImport',
};

/** Edits are keyed by language and field; presence in the map means "touched". */
const editKey = (lang: TargetLang, field: FieldKey) => `${lang}.${field}`;

function sourceText(view: TranslationsView, field: FieldKey): string {
  if (field === 'keywords') return joinKeywords(view.source.keywords);
  if (field === 'description') return view.source.description ?? '';
  return view.source.name;
}

function savedText(language: LanguageView, field: FieldKey): string {
  if (field === 'keywords') return joinKeywords(language.keywords);
  if (field === 'description') return language.description ?? '';
  return language.name ?? '';
}

/** Green when a person signed it off, amber while it is machine output or stale. */
function statusColor(language: LanguageView): string | undefined {
  if (!language.name) return undefined;
  if (language.stale || language.origin === 'MACHINE') return '#FBBF24';
  return '#4ADE80';
}

// ─── One translatable field: Russian source above, target input below ───

function FieldBlock({
  label, source, value, multiline, translating, onChange, onTranslate, translateLabel,
}: {
  label: string;
  source: string;
  value: string;
  multiline: boolean;
  translating: boolean;
  onChange: (next: string) => void;
  onTranslate: () => void;
  translateLabel: string;
}) {
  return (
    <div style={{ marginBottom: 20 }}>
      <Text style={{ fontSize: 12, color: 'var(--text-tertiary)', display: 'block', marginBottom: 4 }}>
        {label}
      </Text>
      <div style={{
        padding: '6px 10px', marginBottom: 6, borderRadius: 6,
        background: 'var(--bg-elevated)', border: '1px solid var(--border-light)',
        fontSize: 13, color: 'var(--text-secondary)', whiteSpace: 'pre-wrap',
        minHeight: 30,
      }}>
        {source || '—'}
      </div>
      <div style={{ display: 'flex', gap: 6, alignItems: 'flex-start' }}>
        {multiline ? (
          <TextArea
            rows={4}
            style={{ flex: 1 }}
            value={value}
            onChange={(e) => onChange(e.target.value)}
          />
        ) : (
          <Input style={{ flex: 1 }} value={value} onChange={(e) => onChange(e.target.value)} />
        )}
        <Tooltip title={translateLabel}>
          <Button
            size="small"
            icon={<TranslationOutlined />}
            loading={translating}
            onClick={onTranslate}
            style={{ flexShrink: 0 }}
          />
        </Tooltip>
      </div>
    </div>
  );
}

// ─── Drawer ───

interface TranslationsDrawerProps {
  open: boolean;
  entity: TranslatableEntity;
  id: string;
  /** Loaded by the button that opens this drawer; null while it is in flight. */
  view: TranslationsView | null;
  onClose: () => void;
  /** Every write returns the full view, so the opener stays in sync without refetching. */
  onChange: (view: TranslationsView) => void;
}

export function TranslationsDrawer({
  open, entity, id, view, onClose, onChange,
}: TranslationsDrawerProps) {
  const { message } = App.useApp();
  const { t } = useAdminI18n();

  const [edits, setEdits] = useState<Record<string, string>>({});
  const [activeLang, setActiveLang] = useState<TargetLang>('en');
  const [saving, setSaving] = useState(false);
  const [approving, setApproving] = useState<TargetLang | null>(null);
  const [translating, setTranslating] = useState<string | null>(null);

  // Reopening must not carry over a previous entity's half-typed text.
  useEffect(() => { if (open) setEdits({}); }, [open, entity, id]);

  // Which fields exist is whatever the API put in `source` for this entity —
  // categories carry a name only, products also a description and keywords.
  const fields = useMemo<FieldKey[]>(() => {
    if (!view) return [];
    return [
      'name' as const,
      ...(view.source.description !== undefined ? ['description' as const] : []),
      ...(view.source.keywords !== undefined ? ['keywords' as const] : []),
    ];
  }, [view]);

  const valueOf = (lang: TargetLang, field: FieldKey): string => {
    const key = editKey(lang, field);
    if (key in edits) return edits[key];
    return view ? savedText(view.translations[lang], field) : '';
  };

  /**
   * Only touched fields go into the payload. The API treats an absent field as
   * "leave alone" and a blank one as "clear this translation", so sending the
   * whole form back would wipe every translation the manager did not retype.
   */
  const buildPatch = (): TranslationsPatch => {
    const patch: TranslationsPatch = {};

    for (const lang of TARGET_LANGS) {
      const changed: TranslationFields = {};
      for (const field of fields) {
        const key = editKey(lang, field);
        if (!(key in edits)) continue;
        if (field === 'keywords') changed.keywords = splitKeywords(edits[key]);
        else changed[field] = edits[key];
      }
      if (Object.keys(changed).length > 0) patch[lang] = changed;
    }
    return patch;
  };

  const dirty = Object.keys(edits).length > 0;

  const handleSave = async () => {
    if (!view || !dirty) return;
    setSaving(true);
    try {
      onChange(await saveTranslations(entity, id, buildPatch()));
      setEdits({});
      message.success(t('translations.saved'));
    } catch (err) {
      message.error(labelledApiError(err, t('translations.saveError')));
    } finally {
      setSaving(false);
    }
  };

  const handleApprove = async (lang: TargetLang) => {
    setApproving(lang);
    try {
      onChange(await approveTranslation(entity, id, lang));
      message.success(t('translations.approved'));
    } catch (err) {
      message.error(labelledApiError(err, t('translations.saveError')));
    } finally {
      setApproving(null);
    }
  };

  const handleTranslate = async (lang: TargetLang, field: FieldKey) => {
    if (!view) return;
    const text = sourceText(view, field);
    if (!text) {
      message.warning(t('translations.sourceEmpty'));
      return;
    }

    const key = editKey(lang, field);
    setTranslating(key);
    try {
      const result = await machineTranslate(text, lang);
      setEdits((prev) => ({ ...prev, [key]: result.text }));
    } catch (error) {
      message.warning(
        isProviderUnavailable(error)
          ? t('translations.providerOffHint')
          : t('translations.machineError'),
      );
    } finally {
      setTranslating(null);
    }
  };

  const renderPane = (lang: TargetLang) => {
    if (!view) return null;
    const language = view.translations[lang];

    return (
      <>
        {language.stale && (
          <Alert
            type="warning"
            showIcon
            style={{ marginBottom: 16 }}
            message={t('translations.staleTitle')}
            description={t('translations.staleHint')}
            action={
              <Button
                size="small"
                loading={approving === lang}
                onClick={() => handleApprove(lang)}
              >
                {t('translations.approve')}
              </Button>
            }
          />
        )}

        <Space size={8} style={{ marginBottom: 16 }} wrap>
          {language.origin && (
            <Tag color={language.origin === 'HUMAN' ? 'success' : 'warning'}>
              {t(ORIGIN_LABEL_KEY[language.origin])}
            </Tag>
          )}
          {language.reviewedAt ? (
            <Text style={{ fontSize: 12, color: 'var(--text-tertiary)' }}>
              {t('translations.reviewedOn')} {new Date(language.reviewedAt).toLocaleDateString()}
            </Text>
          ) : (
            <Button
              size="small"
              icon={<CheckOutlined />}
              disabled={!language.name}
              loading={approving === lang}
              onClick={() => handleApprove(lang)}
            >
              {t('translations.approve')}
            </Button>
          )}
        </Space>

        {fields.map((field) => (
          <FieldBlock
            key={field}
            label={t(FIELD_LABEL_KEY[field])}
            source={sourceText(view, field)}
            value={valueOf(lang, field)}
            multiline={field === 'description'}
            translating={translating === editKey(lang, field)}
            translateLabel={t('translations.translateFromRu')}
            onChange={(next) => setEdits((prev) => ({ ...prev, [editKey(lang, field)]: next }))}
            onTranslate={() => handleTranslate(lang, field)}
          />
        ))}

        <Text style={{ fontSize: 12, color: 'var(--text-tertiary)' }}>
          {t('translations.clearHint')}
        </Text>
      </>
    );
  };

  return (
    <Drawer
      open={open}
      onClose={onClose}
      width={640}
      title={view ? `${t('translations.drawerTitle')} — ${view.source.name}` : t('translations.drawerTitle')}
      extra={
        <Space>
          <Button onClick={onClose}>{t('common.cancel')}</Button>
          <Button type="primary" disabled={!dirty} loading={saving} onClick={handleSave}>
            {t('common.save')}
          </Button>
        </Space>
      }
    >
      {!view ? (
        <div style={{ textAlign: 'center', padding: 48 }}><Spin /></div>
      ) : fields.length === 0 ? (
        <Empty description={t('translations.nothingToTranslate')} />
      ) : (
        <Tabs
          activeKey={activeLang}
          onChange={(key) => setActiveLang(key as TargetLang)}
          items={TARGET_LANGS.map((lang) => ({
            key: lang,
            label: (
              <span style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}>
                {LANG_LABEL[lang]}
                <span style={{
                  width: 7, height: 7, borderRadius: '50%',
                  background: statusColor(view.translations[lang]) ?? 'var(--border-color)',
                }} />
              </span>
            ),
            children: renderPane(lang),
          }))}
        />
      )}
    </Drawer>
  );
}
