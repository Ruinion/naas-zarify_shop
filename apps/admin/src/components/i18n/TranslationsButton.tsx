'use client';

import { useCallback, useEffect, useState } from 'react';
import { Button, Tooltip } from 'antd';
import { TranslationOutlined } from '@ant-design/icons';
import { useAdminI18n } from '@/lib/i18n';
import { TranslationsDrawer } from './TranslationsDrawer';
import {
  TARGET_LANGS,
  fetchTranslations,
  type TranslatableEntity,
  type TranslationsView,
} from './translations-api';

interface TranslationsButtonProps {
  entity: TranslatableEntity;
  /** Absent until the row exists — translations are written against a saved id. */
  id?: string | null;
  size?: 'small' | 'middle' | 'large';
}

/**
 * Opens the translation drawer for one catalog row and shows how far it has got.
 *
 * It owns the loaded view rather than the drawer, so the counter stays right
 * after a save without a second round trip — every write returns the full view.
 */
export function TranslationsButton({ entity, id, size = 'middle' }: TranslationsButtonProps) {
  const { t } = useAdminI18n();
  const [view, setView] = useState<TranslationsView | null>(null);
  const [open, setOpen] = useState(false);
  const [loading, setLoading] = useState(false);

  const load = useCallback(async () => {
    if (!id) return;
    setLoading(true);
    try {
      setView(await fetchTranslations(entity, id));
    } catch {
      // A failed count must not block the form the button sits on; the drawer
      // shows its own spinner and the manager can retry by reopening it.
      setView(null);
    } finally {
      setLoading(false);
    }
  }, [entity, id]);

  useEffect(() => { load(); }, [load]);

  if (!id) {
    return (
      <Tooltip title={t('translations.saveFirst')}>
        <Button size={size} icon={<TranslationOutlined />} disabled>
          {t('translations.button')}
        </Button>
      </Tooltip>
    );
  }

  const done = view
    ? TARGET_LANGS.filter((lang) => !!view.translations[lang].name).length
    : 0;
  const needsReview = view
    ? TARGET_LANGS.some((lang) => view.translations[lang].stale)
    : false;

  return (
    <>
      <Button
        size={size}
        icon={<TranslationOutlined />}
        loading={loading}
        danger={needsReview}
        onClick={() => setOpen(true)}
      >
        {`${t('translations.button')} ${done}/${TARGET_LANGS.length}`}
      </Button>

      <TranslationsDrawer
        open={open}
        entity={entity}
        id={id}
        view={view}
        onClose={() => setOpen(false)}
        onChange={setView}
      />
    </>
  );
}
