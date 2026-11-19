'use client';

import { useEffect, useState } from 'react';
import dynamic from 'next/dynamic';
import { App, Modal, Spin } from 'antd';
import { PRODUCT_VIDEO_MAX_MB, productMediaMaxBytes } from '@zarify/shared-types';
import { fill, useAdminI18n, type Locale } from '@/lib/i18n';
import { getVideoEditorTranslations } from '@/lib/filerobot-i18n';

/** Local tab ids — avoid static import of package entry (eager pull of editor bundle). */
const VIDEO_EDITOR_TABS = {
  ADJUST: 'Adjust',
  TRIM: 'Trim',
  RESIZE: 'Resize',
} as const;

const FilerobotVideoEditorClient = dynamic(() => import('react-filerobot-video-editor'), {
  ssr: false,
  loading: () => (
    <div style={{ display: 'flex', justifyContent: 'center', alignItems: 'center', minHeight: 360 }}>
      <Spin size="large" />
    </div>
  ),
});

type SavedVideoData = {
  name?: string;
  extension?: string;
  mimeType?: string;
  videoBlob?: Blob;
  videoUrl?: string;
};

export interface VideoEditorModalProps {
  open: boolean;
  /** Object URL for a local file or remote gallery URL. */
  source: string | null;
  defaultFileName?: string;
  onSave: (file: File) => void | Promise<void>;
  onCancel: () => void;
}

/** True when a file name or MIME hints at HEVC / Apple camera containers we may not decode in wasm. */
function looksLikeHevcOrMov(fileName: string, mimeHint?: string): boolean {
  const lower = fileName.toLowerCase();
  if (lower.endsWith('.mov') || lower.endsWith('.hevc') || lower.endsWith('.h265')) return true;
  if (!mimeHint) return false;
  const m = mimeHint.toLowerCase();
  return m.includes('hevc') || m.includes('h265') || m === 'video/quicktime';
}

/**
 * Trim / adjust flow for product videos (Filerobot + FFmpeg.wasm). Export is always MP4.
 */
export default function VideoEditorModal({
  open,
  source,
  defaultFileName = 'video',
  onSave,
  onCancel,
}: VideoEditorModalProps) {
  const { message } = App.useApp();
  const { t, locale } = useAdminI18n();
  const [exporting, setExporting] = useState(false);
  const [sourceError, setSourceError] = useState<string | null>(null);
  // Self-hosted packs (CDN blocked by COEP). fa stays LTR chrome with Persian strings.
  const editorTranslations = getVideoEditorTranslations(locale);
  const editorLanguage: Locale = locale === 'fa' ? 'en' : locale;

  useEffect(() => {
    if (!open || !source) {
      setSourceError(null);
      return;
    }
    if (looksLikeHevcOrMov(defaultFileName)) {
      setSourceError(null);
    }
    const video = document.createElement('video');
    video.preload = 'metadata';
    video.muted = true;
    video.playsInline = true;
    const onError = () => {
      setSourceError(t('products.videoCodecUnsupported'));
    };
    video.addEventListener('error', onError);
    if (source.startsWith('blob:')) {
      video.src = source;
    } else {
      video.crossOrigin = 'anonymous';
      video.src = source;
    }
    return () => {
      video.removeEventListener('error', onError);
    };
  }, [open, source, defaultFileName, t]);

  const blobToFile = async (data: SavedVideoData): Promise<File> => {
    let blob = data.videoBlob;
    if (!blob && data.videoUrl) {
      const res = await fetch(data.videoUrl);
      blob = await res.blob();
    }
    if (!blob) {
      throw new Error('export failed');
    }
    const ext = (data.extension ?? 'mp4').replace(/^\./, '');
    const mime = data.mimeType ?? 'video/mp4';
    const base = data.name ?? defaultFileName;
    return new File([blob], `${base}.${ext}`, { type: mime });
  };

  const handleSave = async (savedData: SavedVideoData) => {
    setExporting(true);
    try {
      const file = await blobToFile(savedData);
      if (file.size > productMediaMaxBytes('video')) {
        message.error(fill(t('products.fileTooLarge'), { name: file.name, mb: PRODUCT_VIDEO_MAX_MB }));
        return;
      }
      await onSave(file);
    } catch (err) {
      const msg = err instanceof Error ? err.message : '';
      if (msg.includes('export failed') || looksLikeHevcOrMov(defaultFileName)) {
        message.error(t('products.videoCodecUnsupported'));
      } else {
        message.error(t('products.videoEditError'));
      }
    } finally {
      setExporting(false);
    }
  };

  return (
    <Modal
      title={t('products.editVideo')}
      open={open}
      onCancel={onCancel}
      footer={null}
      width="min(96vw, 1200px)"
      destroyOnHidden
      centered
      maskClosable={!exporting}
      closable={!exporting}
      styles={{ body: { padding: 0, height: 'min(82vh, 780px)', overflow: 'hidden' } }}
    >
      {sourceError ? (
        <div style={{ padding: 24, textAlign: 'center' }}>
          <p>{sourceError}</p>
        </div>
      ) : null}
      {source && !sourceError ? (
        <div style={{ height: '100%', width: '100%', position: 'relative' }}>
          {exporting && (
            <div
              style={{
                position: 'absolute',
                inset: 0,
                zIndex: 2,
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                background: 'rgba(255,255,255,0.55)',
              }}
            >
              <Spin size="large" />
            </div>
          )}
          <FilerobotVideoEditorClient
            source={source}
            language={editorLanguage}
            translations={editorTranslations}
            // Product admin routes set COEP require-corp; Scaleflex i18n CDN has no CORP.
            useBackendTranslations={false}
            noCrossOrigin={source.startsWith('blob:')}
            closeAfterSave
            savingPixelRatio={1}
            previewPixelRatio={1}
            defaultSavedImageName={defaultFileName}
            avoidChangesNotSavedAlertOnLeave
            tabsIds={[VIDEO_EDITOR_TABS.ADJUST, VIDEO_EDITOR_TABS.TRIM, VIDEO_EDITOR_TABS.RESIZE]}
            Crop={{ ratio: 'original' }}
            onSave={(data) => void handleSave(data as SavedVideoData)}
            onClose={(reason) => {
              if (reason !== 'after-saving') onCancel();
            }}
          />
        </div>
      ) : null}
    </Modal>
  );
}