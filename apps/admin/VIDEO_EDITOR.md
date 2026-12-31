# Product video editor (admin)

`MediaBlock` opens `VideoEditorModal` (lazy `react-filerobot-video-editor`, FFmpeg.wasm) for new uploads and **Edit** on video tiles. Export is MP4 within `PRODUCT_VIDEO_MAX_MB`.

## Upstream patch (`React is not defined`)

`react-filerobot-video-editor@1.1.3` ships several control/tab files that call `React.createElement` without importing React. The monorepo applies `patches/react-filerobot-video-editor+1.1.3.patch` via root `postinstall` (`patch-package`) so fresh `npm install` restores those imports. The admin Dockerfile copies `patches/` before `npm ci` so the same fix lands in production images.

## Cross-origin isolation

Product routes (`/products`, `/products/*`) set response headers in `src/middleware.ts`:

- `Cross-Origin-Opener-Policy: same-origin`
- `Cross-Origin-Embedder-Policy: require-corp`

These enable FFmpeg.wasm threading (`SharedArrayBuffer`). Implications:

1. **CDN / S3 public URLs** used as editor sources must send `Cross-Origin-Resource-Policy: cross-origin` (or same-origin) or the browser will block them under `require-corp`.
2. FFmpeg core is loaded from `unpkg.com` by the editor package; that host must remain CORP-compatible.
3. Other admin pages keep default headers; only product management is isolated.

If CORP cannot be added on storage, consider `credentialless` COEP or a same-origin edit proxy (phase 3 in the implementation plan).