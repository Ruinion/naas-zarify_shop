export function formatPhone(raw: string | null): string | null {
  if (!raw) return null;
  const digits = raw.replace(/\D/g, '');

  // Russia / Kazakhstan  +7 — 11 digits (7… or legacy 8…)
  if ((digits.startsWith('7') || digits.startsWith('8')) && digits.length === 11) {
    const d = digits.startsWith('8') ? '7' + digits.slice(1) : digits;
    return `+7 (${d.slice(1, 4)}) ${d.slice(4, 7)}-${d.slice(7, 9)}-${d.slice(9, 11)}`;
  }
  // Belarus  +375 — 12 digits
  if (digits.startsWith('375') && digits.length === 12) {
    return `+375 (${digits.slice(3, 5)}) ${digits.slice(5, 8)}-${digits.slice(8, 10)}-${digits.slice(10, 12)}`;
  }
  // Turkey  +90 — 12 digits
  if (digits.startsWith('90') && digits.length === 12) {
    return `+90 (${digits.slice(2, 5)}) ${digits.slice(5, 8)}-${digits.slice(8, 10)}-${digits.slice(10, 12)}`;
  }
  // Fallback — return as-is
  return raw;
}
