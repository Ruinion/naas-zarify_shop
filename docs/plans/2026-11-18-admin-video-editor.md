# Admin product-card video editor — implementation plan

**Status:** Planning only (no code). **Primary:** `react-filerobot-video-editor` (MIT, FFmpeg.wasm). **Runner-up:** fork **Reframe** (MIT).

## Locked requirements

| Requirement | Decision |
|-------------|----------|
| Scope | **Single video clip** — trim, speed, overlays, filters; **no** multi-clip NLE timeline |
| Browsers | Chrome, Edge, Safari, Firefox (desktop + mobile where admins use tablets) |
| Input formats | Accept common mobile camera outputs: MP4 (H.264), **MOV**, **HEVC/H.265**, WebM, etc. |
| Self-host | All edit + export in browser (FFmpeg.wasm) or **our** API; upload result to existing S3 flow |
| License | MIT / Apache only — no AGPL, no dual-license SaaS |
| Output default | Preserve source aspect ratio; optional product rule for max duration (document in UI, enforce on export or API) |

## HEVC / MOV realities

1. **Safari** often plays HEVC/MOV via native `<video>` but **does not** expose reliable WebCodecs encode/decode for admin export — prefer **FFmpeg.wasm** (or server transcode) for a single pipeline.
2. **Firefox** has limited HEVC; wasm decode may be slow or fail on some builds — UX: detect failure → offer **server transcode to H.264 MP4** before opening the editor.
3. **Recommended ingest path:** on upload (or on “Edit”), if MIME/container is MOV/HEVC or wasm probe fails → **async transcode job** (ffmpeg on API/worker) → store/edit-proxy MP4 → editor always receives a wasm-friendly URL.
4. **COOP/COEP:** Next admin responses for video editor routes need cross-origin isolation headers so FFmpeg.wasm runs at full speed (same as Reframe upstream).

## Primary vs demoted `@elah/editor`

| | `react-filerobot-video-editor` | `@elah/editor` |
|--|-------------------------------|----------------|
| Encoder | FFmpeg.wasm → H.264 MP4 | WebCodecs MP4 |
| Browser coverage | Wasm path works across majors (with COOP/COEP) | Strongest on Chromium; weaker Safari/Firefox story |
| Scope fit | Single-clip product tooling | Full timeline / multi-clip NLE |
| Admin parity | Same embed pattern as `PhotoEditorModal` | New UI + heavier bundle |

**Elah demoted:** does not meet “all browsers + all camera formats” without a parallel transcode story; WebCodecs export is not the right default for HEVC/MOV-heavy mobile uploads.

---

## Implementation steps

### Phase 0 — Spike (1–2 days)

1. Add COOP/COEP to a dedicated admin route or layout used only when the video modal is open (validate FFmpeg.wasm loads in Chrome, Safari, Firefox).
2. Spike `react-filerobot-video-editor` with a gallery MP4 and a **MOV/HEVC** sample: confirm decode → trim → export MP4.
3. If spike fails on HEVC in wasm, confirm **server transcode-to-MP4** prototype (single endpoint, synchronous or short poll).

### Phase 1 — `VideoEditorModal` (mirror photos)

1. Create `apps/admin/src/components/products/VideoEditorModal.tsx`:
   - `dynamic(..., { ssr: false })` import `react-filerobot-video-editor`.
   - Props mirror `PhotoEditorModal`: `open`, `source` (URL), `defaultFileName`, `onSave(File)`, `onCancel`.
   - Restrict tools to product-card needs: trim, resize (optional), text/watermark, basic filters; hide multi-track if exposed.
2. Wire i18n analogous to photo editor (supported locales from Filerobot family).
3. Export handler: receive blob/file from editor → `onSave` with `video/mp4` (or configured mime).

### Phase 2 — `MediaBlock` integration (mirror Filerobot flow)

1. **Upload path:** extend `beforeUpload` branch currently only calling `waitForPhotoEdit` for photos — add `waitForVideoEdit` for `kind === 'video'` (object URL from `File`, modal, resolve edited `File`).
2. **Edit existing:** today `startReplace` + `PhotoEditorModal` is photo-only; add Edit action on video tiles opening `VideoEditorModal` with `item.url`.
3. **Replace API:** `PUT /products/:id/media/:mediaId` currently rejects non-photo replaces (see `replaceMedia` tests). Either:
   - **Option A (preferred):** extend `replaceMedia` to allow `type === 'video'` with video validation (size, mime, optional duration cap), S3 replace without Sharp; or
   - **Option B:** delete + post new media (loses stable id/sort — worse for reorder).
4. Copy success strings: `products.videoEdited` / `videoEditError` i18n keys.

### Phase 3 — Ingest & transcode (if spike required)

1. Add optional `POST .../media/:id/prepare-edit` or transcode on original upload storing `editProxyUrl`.
2. Admin editor loads proxy MP4; export replaces product video file as today.
3. Document max duration / max output resolution in shared-types if product rules require it.

### Phase 4 — Next.js & ops

1. `transpilePackages` for video editor + wasm peer deps if needed.
2. Document header requirements in `apps/admin` README or deploy config (COOP/COEP).
3. Bundle size budget: lazy-load editor only on first video edit.

### Phase 5 — QA matrix

- Chrome / Safari / Firefox: upload MP4, trim, replace existing video.
- iOS-style MOV + Android HEVC (or proxied MP4): open editor without black preview.
- Large file near `PRODUCT_VIDEO_MAX_MB`: progress UI, no main-thread freeze (wasm threads).
- Replace vs new upload both land on S3 and gallery updates.

---

## Open risks

| Risk | Mitigation |
|------|------------|
| FFmpeg.wasm slow on long 4K phone videos | Transcode proxy to 1080p max height before edit; warn in UI |
| HEVC decode fails in wasm on Firefox | Server transcode fallback; block edit with clear message if transcode pending |
| COOP/COEP breaks third-party embeds on same layout | Scope headers to video editor layout only |
| `react-filerobot-video-editor` low npm adoption | Runner-up: port Reframe panels; or thin custom wasm trim+overlay |
| Replace endpoint photo-only | Required API change before “edit existing video” ships |
| Memory on mobile admin | Cap concurrent edits; revoke object URLs on close |

## Runner-up path (Reframe fork)

If Filerobot video UI is insufficient or unmaintained: extract Reframe’s FFmpeg.wasm trim/overlay modules into `VideoEditorModal`, keep same `MediaBlock` + API contract as above.