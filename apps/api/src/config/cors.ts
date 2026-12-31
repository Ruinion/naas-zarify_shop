/**
 * Browser origins allowed to call the API and open the chat socket.
 *
 * Only browsers send an Origin: the native app does not, so this list is about
 * the web storefront and the admin panel. Production names them in
 * CORS_ORIGINS (validated at boot); development falls back to the local dev
 * servers.
 */

/** The local Next.js and Expo web dev servers. */
export const DEV_ORIGINS: readonly string[] = [
  'http://localhost:3001', // admin
  'http://127.0.0.1:3001',
  'http://localhost:3002', // web storefront
  'http://127.0.0.1:3002',
  'http://localhost:19006', // Expo web (legacy port)
  'http://localhost:8081', // Expo web (Metro default)
  'http://localhost:8082',
  'http://localhost:19000',
];

const LOCAL_HOSTS = new Set(['localhost', '127.0.0.1']);

export function parseOriginList(value: string | undefined): string[] {
  return (value ?? '')
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean);
}

export function allowedOrigins(env: { CORS_ORIGINS?: string; NODE_ENV?: string }): string[] {
  const listed = parseOriginList(env.CORS_ORIGINS);
  if (listed.length > 0) return listed;
  return env.NODE_ENV === 'development' ? [...DEV_ORIGINS] : [];
}

/**
 * Each entry must be exactly an origin — scheme, host and optional port, with
 * no path — because browsers compare the Origin header verbatim. Plain http is
 * accepted for local hosts only.
 */
export function corsOriginErrors(origins: readonly string[]): string[] {
  return origins.flatMap((origin) => {
    let url: URL;
    try {
      url = new URL(origin);
    } catch {
      return [`"${origin}" is not a URL`];
    }
    if (url.origin !== origin) return [`"${origin}" must be a bare origin like https://shop.example.com`];
    if (url.protocol === 'https:') return [];
    if (url.protocol === 'http:' && LOCAL_HOSTS.has(url.hostname)) return [];
    return [`"${origin}" must use https`];
  });
}
