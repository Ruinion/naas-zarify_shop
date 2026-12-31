'use client';

import dynamic from 'next/dynamic';
import { useRef, useState } from 'react';
import { App, Button, Card, Image, Modal, Popconfirm, Tag, Typography, Upload } from 'antd';
import type { UploadProps } from 'antd';
import { DeleteOutlined, EditOutlined, HolderOutlined, PlayCircleFilled, UploadOutlined } from '@ant-design/icons';
import {
  PRODUCT_MEDIA_MAX,
  PRODUCT_PHOTO_MAX_MB,
  PRODUCT_PHOTO_TYPES,
  PRODUCT_VIDEO_MAX_MB,
  PRODUCT_VIDEO_TYPES,
  productMediaKind,
  productMediaMaxBytes,
  type ProductMediaItem,
  type ProductMediaKind,
} from '@zarify/shared-types';
import { api, apiDelete, apiPut, apiPutUpload, labelledApiError } from '@/lib/api';
import { fill, useAdminI18n } from '@/lib/i18n';
const PhotoEditorModal = dynamic(() => import('./PhotoEditorModal'), { ssr: false });
const VideoEditorModal = dynamic(() => import('./VideoEditorModal'), { ssr: false });

const TILE = 100;
const ACCEPT = [...PRODUCT_PHOTO_TYPES, ...PRODUCT_VIDEO_TYPES].join(',');

interface MediaBlockProps {
  productId: string;
  media: ProductMediaItem[];
  onChange: (update: (prev: ProductMediaItem[]) => ProductMediaItem[]) => void;
}

type EditorMode = 'upload' | 'replace';

interface EditorState {
  open: boolean;
  source: string | null;
  mode: EditorMode;
  mediaId: string | null;
  defaultFileName: string;
  kind: ProductMediaKind;
}

const editorClosed: EditorState = {
  open: false,
  source: null,
  mode: 'upload',
  mediaId: null,
  defaultFileName: 'photo',
  kind: 'photo',
};

/**
 * The product's gallery: up to PRODUCT_MEDIA_MAX photos and videos in any mix
 * (shared-types/product-media.ts). Drag tiles to reorder; the first photo is
 * the catalog thumbnail. Files are checked here before they leave the browser.
 */
export default function MediaBlock({ productId, media, onChange }: MediaBlockProps) {
  const { message } = App.useApp();
  const { t } = useAdminI18n();
  const [uploading, setUploading] = useState(0);
  const [replacingId, setReplacingId] = useState<string | null>(null);
  const [playing, setPlaying] = useState<string | null>(null);
  const [reordering, setReordering] = useState(false);
  const [editor, setEditor] = useState<EditorState>(editorClosed);
  const dragFromIndex = useRef<number | null>(null);
  const [dragOverIndex, setDragOverIndex] = useState<number | null>(null);
  // Accepted files not yet in `media`. A ref, because antd calls beforeUpload
  // for every file of a multi-select before any state update lands.
  const pending = useRef(0);
  // antd starts every selected file at once; they go one after another
  // instead, so the gallery keeps the selection's order and the API never
  // holds several 100 MB videos at a time.
  const queue = useRef<Promise<void>>(Promise.resolve());
  // Resolves when the user saves an edited file picked for upload (one file at a time).
  const uploadEditorWait = useRef<{
    resolve: (file: File) => void;
    reject: (err: Error) => void;
    objectUrl: string;
  } | null>(null);

  const beforeUpload: UploadProps['beforeUpload'] = (file) => {
    const kind = productMediaKind(file.type);
    if (!kind) {
      message.error(fill(t('products.fileTypeInvalid'), { name: file.name }));
      return Upload.LIST_IGNORE;
    }
    if (file.size > productMediaMaxBytes(kind)) {
      const mb = kind === 'photo' ? PRODUCT_PHOTO_MAX_MB : PRODUCT_VIDEO_MAX_MB;
      message.error(fill(t('products.fileTooLarge'), { name: file.name, mb }));
      return Upload.LIST_IGNORE;
    }
    if (media.length + pending.current >= PRODUCT_MEDIA_MAX) {
      // One notice for a whole over-full selection.
      message.warning({ key: 'media-limit', content: fill(t('products.mediaLimit'), { max: PRODUCT_MEDIA_MAX }) });
      return Upload.LIST_IGNORE;
    }
    pending.current += 1;
    return true;
  };

  const upload: UploadProps['customRequest'] = (options) => {
    setUploading((n) => n + 1);
    queue.current = queue.current.then(() => send(options));
  };

  const waitForMediaEdit = (file: File, kind: ProductMediaKind) =>
    new Promise<File>((resolve, reject) => {
      const objectUrl = URL.createObjectURL(file);
      uploadEditorWait.current = { resolve, reject, objectUrl };
      const base = file.name.replace(/\.[^.]+$/, '') || kind;
      setEditor({
        open: true,
        source: objectUrl,
        mode: 'upload',
        mediaId: null,
        defaultFileName: base,
        kind,
      });
    });

  const postMedia = async (file: File) => {
    const formData = new FormData();
    formData.append('files', file);
    const { data } = await api.post<ProductMediaItem[]>(`/products/${productId}/media`, formData, {
      headers: { 'Content-Type': 'multipart/form-data' },
    });
    onChange((prev) => [...prev, ...data]);
    message.success(t(data[0]?.type === 'video' ? 'products.videoUploaded' : 'products.photoUploaded'));
    return data;
  };

  const send = async (options: Parameters<NonNullable<UploadProps['customRequest']>>[0]) => {
    const file = options.file as File;
    const kind = productMediaKind(file.type);
    try {
      let toUpload = file;
      if (kind === 'photo' || kind === 'video') {
        try {
          toUpload = await waitForMediaEdit(file, kind);
        } catch {
          options.onError?.(new Error('cancelled'));
          return;
        }
      }
      const data = await postMedia(toUpload);
      options.onSuccess?.(data);
    } catch (err) {
      message.error(labelledApiError(err, t('products.uploadError')));
      options.onError?.(err as Error);
    } finally {
      pending.current -= 1;
      setUploading((n) => n - 1);
    }
  };

  const remove = async (mediaId: string) => {
    try {
      await apiDelete(`/products/${productId}/media/${mediaId}`);
      onChange((prev) => prev.filter((m) => m.id !== mediaId));
      message.success(t('products.fileDeleted'));
    } catch (err) {
      message.error(labelledApiError(err, t('products.deleteError')));
    }
  };

  const startReplace = (item: ProductMediaItem) => {
    const base =
      item.url.split('/').pop()?.split('?')[0]?.replace(/\.[^.]+$/, '') ??
      (item.type === 'video' ? 'video' : 'photo');
    setEditor({
      open: true,
      source: item.url,
      mode: 'replace',
      mediaId: item.id,
      defaultFileName: base,
      kind: item.type === 'video' ? 'video' : 'photo',
    });
  };

  const closeEditor = () => {
    if (editor.mode === 'upload' && uploadEditorWait.current) {
      URL.revokeObjectURL(uploadEditorWait.current.objectUrl);
      uploadEditorWait.current.reject(new Error('cancelled'));
      uploadEditorWait.current = null;
    }
    setEditor(editorClosed);
  };

  const handleEditorSave = async (file: File) => {
    if (editor.mode === 'upload' && uploadEditorWait.current) {
      const wait = uploadEditorWait.current;
      uploadEditorWait.current = null;
      URL.revokeObjectURL(wait.objectUrl);
      setEditor(editorClosed);
      wait.resolve(file);
      return;
    }

    if (editor.mode === 'replace' && editor.mediaId) {
      const mediaId = editor.mediaId;
      const kind = editor.kind;
      setEditor(editorClosed);
      setReplacingId(mediaId);
      try {
        const formData = new FormData();
        formData.append('file', file);
        const updated = await apiPutUpload<ProductMediaItem>(
          `/products/${productId}/media/${mediaId}`,
          formData,
        );
        onChange((prev) => prev.map((m) => (m.id === mediaId ? updated : m)));
        message.success(t(kind === 'video' ? 'products.videoEdited' : 'products.photoEdited'));
      } catch (err) {
        message.error(
          labelledApiError(err, t(kind === 'video' ? 'products.videoEditError' : 'products.photoEditError')),
        );
      } finally {
        setReplacingId(null);
      }
    }
  };

  const sorted = [...media].sort((a, b) => a.sortOrder - b.sortOrder);

  const handleDrop = async (toIndex: number) => {
    const from = dragFromIndex.current;
    dragFromIndex.current = null;
    setDragOverIndex(null);
    if (from === null || from === toIndex || reordering) return;

    const reordered = [...sorted];
    const [moved] = reordered.splice(from, 1);
    reordered.splice(toIndex, 0, moved);
    const withOrder = reordered.map((m, i) => ({ ...m, sortOrder: i }));
    onChange(() => withOrder);

    setReordering(true);
    try {
      const data = await apiPut<ProductMediaItem[]>(`/products/${productId}/media/order`, {
        orderedIds: withOrder.map((m) => m.id),
      });
      onChange(() => data);
      message.success(t('products.mediaReordered'));
    } catch (err) {
      message.error(labelledApiError(err, t('products.reorderError')));
      // Reload from last known good order would need a parent refetch; keep
      // optimistic order and let the manager refresh if the put failed.
    } finally {
      setReordering(false);
    }
  };

  const isFull = media.length >= PRODUCT_MEDIA_MAX;

  return (
    <Card
      title={t('products.media')}
      extra={
        <Typography.Text type="secondary">
          {fill(t('products.mediaCount'), { n: media.length, max: PRODUCT_MEDIA_MAX })}
        </Typography.Text>
      }
      style={{ marginBottom: 24 }}
    >
      <Typography.Paragraph type="secondary" style={{ fontSize: 13 }}>
        {fill(t('products.mediaHint'), {
          max: PRODUCT_MEDIA_MAX,
          photoMb: PRODUCT_PHOTO_MAX_MB,
          videoMb: PRODUCT_VIDEO_MAX_MB,
        })}
      </Typography.Paragraph>

      <div style={{ display: 'flex', flexWrap: 'wrap', gap: 12, marginBottom: 16 }}>
        {sorted.map((m, index) => (
          <div
            key={m.id}
            draggable={!reordering && !editor.open}
            onDragStart={() => { dragFromIndex.current = index; }}
            onDragOver={(e) => {
              e.preventDefault();
              setDragOverIndex(index);
            }}
            onDrop={(e) => {
              e.preventDefault();
              void handleDrop(index);
            }}
            onDragEnd={() => { dragFromIndex.current = null; setDragOverIndex(null); }}
            style={{
              position: 'relative',
              width: TILE,
              height: TILE,
              outline: dragOverIndex === index ? '2px solid #1677ff' : undefined,
              outlineOffset: 2,
              borderRadius: 6,
              cursor: reordering ? 'wait' : 'grab',
              opacity: reordering ? 0.7 : 1,
            }}
          >
            <span
              style={{
                position: 'absolute',
                top: 4,
                insetInlineStart: 4,
                zIndex: 1,
                color: '#fff',
                background: 'rgba(0,0,0,0.45)',
                borderRadius: 4,
                padding: '0 2px',
                lineHeight: 1,
                pointerEvents: 'none',
              }}
            >
              <HolderOutlined style={{ fontSize: 12 }} />
            </span>
            {m.type === 'video' ? (
              <VideoTile url={m.url} label={t('products.playVideo')} onPlay={() => setPlaying(m.url)} />
            ) : (
              <Image
                src={m.url}
                alt=""
                width={TILE}
                height={TILE}
                style={{ objectFit: 'cover', borderRadius: 6 }}
              />
            )}
            {m.type === 'video' && (
              <Tag
                color="gold"
                style={{ position: 'absolute', bottom: 4, insetInlineStart: 4, margin: 0, pointerEvents: 'none' }}
              >
                {t('products.video')}
              </Tag>
            )}
            <Button
              size="small"
              icon={<EditOutlined />}
              title={m.type === 'video' ? t('products.editVideo') : t('products.editPhoto')}
              aria-label={m.type === 'video' ? t('products.editVideo') : t('products.editPhoto')}
              loading={replacingId === m.id}
              disabled={editor.open}
              onClick={() => startReplace(m)}
              style={{
                position: 'absolute',
                bottom: 4,
                insetInlineEnd: 4,
                minWidth: 22,
                width: 22,
                height: 22,
                padding: 0,
              }}
            />
            <Popconfirm title={t('products.deleteConfirm')} onConfirm={() => remove(m.id)}>
              <Button
                size="small"
                danger
                icon={<DeleteOutlined />}
                style={{
                  position: 'absolute', top: 4, insetInlineEnd: 4,
                  minWidth: 22, width: 22, height: 22, padding: 0,
                }}
              />
            </Popconfirm>
          </div>
        ))}
      </div>

      <Upload
        beforeUpload={beforeUpload}
        customRequest={upload}
        showUploadList={false}
        accept={ACCEPT}
        multiple
        disabled={isFull || editor.open}
      >
        <Button icon={<UploadOutlined />} disabled={isFull || editor.open} loading={uploading > 0}>
          {t('products.uploadMedia')}
        </Button>
      </Upload>

      {editor.kind === 'photo' ? (
        <PhotoEditorModal
          open={editor.open}
          source={editor.source}
          defaultFileName={editor.defaultFileName}
          onSave={handleEditorSave}
          onCancel={closeEditor}
        />
      ) : (
        <VideoEditorModal
          open={editor.open}
          source={editor.source}
          defaultFileName={editor.defaultFileName}
          onSave={handleEditorSave}
          onCancel={closeEditor}
        />
      )}

      <Modal
        open={playing !== null}
        onCancel={() => setPlaying(null)}
        footer={null}
        width={720}
        destroyOnHidden
        centered
      >
        {playing && (
          <video
            src={playing}
            controls
            autoPlay
            playsInline
            style={{ width: '100%', maxHeight: '75vh', marginTop: 24, borderRadius: 8, background: '#000' }}
          />
        )}
      </Modal>
    </Card>
  );
}

/** A video's first frame with a play button; opens the player. */
function VideoTile({ url, label, onPlay }: { url: string; label: string; onPlay: () => void }) {
  return (
    <button
      type="button"
      onClick={onPlay}
      aria-label={label}
      title={label}
      style={{
        width: TILE, height: TILE, padding: 0, border: 'none', borderRadius: 6,
        overflow: 'hidden', position: 'relative', cursor: 'pointer', background: '#000',
      }}
    >
      {/* `#t=0.1`: Safari draws no frame for preload="metadata" at time 0. */}
      <video
        src={`${url}#t=0.1`}
        muted
        playsInline
        preload="metadata"
        style={{ width: '100%', height: '100%', objectFit: 'cover', display: 'block' }}
      />
      <PlayCircleFilled
        style={{
          position: 'absolute', top: '50%', left: '50%', transform: 'translate(-50%, -50%)',
          fontSize: 32, color: 'rgba(255, 255, 255, 0.9)',
        }}
      />
    </button>
  );
}