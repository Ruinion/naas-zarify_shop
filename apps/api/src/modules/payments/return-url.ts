const MAX_RETURN_URL_LENGTH = 2048;

// Schemes a scheme-only prefix ("x://") may never name: each would admit every
// web page, or a script/data payload, as a return target.
const FORBIDDEN_BARE_SCHEMES = new Set([
  'http', 'https', 'javascript', 'data', 'file', 'vbscript', 'about', 'blob', 'ftp', 'ws', 'wss',
]);
// Plain http is only acceptable where traffic never leaves the developer's machine.
const LOCAL_HTTP_HOSTS = new Set(['localhost', '127.0.0.1', '10.0.2.2']);
const WEB_PROTOCOLS = new Set(['http:', 'https:']);

/** `PAYMENT_RETURN_URL_PREFIXES` → trimmed, non-empty entries. */
export function parseReturnUrlPrefixes(raw: string | undefined): string[] {
  return (raw ?? '')
    .split(',')
    .map((p) => p.trim())
    .filter((p) => p.length > 0);
}

/**
 * Problems with configured prefixes, checked at boot (env.validation.ts): a
 * loose prefix silently turns the hosted-checkout return into an open redirect.
 */
export function validateReturnUrlPrefixes(prefixes: readonly string[]): string[] {
  return prefixes.flatMap((prefix) => {
    if (prefix.endsWith('://')) {
      const scheme = prefix.slice(0, -3).toLowerCase();
      if (!/^[a-z][a-z0-9+.-]*$/.test(scheme)) return [`"${prefix}": not a valid scheme`];
      return FORBIDDEN_BARE_SCHEMES.has(scheme)
        ? [`"${prefix}": scheme-only prefixes must be an app scheme, not ${scheme}`]
        : [];
    }
    const url = parseUrl(prefix);
    if (!url || url.host === '') return [`"${prefix}": not a URL`];
    if (url.username || url.password || url.search || url.hash) {
      return [`"${prefix}": must not carry credentials, a query or a fragment`];
    }
    if (!url.pathname.endsWith('/')) return [`"${prefix}": must end with "/"`];
    if (url.protocol === 'http:' && !LOCAL_HTTP_HOSTS.has(url.hostname)) {
      return [`"${prefix}": web prefixes must use https (http only for local hosts)`];
    }
    return [];
  });
}

/**
 * Whether a client-supplied return URL may receive the buyer after a hosted
 * checkout. Without this, the payment flow is an open redirect.
 *
 * Two prefix shapes are allowed (validated at boot, see above):
 *  - an app scheme ending in `://` (`zarify://`) admits any URL in that
 *    scheme — the OS only hands it to our app;
 *  - a URL admits URLs with the same scheme and host whose path starts with
 *    the prefix's path. Hosts are compared parsed, so
 *    `shop.example.com.evil.io` never passes for `shop.example.com`, and for
 *    app schemes with a host (`exp://10.0.0.5:8081/`) the host is compared
 *    explicitly — their `origin` is the opaque "null" on both sides.
 */
export function isAllowedReturnUrl(candidate: string, prefixes: readonly string[]): boolean {
  if (candidate.length > MAX_RETURN_URL_LENGTH) return false;

  const url = parseUrl(candidate);
  if (!url || url.username !== '' || url.password !== '') return false;

  return prefixes.some((prefix) => {
    if (prefix.endsWith('://')) {
      return url.protocol === prefix.slice(0, -2) && !WEB_PROTOCOLS.has(url.protocol);
    }
    const allowed = parseUrl(prefix);
    return (
      allowed !== null &&
      url.protocol === allowed.protocol &&
      url.host === allowed.host &&
      url.pathname.startsWith(allowed.pathname)
    );
  });
}

/**
 * The return URL handed to a provider, carrying the attempt id. Clients choose
 * the URL before the attempt exists, and a web page that comes back from a
 * hosted checkout has lost its in-memory state — the id in the URL is how the
 * pay screen knows which attempt to poll.
 */
export function withPaymentId(returnUrl: string, paymentId: string): string {
  const url = new URL(returnUrl);
  url.searchParams.set('paymentId', paymentId);
  return url.toString();
}

function parseUrl(value: string): URL | null {
  try {
    return new URL(value);
  } catch {
    return null;
  }
}
