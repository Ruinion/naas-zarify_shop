'use client';

import { useEffect, useRef, useState, type MutableRefObject } from 'react';
import dynamic from 'next/dynamic';
import { App, Modal, Spin } from 'antd';
import { PRODUCT_PHOTO_MAX_MB, productMediaMaxBytes } from '@zarify/shared-types';
import { fill, useAdminI18n, type Locale } from '@/lib/i18n';
import { getPhotoEditorTranslations } from '@/lib/filerobot-i18n';

const FilerobotImageEditor = dynamic(() => import('react-filerobot-image-editor'), {
  ssr: false,
  loading: () => (
    <div style={{ display: 'flex', justifyContent: 'center', alignItems: 'center', minHeight: 360, height: '100%' }}>
      <Spin size="large" />
    </div>
  ),
});

/** Filerobot custom events — see react-filerobot-image-editor EVENTS.* */
const FIE_ANNOTATION_ADD = 'fie-annotation-add';
const FIE_TEXT_EDIT_STARTING = 'fie-text-content-edit-starting';
const FIE_TEXT_EDITOR_ID = 'FIE_text-content-editor';
const TEXT_TOOL_NAME = 'Text';

type FilerobotUpdateState = (
  patch: Record<string, unknown> | ((state: Record<string, unknown>) => Record<string, unknown> | null | undefined),
) => void;

type TextAnnotation = {
  id?: string;
  name?: string;
  text?: unknown;
  fontSize?: number;
  width?: number;
  height?: number;
  autoWidth?: boolean;
  autoHeight?: boolean;
};

/**
 * Filerobot mounts a contentEditable via react-konva-utils Html but never calls
 * .focus(). Inside Ant Design Modal the wrap keeps keyboard focus, so typing is
 * swallowed until we focus the editor ourselves.
 */
function focusFilerobotTextEditor(attempts = 0) {
  const el = document.getElementById(FIE_TEXT_EDITOR_ID);
  if (el) {
    el.focus({ preventScroll: true });
    // Place caret at end so the user can type immediately.
    const selection = window.getSelection();
    if (selection) {
      const range = document.createRange();
      range.selectNodeContents(el);
      range.collapse(false);
      selection.removeAllRanges();
      selection.addRange(range);
    }
    return;
  }
  if (attempts < 40) {
    requestAnimationFrame(() => focusFilerobotTextEditor(attempts + 1));
  }
}

function clearPhotoEditorModalTabIndex() {
  document.querySelectorAll<HTMLElement>('.photo-editor-modal-wrap').forEach((el) => {
    el.removeAttribute('tabindex');
  });
}

/**
 * Estimate a box that fits the placeholder at the chosen fontSize.
 * Filerobot's drag-create path uses MIN_PIXELS=10, so a click/tiny drag stores
 * width/height far smaller than fontSize; FormattedTextFIE then clips every glyph
 * (textLines stays empty → invisible text + only the rotation handle).
 */
function measureTextBox(text: string, fontSize: number): { width: number; height: number } {
  const safeSize = Math.max(12, fontSize || 48);
  if (typeof document !== 'undefined') {
    const canvas = document.createElement('canvas');
    const ctx = canvas.getContext('2d');
    if (ctx) {
      ctx.font = `bold ${safeSize}px Arial`;
      const metrics = ctx.measureText(text || 'Text');
      return {
        width: Math.ceil(Math.max(metrics.width, safeSize) + safeSize * 0.35),
        height: Math.ceil(safeSize * 1.45),
      };
    }
  }
  const approx = Math.ceil((text || 'Text').length * safeSize * 0.62);
  return { width: Math.max(approx, safeSize) + 16, height: Math.ceil(safeSize * 1.45) };
}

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

function isBlobOrDataUrl(url: string): boolean {
  return url.startsWith('blob:') || url.startsWith('data:');
}

/**
 * Remote gallery URLs must become same-origin blob URLs before Filerobot/Konva
 * applies filters (getImageData). Loading cross-origin images without CORS
 * (`noCrossOrigin`) shows the photo but leaves the canvas tainted, so filters
 * and finetune silently do nothing — matching the product-media bug report.
 */
async function resolveEditorSource(source: string): Promise<{ url: string; revoke: boolean }> {
  if (isBlobOrDataUrl(source)) {
    return { url: source, revoke: false };
  }
  const res = await fetch(source, { mode: 'cors', credentials: 'omit', cache: 'no-store' });
  if (!res.ok) {
    throw new Error(`photo source fetch failed: ${res.status}`);
  }
  const blob = await res.blob();
  return { url: URL.createObjectURL(blob), revoke: true };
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
  const [editorSource, setEditorSource] = useState<string | null>(null);
  const [sourceReady, setSourceReady] = useState(false);
  /** Wait for Ant Design modal open animation so Filerobot measures a non-zero canvas. */
  const [modalLaidOut, setModalLaidOut] = useState(false);
  const updateStateFnRef = useRef<FilerobotUpdateState | null>(null);
  // Self-hosted packs (CDN blocked by COEP). fa stays LTR chrome with Persian strings.
  const editorTranslations = getPhotoEditorTranslations(locale);
  // language is unused when useBackendTranslations=false; keep a known code for safety.
  const editorLanguage: Locale = locale === 'fa' ? 'en' : locale;

  useEffect(() => {
    if (!open || !source) {
      setEditorSource(null);
      setSourceReady(false);
      return;
    }

    let cancelled = false;
    let revokeUrl: string | null = null;
    setSourceReady(false);
    setEditorSource(null);

    void (async () => {
      try {
        const resolved = await resolveEditorSource(source);
        if (cancelled) {
          if (resolved.revoke) URL.revokeObjectURL(resolved.url);
          return;
        }
        if (resolved.revoke) revokeUrl = resolved.url;
        setEditorSource(resolved.url);
        setSourceReady(true);
      } catch {
        if (cancelled) return;
        // Last resort: load with CORS enabled (never noCrossOrigin on remote URLs —
        // that taints the canvas and breaks Filters / Finetune).
        setEditorSource(source);
        setSourceReady(true);
      }
    })();

    return () => {
      cancelled = true;
      if (revokeUrl) URL.revokeObjectURL(revokeUrl);
    };
  }, [open, source]);

  const editorVisible = Boolean(open && modalLaidOut && sourceReady && editorSource);

  // rc-dialog re-applies tabindex=-1; keep it cleared while the photo editor is open
  // so contentEditable / Scaleflex inputs can receive keyboard events.
  useEffect(() => {
    if (!open) return;
    clearPhotoEditorModalTabIndex();
    const wrap = document.querySelector('.photo-editor-modal-wrap');
    if (!wrap) return;
    const observer = new MutationObserver(() => clearPhotoEditorModalTabIndex());
    observer.observe(wrap, { attributes: true, attributeFilter: ['tabindex'] });
    return () => observer.disconnect();
  }, [open, modalLaidOut]);

  // Double-click text → Filerobot enables edit mode but does not focus the Html overlay.
  useEffect(() => {
    if (!editorVisible) return;
    const onEditStarting = () => {
      clearPhotoEditorModalTabIndex();
      focusFilerobotTextEditor();
    };
    window.addEventListener(FIE_TEXT_EDIT_STARTING, onEditStarting);
    return () => window.removeEventListener(FIE_TEXT_EDIT_STARTING, onEditStarting);
  }, [editorVisible]);

  /**
   * Structural text fix:
   * 1) Expand the drag-created box so FormattedTextFIE can lay out glyphs
   * 2) Guarantee a readable placeholder
   * 3) Auto-enter edit mode + focus so typing works inside Ant Design Modal
   *
   * Do NOT rely on Filerobot autoWidth/autoHeight: TextNode passes width/height as
   * `undefined`, which leaves Konva's default 0 and clips all text (empty textLines,
   * rotation-handle-only selection — the Nov 19 screenshot).
   */
  useEffect(() => {
    if (!editorVisible) return;

    const onAnnotationAdd = (event: Event) => {
      const detail = (event as CustomEvent<{ annotation?: TextAnnotation }>).detail;
      const ann = detail?.annotation;
      if (!ann?.id || ann.name !== TEXT_TOOL_NAME) return;

      const update = updateStateFnRef.current;
      if (!update) return;

      const fontSize = Number(ann.fontSize) || 48;
      const rawText =
        typeof ann.text === 'string'
          ? ann.text
          : Array.isArray(ann.text)
            ? (ann.text as { textContent?: string }[])
                .map((part) => part?.textContent ?? '')
                .join('')
            : '';
      const text = rawText.trim() ? rawText : 'Text';
      const fitted = measureTextBox(text, fontSize);
      const width = Math.max(Number(ann.width) || 0, fitted.width);
      const height = Math.max(Number(ann.height) || 0, fitted.height);

      update((state) => {
        const annotations = (state.annotations ?? {}) as Record<string, TextAnnotation>;
        const current = annotations[ann.id!];
        if (!current) return null;
        return {
          annotations: {
            [ann.id!]: {
              ...current,
              text,
              width,
              height,
              autoWidth: false,
              autoHeight: false,
            },
          },
          // Same fields enableTextContentEdit sets — enter edit mode without a double-click.
          textIdOfEditableContent: ann.id,
          selectionsIds: [],
        };
      });

      clearPhotoEditorModalTabIndex();
      // Two rAFs: let React commit TextNodeContentTextarea, then focus it.
      requestAnimationFrame(() => {
        requestAnimationFrame(() => focusFilerobotTextEditor());
      });
    };

    window.addEventListener(FIE_ANNOTATION_ADD, onAnnotationAdd);
    return () => window.removeEventListener(FIE_ANNOTATION_ADD, onAnnotationAdd);
  }, [editorVisible]);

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
      focusTriggerAfterClose={false}
      wrapClassName="photo-editor-modal-wrap"
      afterOpenChange={(visible) => {
        setModalLaidOut(visible);
        if (visible) requestAnimationFrame(() => clearPhotoEditorModalTabIndex());
      }}
      styles={{
        body: {
          padding: 0,
          height: 'min(82vh, 780px)',
          // visible: avoid clipping the Konva Html contentEditable text overlay.
          overflow: 'visible',
        },
      }}
    >
      {source ? (
        <div style={{ height: '100%', width: '100%', minHeight: 360, position: 'relative' }}>
          {(exporting || !editorVisible) && (
            <div
              style={{
                position: 'absolute',
                inset: 0,
                zIndex: 2,
                display: 'flex',
                justifyContent: 'center',
                alignItems: 'center',
                background: 'rgba(255,255,255,0.55)',
              }}
            >
              <Spin size="large" />
            </div>
          )}
          {editorVisible ? (
            <FilerobotImageEditor
              source={editorSource!}
              language={editorLanguage}
              translations={editorTranslations}
              // Blob/data URLs are same-origin; remote URLs must use CORS so Konva
              // filters can read pixels (see VideoEditorModal for the same rule).
              noCrossOrigin={isBlobOrDataUrl(editorSource!)}
              // Product admin routes set COEP require-corp; Scaleflex i18n CDN has no CORP.
              useBackendTranslations={false}
              // Re-measure after Ant Design modal layout settles (Annotate draw tools need this).
              observePluginContainerSize
              closeAfterSave
              savingPixelRatio={1}
              previewPixelRatio={1}
              defaultSavedImageName={defaultFileName}
              defaultSavedImageType="jpeg"
              defaultSavedImageQuality={0.92}
              avoidChangesNotSavedAlertOnLeave
              updateStateFnRef={updateStateFnRef as MutableRefObject<FilerobotUpdateState | undefined>}
              annotationsCommon={{
                fill: '#ffffff',
                stroke: '#111111',
                strokeWidth: 0,
              }}
              Text={{
                text: editorTranslations.textTool || 'Text',
                fontFamily: 'Arial',
                fonts: [
                  { label: 'Arial', value: 'Arial' },
                  'Tahoma',
                  'Sans-serif',
                ],
                // Image-space px; keep large enough to read on 1200px product photos.
                fontSize: 48,
                fill: '#ffffff',
                stroke: '#111111',
                strokeWidth: 1,
                // Intentionally NO autoWidth/autoHeight — see annotation-add handler above.
              }}
              Crop={{
                ratio: 'original',
                presetsItems: [{ titleKey: '1:1', ratio: 1 }],
              }}
              onSave={(data) => void handleSave(data)}
              onClose={(reason) => {
                if (reason !== 'after-saving') onCancel();
              }}
            />
          ) : null}
        </div>
      ) : null}
    </Modal>
  );
}
