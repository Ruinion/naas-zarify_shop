'use client';

import { useEffect, useState } from 'react';
import { App, Button, Space, Typography, Upload } from 'antd';
import type { UploadProps } from 'antd';
import { DeleteOutlined, UploadOutlined } from '@ant-design/icons';
import { BANNER_IMAGE_MAX_BYTES, BANNER_IMAGE_MAX_MB, BANNER_IMAGE_TYPES } from '@zarify/shared-types';
import { fill, useAdminI18n } from '@/lib/i18n';

// A picture this much wider or taller than the frame loses a visible strip.
const SHAPE_TOLERANCE = 0.05;

interface PicturePickerProps {
  label: string;
  hint: string;
  /** The frame the storefront draws; the preview crops the same way. */
  size: { width: number; height: number };
  previewWidth: number;
  /** The saved picture, if any. */
  currentUrl: string | null;
  /** A picked file, not yet uploaded. */
  file: File | null;
  onFile: (file: File | null) => void;
  /** Offered for an optional picture: drops the picked file, else the saved one. */
  onRemove?: () => void;
  testId: string;
}

/**
 * One banner picture: the preview cropped exactly as the storefront will crop
 * it, a size hint, and a warning when the picture is a different shape — the
 * manager sees what buyers will see before saving.
 */
export function PicturePicker({
  label, hint, size, previewWidth, currentUrl, file, onFile, onRemove, testId,
}: PicturePickerProps) {
  const { message } = App.useApp();
  const { t } = useAdminI18n();
  const [fileUrl, setFileUrl] = useState<string | null>(null);
  // Keyed by the picture it was measured from, so a stale size never applies.
  const [measured, setMeasured] = useState<{ src: string; width: number; height: number } | null>(null);

  useEffect(() => {
    if (!file) {
      setFileUrl(null);
      return;
    }
    const url = URL.createObjectURL(file);
    setFileUrl(url);
    return () => URL.revokeObjectURL(url);
  }, [file]);

  const shown = fileUrl ?? currentUrl;
  const natural = measured && measured.src === shown ? measured : null;

  const beforeUpload: UploadProps['beforeUpload'] = (picked) => {
    if (!BANNER_IMAGE_TYPES.includes(picked.type)) {
      message.error(fill(t('banners.imageTypeInvalid'), { name: picked.name }));
      return Upload.LIST_IGNORE;
    }
    if (picked.size > BANNER_IMAGE_MAX_BYTES) {
      message.error(fill(t('products.fileTooLarge'), { name: picked.name, mb: BANNER_IMAGE_MAX_MB }));
      return Upload.LIST_IGNORE;
    }
    onFile(picked);
    return false;
  };

  const ratio = size.width / size.height;
  const offShape = natural !== null && Math.abs(natural.width / natural.height / ratio - 1) > SHAPE_TOLERANCE;

  return (
    <div data-testid={testId}>
      <Typography.Text strong>{label}</Typography.Text>
      <Typography.Paragraph type="secondary" style={{ fontSize: 12, marginBottom: 8 }}>
        {hint}
      </Typography.Paragraph>
      {shown && (
        <div
          style={{
            width: '100%', maxWidth: previewWidth, aspectRatio: `${size.width} / ${size.height}`,
            borderRadius: 8, overflow: 'hidden', background: 'var(--bg-elevated)', marginBottom: 8,
          }}
        >
          {/* A plain <img>: the object URL of a picked file is not something antd's Image should cache. */}
          <img
            src={shown}
            alt=""
            onLoad={(e) => {
              const img = e.currentTarget;
              setMeasured({ src: shown, width: img.naturalWidth, height: img.naturalHeight });
            }}
            style={{ width: '100%', height: '100%', objectFit: 'cover', display: 'block' }}
          />
        </div>
      )}
      {offShape && natural && (
        <Typography.Paragraph type="warning" style={{ fontSize: 12, marginBottom: 8 }}>
          {fill(t('banners.cropWarning'), {
            w: natural.width, h: natural.height, bw: size.width, bh: size.height,
          })}
        </Typography.Paragraph>
      )}
      <Space wrap>
        <Upload
          beforeUpload={beforeUpload}
          showUploadList={false}
          accept={BANNER_IMAGE_TYPES.join(',')}
          maxCount={1}
        >
          <Button icon={<UploadOutlined />}>
            {shown ? t('banners.replaceImage') : t('banners.chooseImage')}
          </Button>
        </Upload>
        {onRemove && shown && (
          <Button icon={<DeleteOutlined />} danger onClick={onRemove}>
            {t('banners.removeImage')}
          </Button>
        )}
      </Space>
    </div>
  );
}
