import { isIPv6 } from 'net';

/**
 * Rate-limit identity of a client address: the IPv4 address itself, or the /64
 * of an IPv6 one — a subscriber usually owns a whole /64, so a per-address
 * limit would be trivial to rotate around.
 */
export function rateLimitClientKey(ip: string | undefined | null): string {
  if (!ip) return 'unknown';
  const mapped = /^::ffff:(\d{1,3}(?:\.\d{1,3}){3})$/i.exec(ip);
  if (mapped) return mapped[1];
  if (!isIPv6(ip)) return ip;
  return `${expandIPv6(ip).slice(0, 4).join(':')}::/64`;
}

/** The eight groups of an IPv6 address, "::" expanded, zone id dropped. */
function expandIPv6(ip: string): string[] {
  const [head, tail] = ip.split('%')[0].split('::');
  const groups = (part: string | undefined) => (part ? part.split(':') : []);
  const h = groups(head);
  const t = groups(tail);
  const filled = tail === undefined ? h : [...h, ...Array(Math.max(0, 8 - h.length - t.length)).fill('0'), ...t];
  return filled.map((g) => (parseInt(g, 16) || 0).toString(16));
}
