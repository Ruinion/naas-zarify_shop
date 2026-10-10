import { rateLimitClientKey } from './client-key';

describe('rateLimitClientKey', () => {
  it('keeps an IPv4 address', () => {
    expect(rateLimitClientKey('203.0.113.7')).toBe('203.0.113.7');
  });

  it('unwraps an IPv4-mapped IPv6 address', () => {
    expect(rateLimitClientKey('::ffff:203.0.113.7')).toBe('203.0.113.7');
  });

  it('groups IPv6 addresses by their /64', () => {
    const a = rateLimitClientKey('2001:db8:85a3:12::1');
    const b = rateLimitClientKey('2001:0db8:85a3:0012:ffff:abcd:1:2');
    expect(a).toBe('2001:db8:85a3:12::/64');
    expect(b).toBe(a);
    expect(rateLimitClientKey('2001:db8:85a3:13::1')).not.toBe(a);
  });

  it('handles compressed and zoned forms', () => {
    expect(rateLimitClientKey('::1')).toBe('0:0:0:0::/64');
    expect(rateLimitClientKey('fe80::1%eth0')).toBe('fe80:0:0:0::/64');
  });

  it('falls back for a missing address', () => {
    expect(rateLimitClientKey(undefined)).toBe('unknown');
    expect(rateLimitClientKey('')).toBe('unknown');
  });
});
