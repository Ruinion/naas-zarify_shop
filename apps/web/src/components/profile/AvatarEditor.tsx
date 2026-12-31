'use client';

import { useRef, useState } from 'react';
import { cn } from '@zarify/ui';
import { authApi } from '@/lib/api';
import { useI18n } from '@/lib/i18n';
import { useAuthStore } from '@/store/auth';
import { toast } from '@/store/toast';
import { IonIcon } from '@/components/shell/IonIcon';

interface AvatarEditorProps {
  avatarUrl: string | null | undefined;
  /** Letter shown when there is no photo. */
  initial: string;
  size?: number;
  /** When false the disc is display-only (Profile tab). */
  editable?: boolean;
}

/**
 * Gold disc with the profile picture or a letter. On Edit Profile a click
 * opens the file picker; a remove control appears when a photo is set.
 */
export function AvatarEditor({
  avatarUrl,
  initial,
  size = 72,
  editable = false,
}: AvatarEditorProps) {
  const { t } = useI18n();
  const loadUser = useAuthStore((s) => s.loadUser);
  const inputRef = useRef<HTMLInputElement>(null);
  const [busy, setBusy] = useState(false);

  const pick = () => {
    if (!editable || busy) return;
    inputRef.current?.click();
  };

  const onFile = async (file: File | undefined) => {
    if (!file) return;
    setBusy(true);
    try {
      await authApi.setAvatar(file);
      await loadUser();
      toast.success(t('shell.profileAvatarUpdated'));
    } catch {
      toast.error(t('shell.profileAvatarError'));
    } finally {
      setBusy(false);
      if (inputRef.current) inputRef.current.value = '';
    }
  };

  const remove = async () => {
    if (!avatarUrl || busy) return;
    setBusy(true);
    try {
      await authApi.removeAvatar();
      await loadUser();
      toast.success(t('shell.profileAvatarRemoved'));
    } catch {
      toast.error(t('shell.profileAvatarError'));
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="flex flex-col items-center gap-2">
      <button
        type="button"
        onClick={pick}
        disabled={!editable || busy}
        aria-label={editable ? t('shell.profileChangePhoto') : undefined}
        className={cn(
          'relative shrink-0 rounded-full bg-primary',
          editable && 'cursor-pointer active:opacity-90',
          !editable && 'cursor-default',
        )}
        style={{ width: size, height: size }}
      >
        <span className="block h-full w-full overflow-hidden rounded-full">
          {avatarUrl ? (
            // eslint-disable-next-line @next/next/no-img-element -- S3 URL; next/image needs a remote pattern per env.
            <img src={avatarUrl} alt="" className="h-full w-full object-cover" />
          ) : (
            <span className="t-strong flex h-full w-full items-center justify-center text-ink" style={{ fontSize: size * 0.4 }}>
              {initial}
            </span>
          )}
        </span>
        {editable ? (
          <span className="absolute -bottom-0.5 -end-0.5 flex h-7 w-7 items-center justify-center rounded-full border-2 border-surface-deep bg-primary text-ink">
            <IonIcon name={busy ? 'hourglass-outline' : 'camera'} size={14} />
          </span>
        ) : null}
      </button>
      {editable ? (
        <input
          ref={inputRef}
          type="file"
          accept="image/jpeg,image/png,image/webp"
          className="sr-only"
          onChange={(e) => void onFile(e.target.files?.[0])}
        />
      ) : null}
      {editable && avatarUrl ? (
        <button
          type="button"
          onClick={() => void remove()}
          disabled={busy}
          className="t-body text-sm text-error disabled:opacity-60"
        >
          {t('shell.profileRemovePhoto')}
        </button>
      ) : null}
    </div>
  );
}
