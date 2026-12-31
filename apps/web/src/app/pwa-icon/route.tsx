import { ImageResponse } from 'next/og';
import type { NextRequest } from 'next/server';

export const runtime = 'nodejs';

const SIZES = new Set([180, 192, 512]);

/**
 * Raster app icons for the manifest and iOS: the brand "Z" in gold on the
 * obsidian tile, generated on request so no binary assets live in the repo.
 * `maskable=1` keeps the mark inside the 80 % safe zone Android crops to.
 */
export function GET(request: NextRequest) {
  const params = request.nextUrl.searchParams;
  const requested = Number(params.get('size') ?? 512);
  const size = SIZES.has(requested) ? requested : 512;
  const maskable = params.get('maskable') === '1';
  const fontSize = Math.round(size * (maskable ? 0.46 : 0.6));
  const radius = maskable ? 0 : Math.round(size * 0.2);

  return new ImageResponse(
    (
      <div
        style={{
          width: size,
          height: size,
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          background: '#0A0A0A',
          borderRadius: radius,
          color: '#D4AF37',
          fontFamily: 'Georgia, "Times New Roman", serif',
          fontSize,
          fontWeight: 700,
          letterSpacing: '0.04em',
        }}
      >
        Z
      </div>
    ),
    {
      width: size,
      height: size,
      headers: { 'Cache-Control': 'public, max-age=31536000, immutable' },
    },
  );
}
