'use client';

import { useEffect, useState } from 'react';
import dynamic from 'next/dynamic';
import { App, Modal, Spin } from 'antd';
import { PRODUCT_PHOTO_MAX_MB, productMediaMaxBytes } from '@zarify/shared-types';
import { fill, useAdminI18n } from '@/lib/i18n';

const FilerobotImageEditor = dynamic(() => import('react-filerobot-image-editor'), {
  ssr: false,
  loading: () => (
    <div style={{ display: 'flex', justifyContent: 'center', alignItems: 'center', minHeight: 360 }}>
      <Spin size="large" />
    </div>
  ),
});

function canvasToFile(
  canvas: HTMLCanvasElement,
  baseName: string,
  mime: string,
  quality?: number,
): Promise<File> {
  return new Promise((resolve, reject) => {
    canvas.toBlob(
      (blob) => {
        if (!blob) {
          reject(new Error('export failed'));
          return;
        }
        const ext = mime.includes('png') ? 'png' : mime.includes('webp') ? 'webp' : 'jpg';
        const name = baseName.replace(/\.[^.]+$/, '') || 'photo';
        resolve(new File([blob], `${name}.${ext}`, { type: mime }));
      },
      mime,
      quality,
    );
  });
}

export interface PhotoEditorModalProps {
  open: boolean;
  /** Object URL for a local file or remote gallery URL. */
  source: string | null;
  defaultFileName?: string;
  onSave: (file: File) => void | Promise<void>;
  onCancel: () => void;
}

/**
 * Full-featured crop / adjust flow for product photos (Filerobot). Videos bypass this modal.
 */
export default function PhotoEditorModal({
  open,
  source,
  defaultFileName = 'photo',
  onSave,
  onCancel,
}: PhotoEditorModalProps) {
  const { message } = App.useApp();
  const { t, locale } = useAdminI18n();
  const [exporting, setExporting] = useState(false);
  const [editorLanguage, setEditorLanguage] = useState<'en' | 'es' | 'ru' | 'tr' | 'fa'>('en');

  useEffect(() => {
    const map: Record<string, 'en' | 'es' | 'ru' | 'tr' | 'fa'> = {
      en: 'en',
      ru: 'ru',
      tr: 'tr',
      es: 'es',
      fa: 'en',
    };
    setEditorLanguage(map[locale] ?? 'en');
  }, [locale]);

  const handleSave = async (editedImageObject: {
    imageCanvas?: HTMLCanvasElement;
    mimeType?: string;
    name?: string;
    extension?: string;
    quality?: number;
  }) => {
    const canvas = editedImageObject.imageCanvas;
    if (!canvas) {
      message.error(t('products.photoEditError'));
      return;
    }
    const mime = editedImageObject.mimeType ?? 'image/jpeg';
    const name = editedImageObject.name ?? defaultFileName;
    setExporting(true);
    try {
      const file = await canvasToFile(canvas, name, mime, editedImageObject.quality);
      if (file.size > productMediaMaxBytes('photo')) {
        message.error(fill(t('products.fileTooLarge'), { name: file.name, mb: PRODUCT_PHOTO_MAX_MB }));
        return;
      }
      await onSave(file);
    } catch {
      message.error(t('products.photoEditError'));
    } finally {
      setExporting(false);
    }
  };

  return (
    <Modal
      title={t('products.editPhoto')}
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
      {source ? (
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
          <FilerobotImageEditor
            source={source}
            language={editorLanguage}
            noCrossOrigin
            closeAfterSave
            savingPixelRatio={1}
            previewPixelRatio={1}
            defaultSavedImageName={defaultFileName}
            defaultSavedImageType="jpeg"
            defaultSavedImageQuality={0.92}
            avoidChangesNotSavedAlertOnLeave
            Crop={{
              ratio: 'original',
              presetsItems: [{ titleKey: '1:1', ratio: 1 }],
            }}
            onSave={(data) => void handleSave(data)}
            onClose={(reason) => {
              if (reason !== 'after-saving') onCancel();
            }}
          />
        </div>
      ) : null}
    </Modal>
  );
}