/**
 * Where the media bucket's public objects are served from, without a
 * trailing slash: S3_PUBLIC_URL when set (a Selectel bucket's public domain;
 * Selectel does not serve anonymous reads on its S3 API hosts), otherwise the
 * path-style `${endpoint}/${bucket}` that the local MinIO serves.
 *
 * Shared by StorageService (upload links, deletes) and the catalog import
 * (category photos), so both write and recognise the same URLs.
 */
export function publicBaseUrl(endpoint: string, bucket: string, publicUrl?: string | null): string {
  const base = publicUrl && publicUrl.trim() !== '' ? publicUrl.trim() : `${endpoint.replace(/\/+$/, '')}/${bucket}`;
  return base.replace(/\/+$/, '');
}

/** S3_FORCE_PATH_STYLE: only an explicit 'false' turns path style off. */
export function forcePathStyle(value?: string | null): boolean {
  return value !== 'false';
}
