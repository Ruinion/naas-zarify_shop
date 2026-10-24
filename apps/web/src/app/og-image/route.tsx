import { ImageResponse } from 'next/og';

export const runtime = 'nodejs';

const WIDTH = 1200;
const HEIGHT = 630;

/**
 * The link-preview card (Open Graph) for pages without a photo of their own:
 * the brand mark and name in gold on obsidian, like the app icon (pwa-icon).
 * Latin text only — the renderer's built-in font has no Cyrillic, and the
 * Russian title and description travel in the preview's text anyway.
 */
export function GET() {
  return new ImageResponse(
    (
      <div
        style={{
          width: WIDTH,
          height: HEIGHT,
          display: 'flex',
          flexDirection: 'column',
          alignItems: 'center',
          justifyContent: 'center',
          background: '#0A0A0A',
          color: '#D4AF37',
          fontFamily: 'Georgia, "Times New Roman", serif',
        }}
      >
        <div
          style={{
            width: 180,
            height: 180,
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            border: '4px solid #D4AF37',
            borderRadius: 36,
            fontSize: 120,
            fontWeight: 700,
          }}
        >
          Z
        </div>
        <div style={{ marginTop: 48, fontSize: 84, fontWeight: 700, letterSpacing: '0.08em' }}>NAAS-ZARIFY</div>
        <div style={{ marginTop: 20, fontSize: 34, letterSpacing: '0.3em', color: '#E8DCC0' }}>WHOLESALE · B2B</div>
      </div>
    ),
    {
      width: WIDTH,
      height: HEIGHT,
      headers: { 'Cache-Control': 'public, max-age=86400' },
    },
  );
}
