/**
 * A country flag as an image (flagcdn.com, like the header's language and
 * currency pickers): Windows has no flag emoji and would show "RU" instead.
 * Decorative — the country name is always written next to it.
 */
const SIZES = {
  sm: { width: 20, height: 15, x1: '24x18', x2: '48x36' },
  lg: { width: 40, height: 30, x1: '48x36', x2: '96x72' },
} as const;

interface CountryFlagProps {
  /** ISO 3166-1 alpha-2 code, any case. */
  code: string;
  size?: keyof typeof SIZES;
  className?: string;
}

export function CountryFlag({ code, size = 'sm', className = '' }: CountryFlagProps) {
  const s = SIZES[size];
  const cc = code.toLowerCase();
  return (
    // eslint-disable-next-line @next/next/no-img-element
    <img
      src={`https://flagcdn.com/${s.x1}/${cc}.png`}
      srcSet={`https://flagcdn.com/${s.x2}/${cc}.png 2x`}
      width={s.width}
      height={s.height}
      alt=""
      aria-hidden
      loading="lazy"
      className={`inline-block shrink-0 rounded-[2px] object-cover ${className}`}
    />
  );
}
