# Personal registration + approval workflow — implementation plan

**Status:** Phase 1 in progress (schema + API scaffolding).  
**Scope:** Personal (`INDIVIDUAL`) and company (`LEGAL`) sign-up, manager/owner approval before login, shop photos (2–5), country-aware UX.  
**Constraint:** Extend existing auth/registration — no parallel auth system.

## Locked requirements (user)

| # | Requirement |
|---|-------------|
| 1 | **Personal** account — same catalog/pricing as company buyers (no company fields); prices by selected country |
| 2 | **No login** until approved (no access/refresh tokens) |
| 3 | **All** new registrations (personal **and** company) wait for approval |
| 4 | Country selector + phone mask for that country; **all countries**. No local manager → message: no local office, orders verified manually |
| 5 | Shop photos: **min 2, max 5**, **camera-only** on mobile; on **web/PC** show “register on phone” (no PC camera upload) |
| 6 | Shop photos required for **new** company registrations too (not retroactive) |
| 7 | **Country manager** (if assigned) can approve that country; **admin (= OWNER)** can approve all |
| 8 | Approver actions: **approve / reject / request resubmit** |
| 9 | Ship on **mobile + web** storefront |
| 10 | Same catalog/cart/checkout as companies; products/prices by country |

## Current state (explored)

- **No separate Company model** — legal fields live on `User` (`accountType` `INDIVIDUAL` \| `LEGAL`).
- **Roles:** `BUYER` / `MANAGER` / `OWNER` (no `ADMIN`; OWNER is full admin). Country managers = `MANAGER` + `managedCountries`.
- **Register today:** rejects non-`LEGAL` with `BUSINESS_ONLY`; issues JWT immediately; login gated only by `isBlocked`.
- **Countries:** Prisma `Country` = RU, BY, TR, AF, CN. UI list has more (VN, KZ, …) marked `enabled: false`. Phone masks only for signup five.
- **Uploads:** S3 via `StorageService.uploadPicture` (avatars, banners). No shop-photo entity yet.
- **Company verify:** `companyVerifiedAt` is informational in admin; does **not** block login.

## Key model decisions

### Personal vs company

| | Personal (`INDIVIDUAL`) | Company (`LEGAL`) |
|--|------------------------|-------------------|
| Tax ID / registry | Not collected | Required; existing DaData/MNS flow |
| Company columns | Left null | Filled as today |
| Shop photos | Required (new) | Required (new only) |
| Catalog/prices | By `User.country` | Same |

Keep Prisma `AccountType`; admin UI continues mapping `LEGAL` → display `COMPANY`.

### Registration status (login gate)

New enum on `User`:

```
RegistrationStatus: PENDING | APPROVED | REJECTED | RESUBMIT_REQUIRED
```

| Status | Login / tokens | Notes |
|--------|----------------|-------|
| `PENDING` | Blocked | Default for **new** buyers |
| `APPROVED` | Allowed (unless `isBlocked`) | Backfill for **all existing** users |
| `REJECTED` | Blocked | Terminal until staff reopens (optional later) |
| `RESUBMIT_REQUIRED` | Blocked for shop JWT | May call resubmit APIs with email+password |

Also store: `registrationNote` (staff feedback), `registrationReviewedAt`, `registrationReviewedById` → `User`.

Staff (`MANAGER`/`OWNER`) created via seed/admin stay `APPROVED` (or role ≠ BUYER skips the gate).

### Shop photos storage

New model `ShopPhoto`:

- `id`, `userId`, `url`, `sortOrder`, `createdAt`
- Folder: `shop-photos/{userId}/…` via existing `StorageService.uploadPicture`
- Constraints enforced in API: 2–5 photos; replace-all on resubmit
- **Not** reused as `avatarUrl` (avatar remains optional profile pic)

Upload path (clients):

1. Mobile: camera capture → `POST /auth/register/photos` (public, rate-limited) → URLs → `POST /auth/register` with `shopPhotoUrls`
2. Web/PC: no upload control; copy that registration must be completed on the phone app

### Country manager link

Reuse `User.managedCountries` + `StaffScopeService`:

- Manager may approve/reject/resubmit buyers whose `User.country` is in their managed set
- OWNER may act on any country
- Public meta: `GET /auth/registration-meta?country=` → `{ hasLocalManager: boolean }` for the “no local office” banner

### “Admin”

Product language “admin” = Prisma **`OWNER`**. Do not add an `ADMIN` role.

---

## API design

### Public auth

| Endpoint | Change |
|----------|--------|
| `POST /auth/register` | Accept `INDIVIDUAL` \| `LEGAL`; require 2–5 `shopPhotoUrls`; create `PENDING`; **return no tokens** → `{ status: 'PENDING', userId }` |
| `POST /auth/register/photos` | Multipart, 1–5 images → uploaded URLs (pre-account) |
| `POST /auth/login` | If buyer and not `APPROVED` → `403` + `code`: `REGISTRATION_PENDING` \| `REGISTRATION_REJECTED` \| `REGISTRATION_RESUBMIT` |
| `POST /auth/refresh` | Same gate as login |
| `POST /auth/resubmit` | email + password + optional fields + new `shopPhotoUrls` when `RESUBMIT_REQUIRED` → back to `PENDING` |
| `GET /auth/registration-meta` | `{ hasLocalManager }` for country |

Register error codes (extend shared `RegistrationErrorCode`): drop `BUSINESS_ONLY` from happy path; add `SHOP_PHOTOS_REQUIRED` / `SHOP_PHOTOS_COUNT`.

### Staff (existing `users` module)

| Endpoint | Purpose |
|----------|---------|
| `GET /users/registrations` | Pending (+ optional status filter) buyers in scope |
| `PATCH /users/:id/registration` | `{ action: 'APPROVE' \| 'REJECT' \| 'REQUEST_RESUBMIT', note?: string }` |
| Detail/list | Include `registrationStatus`, `registrationNote`, `shopPhotos[]` |

On `APPROVE`: set `APPROVED`, stamp reviewer. On `REJECT` / `REQUEST_RESUBMIT`: set status + note; ensure no tokens exist (revoke if any slipped through).

---

## Phases

### Phase 1 — Data model + API scaffolding *(this pass)*

1. Prisma: `RegistrationStatus`, User registration fields, `ShopPhoto`, migration + **backfill `APPROVED`** for all existing rows
2. Shared-types: status enum, register/login/resubmit DTOs, admin list/detail fields, error codes
3. Auth: pending register (personal + company), login/refresh gate, registration-meta stub, photo-upload endpoint
4. Users: list pending + `PATCH …/registration` with real scope checks
5. Keep Nest compile + unit tests green for changed auth paths

### Phase 2 — Admin UI

1. Registrations queue / filter on users list (`PENDING` badge)
2. Detail: shop photo gallery, approve / reject / request resubmit with note
3. i18n (ru/en/tr/fa/es) for new strings
4. Optional notify buyer (email) on decision — if SMTP ready

### Phase 3 — Mobile signup

1. Account-type step (personal vs company)
2. Country + phone mask; all-countries work (see below)
3. Camera-only shop photos (2–5); block gallery if product policy requires
4. Post-submit “awaiting approval” screen; login surfaces pending/rejected/resubmit codes
5. Resubmit flow when `REGISTRATION_RESUBMIT`

### Phase 4 — Web signup

1. Same account-type + country + company flow as mobile for form fields
2. **No** shop-photo upload on desktop/wide viewports: message to install/open mobile app
3. Deep-link / QR to app (`zarify://register` / `zarify://resubmit`) + optional Play/RuStore/App Store env URLs — **done**
4. Pending/rejected/resubmit messaging on login

### Phase 5 — Countries expansion + polish

1. ~~Enable all countries~~ — **decision locked (B):** keep operational `Country` set only (RU, BY, TR, AF, CN); no full ISO list. Phone masks + server `normalizePhone` / `phoneBelongsToCountry` for those five — **done**
2. Expand Prisma `Country` enum (and payment/catalog implications) — **deferred** (not needed while signup stays on the five)
3. “No local manager” copy + i18n everywhere — **done** (registration-meta banner)
4. E2E: personal + company pending → manager approve → login → cart/checkout

---

## Migration / backfill

```sql
-- add enum + columns (defaults PENDING for new inserts)
-- then:
UPDATE "users" SET "registration_status" = 'APPROVED';
-- existing buyers and staff keep working; only new sign-ups stay PENDING
```

Shop photos: no backfill (not required for existing companies).

---

## i18n keys (clients + admin)

Suggested namespaces:

- `auth.registrationPending` / `Rejected` / `Resubmit`
- `auth.registerOnMobile` (web)
- `auth.noLocalOffice` (country without manager)
- `auth.shopPhotos*` (count, camera hint)
- `users.registration.*` (admin actions, statuses)

Wire into existing web/mobile/admin i18n maps (ru/en/tr/fa/es).

---

## Edge cases

| Case | Behavior |
|------|----------|
| Existing users | `APPROVED` via migration; no photos required |
| Staff login | Role ≠ `BUYER` → skip registration gate (or force APPROVED on create) |
| Duplicate email/phone while PENDING | Still unique conflict (`EMAIL_TAKEN` / `PHONE_TAKEN`) |
| Reject then re-register same email | Not allowed while row exists; staff may later add “reopen” or delete |
| Resubmit | Replaces shop photos; resets to `PENDING`; clears previous note or keeps history in note field (v1: overwrite note) |
| Manager without country | Cannot see/approve that country’s buyers (`StaffScopeService`) |
| Blocked + pending | Both block login; block wins for messaging if already approved then blocked |
| Soft-deleted | Unchanged; deleted accounts stay unusable |
| Registry `REVIEW` company | Still signs up `PENDING` for **account** approval (orthogonal to `companyVerifiedAt`) |
| Web user completes form without photos | Blocked client-side; API also rejects missing photos |

---

## Open cases (status)

| Case | Status |
|------|--------|
| Phone masks + country-bound validation for operational countries (RU, BY, TR, AF, CN) | **Done** — shared `PHONE_PLANS` / `normalizePhone` / `phoneBelongsToCountry`; web + mobile selectors; admin display via `formatStoredPhone` |
| Web → app deep link / QR for camera registration | **Done** — `zarify://register` & `zarify://resubmit`, optional store env URLs, QR on web notice |
| “No local manager” banner from registration-meta | **Done** |
| Orphan pre-auth shop-photo S3 cleanup (TTL job) | **Done** — hourly Nest cron deletes unreferenced `shop-photos/pending/*` older than TTL (default 48h via `SHOP_PHOTOS_PENDING_TTL_HOURS`); never deletes keys still linked by `ShopPhoto` |
| Full world ISO country list / enable coming-soon countries | **Out of scope** — decision B keeps Country/pricing set only |
| Approval notification emails | Still optional (SMTP) |
| E2E pending → approve → login → cart | Still open |

## Open risks / assumptions

1. **“All countries” vs Prisma `Country` enum** — **Decided (B):** do not expand to full ISO; signup stays on RU/BY/TR/AF/CN with masks. Coming-soon UI countries remain disabled until a future product decision.
2. **Camera-only on mobile** — Enforceable in UX (`ImagePicker` camera); not cryptographically enforceable server-side. Server accepts images; clients forbid gallery.
3. **Web without photos** — Web blocks submit and hands off via deep link / QR / store links (Phase 4 done).
4. **Pre-auth photo upload** — Orphan S3 objects if user abandons register; TTL cleanup **done** (hourly cron + Redis lock; see open-cases table).
5. **Notifications** — Approval emails optional until mail is production-ready.
6. **`companyVerifiedAt` vs account approval** — Keep both; account `registrationStatus` gates login; company verified badge stays separate.
7. **Personal name fields** — Optional `fullName` (or first/last) on personal register; not locked by user — collect if product wants display names in admin.

---

## Phase 1 deliverables checklist

- [x] This plan document
- [x] Prisma schema + migration SQL (backfill APPROVED)
- [x] Shared-types + Nest DTOs
- [x] Auth register/login/refresh gate + photo upload + registration-meta + resubmit
- [x] Users registration list + PATCH action
- [x] Unit tests updated for auth register/login gate
