// Generates every launcher, splash, notification and store icon of the app
// from the brand mark the storefront serves (apps/web/public/logo.png: the
// round gold "NZ" emblem on black). Run from the monorepo root after the
// mark changes:
//
//   node apps/mobile/scripts/generate-icons.mjs
//
// `sharp` comes with the storefront's Next.js install; nothing else is needed.
import sharp from 'sharp';
import { mkdir } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const mobileDir = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const SOURCE = path.resolve(mobileDir, '../web/public/logo.png');
const ASSETS = path.join(mobileDir, 'assets');
const STORE = path.join(mobileDir, 'store');

const BRAND_BLACK = { r: 10, g: 10, b: 10, alpha: 1 }; // #0A0A0A, the app's surface-deep
const TRANSPARENT = { r: 0, g: 0, b: 0, alpha: 0 };
// The emblem's ring sits just inside the source square; a slightly smaller
// circle mask drops the black corners without clipping the ring.
const EMBLEM_RADIUS = 0.488;
// Android's adaptive icon is masked by the launcher: everything that matters
// must stay inside the inner 66 % circle of the 1024 px foreground.
const ADAPTIVE_SAFE = 0.66;

async function emblemBuffer() {
  const { width } = await sharp(SOURCE).metadata();
  const r = Math.round(width * EMBLEM_RADIUS);
  const mask = Buffer.from(
    `<svg width="${width}" height="${width}"><circle cx="${width / 2}" cy="${width / 2}" r="${r}" fill="#fff"/></svg>`,
  );
  return sharp(SOURCE).ensureAlpha().composite([{ input: mask, blend: 'dest-in' }]).png().toBuffer();
}

/** The emblem resized to `inner` px, centred on a `canvas` px square of `background`. */
async function onCanvas(emblem, { canvas, inner, background, out }) {
  const scaled = await sharp(emblem).resize(inner, inner).png().toBuffer();
  await sharp({ create: { width: canvas, height: canvas, channels: 4, background } })
    .composite([{ input: scaled, gravity: 'centre' }])
    .png()
    .toFile(out);
  console.log(`${path.relative(mobileDir, out)}  ${canvas}×${canvas}`);
}

/**
 * Android status-bar icon: white on transparent only (Android paints it in
 * the notification colour). The photographic emblem cannot become a glyph,
 * so this is a ring with the N and Z drawn as strokes.
 */
function notificationGlyph() {
  return Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="96" height="96" viewBox="0 0 96 96">
  <g fill="none" stroke="#fff" stroke-linecap="round" stroke-linejoin="round">
    <circle cx="48" cy="48" r="42" stroke-width="6"/>
    <polyline points="24,64 24,32 42,64 42,32" stroke-width="7"/>
    <polyline points="52,32 72,32 52,64 72,64" stroke-width="7"/>
  </g>
</svg>`);
}

async function main() {
  await mkdir(STORE, { recursive: true });
  const emblem = await emblemBuffer();

  // iOS / legacy launcher icon and the web favicon source.
  await onCanvas(emblem, { canvas: 1024, inner: 960, background: BRAND_BLACK, out: path.join(ASSETS, 'icon.png') });
  // Android adaptive icon foreground; the background colour is set in app.config.js.
  await onCanvas(emblem, {
    canvas: 1024,
    inner: Math.round(1024 * ADAPTIVE_SAFE),
    background: TRANSPARENT,
    out: path.join(ASSETS, 'adaptive-icon.png'),
  });
  // Splash: expo-splash-screen draws it at `imageWidth` dp on the brand black.
  await onCanvas(emblem, { canvas: 1024, inner: 820, background: TRANSPARENT, out: path.join(ASSETS, 'splash-icon.png') });
  // In-app brand mark (Home tab header), transparent, 3× of its 40 pt slot.
  await onCanvas(emblem, { canvas: 240, inner: 240, background: TRANSPARENT, out: path.join(ASSETS, 'logo.png') });
  // RuStore card icon: 512×512, background filled to the edges (no transparency allowed there).
  await onCanvas(emblem, { canvas: 512, inner: 500, background: BRAND_BLACK, out: path.join(STORE, 'icon-512.png') });

  await sharp(path.join(ASSETS, 'icon.png')).resize(48, 48).png().toFile(path.join(ASSETS, 'favicon.png'));
  console.log('assets/favicon.png  48×48');
  await sharp(notificationGlyph()).resize(96, 96).png().toFile(path.join(ASSETS, 'notification-icon.png'));
  console.log('assets/notification-icon.png  96×96');
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
