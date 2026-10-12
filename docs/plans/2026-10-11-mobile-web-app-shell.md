# Zarify Shop — Mobile Web "App Shell" Implementation Plan

> **Status (2026-10-11):** Phases 0–3 are implemented on branch
> `claude/naas-zarify-mobile-web-design-a0263c` (commits 5680cd1 → ad5a073):
> tokens, Ionicons, tab bar, sheets, unified card, Home, Categories + drill-down +
> list with filters, Product, Cart, Favorites, Profile + Settings + Edit + Addresses,
> Orders, Payment, three-step Checkout, Chat, Auth. `tsc` and `next build` pass;
> every screen was checked at 375 px against a mock API. Phases 4–5 followed the
> same day: keyboard-aware footers, per-tab scroll restoration, translated store
> toasts, focus states, and the Playwright smoke suite in `apps/web/e2e` (phone +
> desktop projects, mock API, CI job "Storefront smoke"). Phase 6 followed: the
> `fa` locale (522 keys, shell strings copied from the app, the rest translated in
> house — worth a native review before launch), Vazirmatn, `dir="rtl"` from the
> saved locale before paint, isolated prices. **Shipped to production** the same
> evening (`b2b_shop` main a86818f, hotfix c5545d1 after the owner's phone
> screenshots: catalog names are shown as the API serves them instead of being
> machine-translated, and the Home greeting wraps). Still open: a fuller pass on
> real iOS/Android devices and a native review of the Persian strings. Decisions
> D1–D9 were applied with their defaults.

Make the Naas‑Zarify storefront (`apps/web`, Next.js 15 + Tailwind) look and behave like the
Expo mobile app (`apps/mobile`, SDK 56) when it is opened on a phone, while the desktop
storefront keeps working unchanged. Reference for every visual decision is the **mobile app on
`b2b_shop` main (195f7bb, 2026‑10‑11)**, not the prototype HTML and not the current web pages.

Written 2026‑10‑11. Companion notes: `2026-09-12-favorites-and-warehouses.md` (server favorites),
`2026-10-06-multi-provider-payments.md` (pay screens).

---

## 1. Goal, approach, non‑goals

### 1.1 Goal

A buyer who opens `naas-zarify.shop` on a phone (viewport below 768 px) gets the same product as
the app: obsidian/gold dark theme, six‑tab bottom bar (Home · Categories · Chat · Favorites ·
Cart · Profile), big 28 pt screen titles, stack screens with a 44 pt brand header and chevron
back, the portrait product card with the round gold quick‑add, sticky footers with the
[−][qty][+] stepper, bottom‑sheet selectors for language and currency, a dark toast pill, and
the same copy (same i18n keys) in EN / RU / TR. Installed to the home screen it runs standalone
(PWA manifest), so it reads as "the app" without a store install.

### 1.2 Approach (decision)

**Responsive app shell inside the existing Next.js app** — one codebase, one deploy, same
routes, same API client, same stores. Below the `md` breakpoint the root layout swaps the
desktop header/footer for the mobile shell (tab bar, stack header, safe‑area padding); page
bodies are rebuilt mobile‑first with `md:` enhancements for desktop.

Rejected: **`expo export --platform web`** served at `m.naas-zarify.shop`. `react-native-web`
is already a dependency, but the app leans on native‑only modules (`expo-notifications`,
`expo-secure-store`, `expo-haptics`, `Swipeable`, the boot‑time `I18nManager` RTL snapshot,
`expo-local-authentication`), every one would need a web shim; it would be a second deploy with
its own auth/cookie story, no SSR, no SEO, and the desktop site would still be a different
product. The responsive shell reuses what already works on web and converges the two surfaces
instead of adding a third.

### 1.3 Non‑goals

- No change to the mobile app itself (except exporting the two pure helpers in §3.4 to
  `packages/shared-types` if we choose to share them).
- No new backend endpoints. Favorites stay device‑local on web, exactly as on mobile today
  (the server‑favorites plan of 2026‑09‑12 lands later and replaces both stores at once).
- No service worker / offline caching in this iteration (manifest + standalone display only).
- No push notifications on web (the in‑app bell keeps polling as it does now).
- Desktop visual redesign is out of scope; desktop only inherits the shared tokens and the
  unified product card (§3.5, decision D8).

---

## 2. Current state (what the plan builds on)

| Area | Mobile app (`apps/mobile`, b2b/main) | Web storefront (`apps/web`, b2b/main) | Gap |
|---|---|---|---|
| Theme | Dark only; `src/lib/config.ts` COLORS by role, 20 tokens + 5 translucent | `globals.css` dark + light, 11 RGB‑channel tokens (`--color-*`) consumed by Tailwind | web lacks `field`, `border`, `border-strong`, `text-muted`, lifted status colors; light theme toggle exists |
| Type | Inter 400/600/700/800/900 (one step heavier), prices 600 tabular, `FONTS.price` | Inter 400–700 via `next/font`, `--font-app` | load 800/900; add weight aliases |
| Icons | Ionicons (filled = active, outline = idle) | lucide‑react | glyphs differ on every control |
| Navigation | 6 tabs, no labels, 56 pt + inset; stack routes `/orders`, `/product/[id]`, `/settings`, `/profile/*`, `/checkout/*` | sticky top header (logo, catalog link, cart, orders, currency, language, theme, bell, account) + footer; local branch `claude/web-header-mobile` compacts it below `lg` (unpushed) | no tab bar, no stack header, no big titles |
| Home | greeting + currency/language pills + bell, 50 pt search pill with recent searches, 3 quick tiles, "Freshest" 2‑col grid; search mode → SortPills | `/` renders `CategoryNav` (filter sidebar + paginated grid) | different screen |
| Categories | `/catalog` big title + search pill + 3‑col tiles → `/catalog/[categoryId]` → `/catalog/list` (SortPills + grid) | `/catalog` renders `CatalogBrowser`: in‑place breadcrumb state machine + facets | state lives in React, not the URL |
| Product card | borderless, image aspect 0.86 r14 + hairline, heart 34 overlay, gold quick‑add 42 with glow, fixed text rows price 20 / minQty 14 / name 38 / meta 14 | bordered card, square image, in‑cart sticker, price bottom‑right, opens in a new tab | different card |
| Product | stack header (share, heart), gallery pager + 72 pt thumbs, tier chips, sticky stepper + CTA (52 pt), toast above footer | two‑column page, `QuantityInput`, variant matrix table | mobile layout missing; keep variant matrix |
| Cart | rows with 72 pt thumb, stepper 44×40 with trash at minimum, heart, swipe to delete, sticky total + 54 pt Checkout | table‑like grouped rows with sort headers, summary column | different screen |
| Favorites | device store (product snapshots), own tab | — | missing store + page |
| Chat | tab with socket.io chat to the manager | — (no `socket.io-client`) | missing |
| Profile | user card (initial on gold disc), menu rows, language/currency sheets, version | profile + inline address CRUD | missing `/settings`, `/profile/edit`, `/profile/addresses` |
| Orders | stack list + detail + pay; status colors warning/info/accent/success/error | `/orders`, `/orders/[id]`, `/orders/[id]/pay` exist | restyle only |
| Checkout | 3 stack steps address → delivery → confirm, each with its own header | single `/checkout` page | split into steps |
| Auth | full‑screen forms | centered `Card` | restyle |
| i18n | en / ru / tr / **fa** + RTL (`src/lib/rtl.ts`) | en / ru / tr (`src/lib/i18n.tsx` inline dict) | fa + RTL optional (§5, D3) |
| Toast | dark pill above tab bar / footer, 1.6 s | Radix toast top‑right | restyle + offset |
| Sheets | `BottomSheet`, `SelectorSheets` (language, currency) | dropdowns in header | new |

Branch facts that matter (see memory `zarify-b2b-shop-delivery`):

- This worktree's `Zarify Shop/` tree is the stale monorepo `master`. All code work starts
  from `b2b/main` (remote `b2b` is already fetched here). Step 0 refreshes a local base branch.
- `claude/web-header-mobile` (local, unpushed) carries fixes the shell depends on:
  `isReady` in the auth store, `hasSynced` in the cart store, logout clearing state, the
  catalog filters stacking below `lg`. Its compact header becomes desktop‑only once the shell
  lands, but the store fixes are prerequisites.

---

## 3. Design contract (token for token)

### 3.1 Colors — add to `apps/web/src/app/globals.css` and `tailwind.config.ts`

Dark values are the mobile `COLORS`; light values are proposed (no light theme exists on mobile).

| Mobile token | New CSS var (RGB channels) | Dark | Light (proposed) | Tailwind class |
|---|---|---|---|---|
| `field` | `--color-field` | 20 20 20 | 248 245 238 | `bg-field` |
| `border` | `--color-border` | 46 46 42 | 220 215 203 | `border-border` |
| `borderStrong` | `--color-border-strong` | 61 61 56 | 190 184 170 | `border-border-strong` |
| `textMuted` | `--color-text-muted` | 107 107 101 | 150 144 132 | `text-muted` |
| `error` | `--color-error` | 229 72 77 | 211 47 47 | `text-error` |
| `errorSoft` | `--color-error-soft` | 59 29 31 | 253 236 236 | `bg-error-soft` |
| `success` | `--color-success` | 76 175 80 | 56 142 60 | `text-success` |
| `warning` | `--color-warning` | 245 158 11 | 217 119 6 | `text-warning` |
| `info` | `--color-info` | 96 165 250 | 37 99 235 | `text-info` |
| `accent` | `--color-accent` | 167 139 250 | 124 58 237 | `text-accent` |

Already present and matching: `primary` #D4AF37, `primary-light` #F0D060, `primary-dark`,
`ink`, `surface-deep` #080808, `surface` #1F1F1F, `surface-elevated` #2C2C24, `cream`,
`cream-dim`. Translucent tokens map to Tailwind alpha utilities and must be used exactly so:

| Mobile | Web utility |
|---|---|
| `primaryTint` 0.10 | `bg-primary/10` |
| `primaryTintStrong` 0.20 | `bg-primary/20` |
| `primaryTintBorder` 0.32 | `border-primary/[0.32]` |
| `overlay` rgba(8,8,8,.65) | `bg-surface-deep/[0.65]` |
| `scrim` rgba(0,0,0,.6) | `bg-black/60` |

**Contrast rule carried over from the mobile design review:** `text-muted` only for
placeholders, disabled text, decorative icons. Every informational secondary line
(unit × qty, "from N pcs", kg/m³ summaries, empty‑state hints, idle tab icons) is `cream-dim`.
Hero prices and grand totals are `primary-light`; arithmetic rows are `cream`. The web pages
currently use `cream/25…/40` for these — the shell replaces them.

### 3.2 Radius, spacing, hit targets

| Role | Mobile | Web utility |
|---|---|---|
| card, button | 12 | `rounded-xl` |
| input, nested control | 10 | `rounded-[10px]` |
| image tile (card, category) | 14 | `rounded-[14px]` |
| chat bubble | 18 | `rounded-[18px]` |
| chip, pill, badge | 999 | `rounded-full` |

Screen gutter 16 px; grid cells `w-1/2 p-[5px]` on every 2‑column grid; 44 px minimum touch
target (28 px pills get padding/hit area, not bigger glyphs); footers `px-[14px]` and
`pb-[max(env(safe-area-inset-bottom),12px)]`.

### 3.3 Typography

Load Inter 400 / 500 / 600 / 700 / 800 / 900 in `layout.tsx`. Add semantic classes in
`globals.css` under `@layer components` so screens never pick raw weights:

| Class | Mobile alias | Spec |
|---|---|---|
| `.t-body` | `FONTS.serif` | 400 |
| `.t-label` | `serifMedium` | 600 — labels, chips, pills |
| `.t-title` | `serifSemiBold` | 700 — titles, card names, header titles (18 px in headers) |
| `.t-strong` | `serifBold` | 800 — section titles 16 px, CTA labels, totals |
| `.t-hero` | `serifExtraBold` | 900 — screen title 28 / 34, brand mark |
| `.t-price` | `FONTS.price` | 600 + `tabular-nums`, color `primary-light` |

Card text rows are fixed heights (price 20, min‑qty 14, name 2 × 19, meta 14) and the card
skeleton reserves the same rows.

### 3.4 Icons

Switch the shell to **Ionicons via `react-icons/io5`** (`IoHomeOutline` / `IoHome`, …) so every
glyph matches the app one to one, with a tiny `IonIcon` wrapper (`name`, `filled`, `size`).
lucide stays for desktop‑only chrome until it is retired. Category marks reuse the mobile
`categoryGlyph(id)` mapping (port `src/lib/categoryIcon.ts`).

Pure helpers to port verbatim from mobile (or lift into `packages/shared-types` so both apps
import them): `normalizeSearchQuery` (`lib/search.ts`), `minUnitPrice` / `resolveUnitPrice` /
`lineTotal` / `activeTierIndex` / `isDiscounted` (`lib/pricing.ts` — web's product page and
cart compute tier prices inline today and must not drift from the API's deepest‑tier rule).

### 3.5 Shared components (new, `apps/web/src/components/shell/`)

| Component | Mirrors | Notes |
|---|---|---|
| `ShellProvider` + `useShell()` | — | `matchMedia('(max-width: 767px)')`; pre‑paint inline script sets `html[data-shell]` like the theme script, so CSS applies before hydration |
| `BottomTabBar` | `(tabs)/_layout.tsx` | 6 tabs, no labels, 26 px icons, active gold / idle `cream-dim`, cart badge gold with ink 11 px, `h-14` + safe‑area, `bg-surface-deep border-t border-border`; shown only on the six tab roots |
| `StackHeader` | root `Stack` header | 44 px, chevron‑back (router.back with fallback), 18 px `.t-title` cream, right slot (share, heart, gear) |
| `ScreenTitle` | tab `titleRow` | 28 / 34 `.t-hero`, `pt-[10px]` under the status bar inset |
| `BottomSheet` | `BottomSheet.tsx` | Radix Dialog styled as a sheet: scrim `bg-black/60`, `bg-surface` r18 top, grabber, safe‑area bottom |
| `LanguageSheet`, `CurrencySheet` | `SelectorSheets.tsx` | rows with flag + name, selected row `bg-primary/10`, primary currencies first |
| `SelectorPill`, `QuickTile` | Home | 28 px pills; tiles with icon, label, count/badge |
| `SortPills` | `SortPills.tsx` | newest · price ↑ · price ↓, active = gold fill + ink text |
| `ShellToast` | `Toast.tsx` | dark pill, bottom‑centred, 1.6 s, lifted by `--shell-bottom-inset` (tab bar or sticky footer height) |
| `Stepper` | product/cart stepper | [−][input][+], trash at minimum when the line is in the cart, number‑pad input, clamp 1…9999 |
| `ProductCard` (replace) | `ProductCard.tsx` | one card for all breakpoints (D8): portrait image, heart, quick‑add, fixed rows; desktop grid shows 4–6 columns |
| `ProductCardSkeleton`, `CategoryTile`, `EmptyState` | `Skeleton.tsx`, catalog tiles, tab empty states | icon 60 px + title + hint + CTA |

---

## 4. Route map (mobile screen → web route)

Tab bar is visible only on the six roots; everything else is a stack screen with `StackHeader`
and no tab bar, exactly as in the Expo router tree.

| Mobile file | Web route | Status | Screen summary |
|---|---|---|---|
| `(tabs)/index.tsx` | `/` | rebuild (mobile), keep `CategoryNav` on `md+` | greeting · currency/language pills · bell(→`/orders`, gold when unread) · 50 px search pill with recent‑searches overlay · quick tiles Categories / Favorites(n) / Orders(badge) · "Freshest" 2‑col grid (newest, 20) · search mode = SortPills + results |
| `(tabs)/catalog.tsx` | `/catalog` | rebuild | big title · search pill (submit → `/catalog/list?search=`) · 3‑col tiles (aspect 0.92, r14, name top‑start, mark bottom‑end) |
| `catalog/[categoryId].tsx` | `/catalog/[categoryId]` | new | subcategory list; a category with a single type opens the product list directly (b2b/main 195f7bb) |
| `catalog/list.tsx` | `/catalog/list?subcategoryId=&search=` | new | StackHeader · SortPills · facet chips row → `FiltersSheet` (web facets keep working) · 2‑col grid · paging as "load more" |
| `product/[id].tsx` | `/product/[id]` | rebuild (mobile), restyle desktop | StackHeader(share via Web Share API, heart) · gallery pager + thumbs · name/SKU · `.t-price` "from …" · tier chips · min qty · stock · description · characteristics · variant matrix (stacked rows below `md`) · sticky Stepper + CTA 52 px ("Add to cart" → "Cart →" once in cart) |
| `(tabs)/cart.tsx` | `/cart` | rebuild | big title · rows (72 px thumb, name, unit × qty, discount chip, Stepper 44×40, heart, trash) · sticky total + Checkout 54 px · empty state |
| `(tabs)/favorites.tsx` | `/favorites` | new | big title · same grid · empty state; store = `store/favorites.ts` (localStorage product snapshots) |
| `(tabs)/chat.tsx` | `/chat` | new (phase 3.9) | big title · bubbles r18 · composer above tab bar; needs `socket.io-client` + the mobile `lib/socket.ts` port |
| `(tabs)/profile.tsx` | `/profile` | rebuild | big title · user card (initial on gold disc, name, phone/email, gear → `/settings`) · menu rows: Orders, Favorites(n), Addresses, Edit profile, Language, Currency, Logout · version |
| `settings.tsx` | `/settings` | new | language, currency, theme (D1), notifications info, about |
| `profile/edit.tsx` | `/profile/edit` | new | name, company, phone form |
| `profile/addresses.tsx` | `/profile/addresses` | new | move the inline address CRUD out of `/profile`; reuse `AddressMapForm` |
| `orders/index.tsx`, `[id]/index.tsx`, `[id]/pay.tsx` | `/orders`, `/orders/[id]`, `/orders/[id]/pay` | restyle | StackHeader; status colors per §3.1; opening `/orders` clears the unread badge |
| `checkout/address|delivery|confirm.tsx` | `/checkout/address` → `/checkout/delivery` → `/checkout/confirm` | split (D6) | `/checkout` redirects to the first incomplete step; each step = StackHeader + sticky CTA; desktop renders the same steps centred `max-w-2xl` |
| `(auth)/login.tsx`, `register.tsx` | `/login`, `/register` | restyle | full‑bleed form, big title, `bg-field` inputs r10 h12, gold CTA 52 px; the RU/BY wizard keeps its steps |

---

## 5. Decisions to confirm (defaults in bold)

| # | Question | Default |
|---|---|---|
| D1 | Theme on phones: app is dark‑only; web has a toggle. | **Default dark on first visit for the shell, toggle kept in `/settings`** (tokens are role‑based, so light keeps working) |
| D2 | Icon set in the shell. | **Ionicons via `react-icons/io5`** |
| D3 | Farsi + RTL on web (mobile has it). | **Phase 6, optional**: add `fa`, `dir="rtl"` on `html`, logical Tailwind utilities (`ps-/pe-/start-/end-`), Vazirmatn via `next/font` |
| D4 | Chat tab on web. | **Build in phase 3.9** (port `lib/socket.ts`); until then the tab opens a "message the manager" screen with the manager contact and a disabled composer — never a dead tab |
| D5 | Favorites storage. | **Device‑local store like mobile**; migrate to server favorites when the 2026‑09‑12 plan lands |
| D6 | Checkout: one page or three steps. | **Three routes** mirroring the app; desktop uses the same routes |
| D7 | Separate Expo‑web build. | **No** (§1.2) |
| D8 | Product card on desktop. | **Adopt the mobile card everywhere** (one component, brand consistency); desktop grid 4–6 columns |
| D9 | New‑tab product links on desktop. | **Same tab below `md`**; keep `target=_blank` on `md+` only |

---

## 6. Step‑by‑step plan

Each phase ends with `tsc --noEmit`, `next build`, a screenshot pass at 360 / 390 / 414 / 768 /
1280, and one commit (conventional message). Verification recipe for a worktree (mock API,
`next dev` cwd, `.next` cache) is in memory `zarify-web-header-mobile`.

### Phase 0 — Base and prerequisites (0.5 d)

1. Create a local branch whose `Zarify Shop/` tree equals `b2b/main` 195f7bb
   (`git read-tree --prefix="Zarify Shop/"` from `b2b/main` on a new branch off `master`).
2. Rebase `claude/web-header-mobile` onto it; keep the auth `isReady`, cart `hasSynced`,
   logout‑clears‑state and filters‑stacking commits. Push to `b2b_shop` main only with the
   owner's explicit yes (push = prod deploy). The compact header stays as the `md+` header.
3. Add `react-icons`; confirm `@radix-ui/react-dialog` is wired (`@zarify/ui` or local).

### Phase 1 — Design tokens and primitives (1 d)

1. `globals.css`: new color vars (§3.1) for dark and light; `.t-*` type classes (§3.3);
   shell base rules: `-webkit-tap-highlight-color: transparent`, `touch-action: manipulation`
   on controls, `overscroll-behavior-y: none`, `min-height: 100dvh`, remove
   `scrollbar-gutter: stable` below `md`, `.no-scrollbar` for horizontal pill rows,
   `--shell-bottom-inset` CSS variable.
2. `tailwind.config.ts`: register the new colors; `screens` unchanged (`md` = 768 is the
   shell boundary).
3. `layout.tsx`: Inter weights 400–900; `export const viewport = { viewportFit: 'cover',
   themeColor: '#080808' }`; `html[data-shell]` pre‑paint script.
4. `IonIcon`, `ShellProvider`/`useShell`, `ScreenTitle`, `StackHeader`, `BottomTabBar`,
   `BottomSheet`, `ShellToast` (restyle `Toaster`), `Stepper`, `EmptyState`,
   `ProductCardSkeleton`.
5. Port `lib/search.ts`, `lib/pricing.ts`, `lib/categoryIcon.ts`; add `store/favorites.ts`,
   `store/search.ts` (recent searches, max 8), `store/shell.ts` (bottom inset, active tab).
6. i18n: add the mobile keys the shell needs (`tabs.*`, `homeQuick.*`, `favorites.*`,
   `sheet.*`, `b2b.*`, `catalog.results`, `home.sort*`, `home.recentSearches`,
   `home.clearHistory`, `profile.*` menu rows, `checkout.step*`) by copying the EN / RU / TR
   strings from `apps/mobile/src/lib/i18n.ts` so wording is identical.

### Phase 2 — App shell in the root layout (1.5 d)

1. `layout.tsx`: wrap in `ShellProvider`; `Header` and `Footer` get `hidden md:block`;
   `BottomTabBar` gets `md:hidden`; `<main>` gets `pb-[var(--shell-bottom-inset)]` below `md`.
2. Tab‑root detection by pathname (`/`, `/catalog`, `/chat`, `/favorites`, `/cart`,
   `/profile`); every other route renders `StackHeader` through a small `(shop)/layout.tsx`
   and a `(stack)` route‑group where needed.
3. Scroll restoration per tab (sessionStorage keyed by pathname) so switching tabs returns
   to the previous offset like native tabs.
4. Language / currency sheets wired to the existing `useI18n` setters; the header's dropdowns
   stay on desktop.
5. Unified `ProductCard` (D8) with heart → favorites store, quick‑add → cart store + toast,
   same‑tab link below `md`.
6. PWA: `app/manifest.ts` (name, short_name, `display: standalone`, `theme_color` /
   `background_color` #080808, 192/512 maskable icons from `public/logo.png` artwork),
   `apple-mobile-web-app-capable`, status‑bar style `black`, 180 px apple‑touch‑icon.

### Phase 3 — Screens (in this order; each is shippable)

| Step | Screen(s) | Est. | Key work |
|---|---|---|---|
| 3.1 | Home `/` | 1 d | `HomeMobile` behind `useShell()`; greeting from `/auth/me`; recent‑search overlay; quick tiles; newest feed via `productsApi.list({ sort: 'newest', limit: 20 })`; search mode with SortPills |
| 3.2 | Categories `/catalog`, `/catalog/[categoryId]`, `/catalog/list` | 1.5 d | tiles; URL‑as‑state; `FiltersSheet` reusing `productsApi.filterOptions`; "load more" paging; `CatalogBrowser` retired once desktop uses the same routes |
| 3.3 | Product `/product/[id]` | 1 d | gallery pager (scroll‑snap + dots + thumbs); tier chips; sticky Stepper + CTA; Web Share with clipboard fallback; variant matrix stacked below `md` |
| 3.4 | Cart `/cart` | 1 d | rows + Stepper + trash + heart; sticky total; discount chip from `pricing.ts`; desktop keeps the grouped table on `md+` only if it is still wanted, otherwise the same list |
| 3.5 | Favorites `/favorites` | 0.5 d | grid from the store; empty state |
| 3.6 | Profile `/profile`, `/settings`, `/profile/edit`, `/profile/addresses` | 1 d | user card, menu rows, sheets, logout confirm dialog, addresses moved out |
| 3.7 | Orders `/orders`, `/orders/[id]`, `/orders/[id]/pay` | 1 d | StackHeader, status colors, badge clearing, payment panels restyled on the shell tokens |
| 3.8 | Checkout `/checkout/address|delivery|confirm` | 1.5 d | split the page into three steps with the same state (zustand `store/checkout.ts`); redirect from `/checkout`; sticky CTA per step; confirm step = summary card + "Place order" |
| 3.9 | Chat `/chat` | 1.5 d | `socket.io-client`, port `lib/socket.ts`, bubbles r18, composer pinned above the tab bar, unread dot on the tab |
| 3.10 | Auth `/login`, `/register` | 0.5 d | full‑screen forms, `bg-field` inputs, gold CTA, links row |

### Phase 4 — Native feel polish (1 d)

Haptic‑free equivalents: pressed states `active:opacity-85`; `scroll-snap` galleries; sticky
footers measured with `ResizeObserver` into `--shell-bottom-inset` so the toast clears them;
`100dvh` and safe‑area insets verified on iOS Safari (toolbar collapse) and Android Chrome;
keyboard‑aware sticky footers (`visualViewport` resize); focus rings visible for keyboard users
even in the dark theme (`focus-visible:ring-primary/50`); skeletons on every data screen.

### Phase 5 — QA and release (1.5 d)

1. Visual pass side by side with the Expo app (Expo Go on the same phone) for every screen in
   §4; capture 360 / 390 / 414 / 768 / 1280 screenshots into `docs/qa/2026-10-mobile-shell/`.
2. Checks: no horizontal scroll at 320 px; all controls ≥ 44 px; contrast per §3.1;
   keyboard navigation through the tab bar and sheets; Lighthouse mobile (PWA installable,
   LCP < 2.5 s on the Home feed); `prefers-reduced-motion` honoured by sheet/toast animations.
3. Playwright smoke suite (new, `apps/web/e2e/`): shell renders on 390 px, tab bar routes,
   add to cart from card and product, favorites toggle persists across reload, checkout steps
   navigate, desktop at 1280 still shows header + footer and no tab bar. Runs against the
   scratch mock API from the memory recipe; CI job added to `ci.yml` behind the existing
   lint/test stage.
4. Mirror commits to `nitratum-sys/b2b_shop` main with the commit‑tree flow, watch CI, then
   `make sync` steps in the runtime clone and the prod deploy.

### Phase 6 — Optional: Farsi + RTL parity (2 d, D3)

Add `fa` to `Locale`, `dir` on `html` from the locale, Vazirmatn through `next/font` with
`font-family` swapped by `[lang=fa]`, logical Tailwind utilities across the shell components,
`unicode-bidi: isolate` wrappers for prices and SKUs (web equivalent of `isolateLTR`), letter
spacing off in RTL. Copy the `fa` dictionary from mobile.

---

## 7. Estimate

| Phase | Days |
|---|---|
| 0 Base | 0.5 |
| 1 Tokens + primitives | 1 |
| 2 Shell | 1.5 |
| 3 Screens (3.1–3.10) | 10.5 |
| 4 Polish | 1 |
| 5 QA + release | 1.5 |
| **Total (one developer)** | **16** |
| 6 Farsi + RTL (optional) | +2 |

Milestones: after Phase 2 + 3.1–3.4 (about 8 days) the browse → product → cart loop already
looks like the app and can go to prod; the rest ships screen by screen.

---

## 8. File plan (new / changed under `apps/web/src`)

```
app/
  layout.tsx                      Inter 400–900, viewport, data-shell script, ShellProvider, tab bar
  manifest.ts                     PWA manifest
  page.tsx                        HomeMobile (shell) | CategoryNav (md+)
  (shop)/layout.tsx               StackHeader on non-tab routes
  (shop)/catalog/page.tsx         tiles
  (shop)/catalog/[categoryId]/page.tsx
  (shop)/catalog/list/page.tsx
  (shop)/favorites/page.tsx
  (shop)/chat/page.tsx
  (shop)/settings/page.tsx
  (shop)/profile/edit/page.tsx
  (shop)/profile/addresses/page.tsx
  (shop)/checkout/page.tsx        redirect → first incomplete step
  (shop)/checkout/address|delivery|confirm/page.tsx
components/shell/                 ShellProvider, BottomTabBar, StackHeader, ScreenTitle, BottomSheet,
                                  LanguageSheet, CurrencySheet, SelectorPill, QuickTile, SortPills,
                                  ShellToast, Stepper, EmptyState, IonIcon
components/catalog/               ProductCard (unified), ProductCardSkeleton, CategoryTile, FiltersSheet
components/home/HomeMobile.tsx
components/product/Gallery.tsx, TierChips.tsx, ProductFooter.tsx
components/cart/CartRow.tsx, CartFooter.tsx
lib/search.ts, lib/pricing.ts, lib/categoryIcon.ts, lib/socket.ts
store/favorites.ts, store/search.ts, store/shell.ts, store/checkout.ts
```

Removed when their desktop replacements land: `components/catalog/CatalogBrowser.tsx`
(after 3.2), the in‑cart sticker / square‑image card markup (after Phase 2).

---

## 9. Risks and how the plan handles them

- **Hydration flash between desktop and mobile shells** — `data-shell` is set before paint by
  the inline script; only Home switches React trees, and it renders a skeleton until mounted.
- **Design drift between the two apps** — tokens are named by role on both sides and the
  table in §3.1 is the single mapping; a sweep script (`scripts/sweep-shell.js`, modelled on
  the mobile sweeps) fails the build on raw hex, `cream/NN` opacities and lucide imports inside
  `components/shell` and `components/catalog`.
- **iOS Safari viewport quirks** — `100dvh`, `viewport-fit=cover`, safe‑area padding on tab
  bar and footers, `visualViewport` listener for the keyboard; tested on a real device in
  Phase 5.
- **Unpushed header branch conflicts** — rebased first in Phase 0 so the shell is built on
  the auth/cart fixes rather than around them.
- **Shell spawn failures on the dev box** — long commands go through the node `run.js`
  runner; no `npm ci` without `--ignore-scripts` (memory `zarify-b2b-shop-delivery`).
