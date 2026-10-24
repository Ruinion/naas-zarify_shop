# naas-zarify.shop — search visibility and analytics

What the storefront does for search engines and Yandex Metrica, and what the
owner or the marketing team still has to do by hand in Yandex and Google.

## In the code (apps/web)

| What | Where | Notes |
|---|---|---|
| Yandex Metrica, counter **113765910** | `lib/analytics.ts`, `components/analytics/*` | Loads only after the visitor taps **Разрешить** in the cookie banner (152-ФЗ). The answer can be changed in **Настройки** (`/settings`). Webvisor, click map, external-link tracking and accurate bounce are on, as in the snippet from the Metrica settings page. A new page view is sent on every client-side navigation. |
| E-commerce (`dataLayer`) | `lib/analytics.ts` | `detail` on a product page, `add` / `remove` in the cart, `purchase` when an order is placed. Everything is in **roubles**: catalog prices (yuan) are converted at the shop's live rate, and orders are already roubles. Products are identified by SKU. |
| Goals | `reachGoal` in `lib/analytics.ts` | `sign_up` (account created), `order_created` (order placed). |
| Privacy in Webvisor | `AppShell`, `Header`, `MobileMenu` | Account, cart, checkout, orders, chat, sign-in and sign-up screens, plus the buyer's name in the header and menu, are recorded masked (`ym-hide-content`). |
| robots.txt | `app/robots.txt/route.ts` | Closes the private screens and search results. `Clean-param` for utm/yclid/gclid tags. Points to the sitemap. |
| sitemap.xml | `app/sitemap.ts` | Home, catalog, every category, subcategory and type with products, every listed product, and the legal pages. It is built from the API on request, so new products appear without a deploy. |
| Titles, descriptions, canonical URLs | `app/layout.tsx`, `catalog/**/layout.tsx`, `catalog/list/page.tsx`, `product/[id]/layout.tsx` | All in Russian, all server-rendered. Product: "<name> — купить оптом \| Naas-Zarify". Category list: "<name> — купить оптом \| Naas-Zarify". |
| Structured data (schema.org) | `lib/structuredData.ts` | `Organization` + `WebSite` on every page. `Product` with an `Offer` in roubles, minimum lot and availability, plus `BreadcrumbList`, on product pages. **No `aggregateRating`** on purpose: the shown score blends in a shop baseline, and search engines penalise ratings that are not purely buyers'. |
| Link previews (Telegram, VK, WhatsApp) | Open Graph in the layouts, `app/og-image/route.tsx` | A product shows its first photo. Other pages show the brand card. |
| Real 404s | `app/not-found.tsx`, product layout | A deleted product answers 404, so search engines drop it instead of keeping an empty page. |
| `<html lang="ru">` | `app/layout.tsx` | The server markup was `lang="en"` although the default content is Russian. |

Yandex Webmaster ownership: `public/yandex_4beeae182059df92.html` plus the `yandex-verification` meta tag.

Build-time switches (the Dockerfile and `deploy-prod.yml` set them; `.env.example` documents them):
`NEXT_PUBLIC_YANDEX_METRIKA_ID`, `NEXT_PUBLIC_SITE_URL`, `NEXT_PUBLIC_YANDEX_VERIFICATION`,
`NEXT_PUBLIC_GOOGLE_SITE_VERIFICATION`. At runtime the web container reads the catalog over the
internal network (`API_INTERNAL_URL=http://api:3000` in `deploy/prod/compose.yml`).

## To do by hand (owner / marketing)

### 1. Yandex Metrica — counter settings

- [ ] **Настройки → Электронная коммерция**: switch it on with the container name `dataLayer`. Without this the e-commerce reports stay empty.
- [ ] **Цели → Добавить цель → JavaScript-событие**: create two goals with the identifiers `sign_up` and `order_created`.
- [ ] **Настройки → Вебвизор**: turn **"Записывать все поля"** off, so every form field is masked in recordings. The private screens are already masked in code; this setting also covers the public ones, such as the search box.
- [ ] **Фильтры**: tick "Не учитывать мои визиты", and add the office IP if there is a fixed one.
- [ ] Do **not** use Metrica audiences for ads (Yandex Direct retargeting, look-alikes) before the privacy policy says so. Today §5.5 says data is not passed on for advertising.

### 2. Yandex Webmaster (webmaster.yandex.ru)

- [x] Add `https://naas-zarify.shop` (verification code `4beeae182059df92`).
- [ ] Prove ownership: after the deploy, press **Проверить** in Webmaster. Both methods are in place: the HTML file `apps/web/public/yandex_4beeae182059df92.html` and the `yandex-verification` meta tag (default in `deploy-prod.yml`; the variable `YANDEX_VERIFICATION` overrides it). Keep the file even after the site is confirmed, because Yandex re-checks it from time to time.
- [ ] **Индексирование → Файлы Sitemap**: add `https://naas-zarify.shop/sitemap.xml`.
- [ ] **Настройки → Привязка к Яндекс Метрике**: link counter 113765910.
- [ ] **Информация о сайте → Регион**: set Россия (Москва), plus Беларусь if you sell there.
- [ ] **Инструменты → Проверка ответа сервера**: check one product URL. It should show 200 and the product title.
- [ ] **Индексирование → Переобход страниц**: send the home page, the catalog and the main categories.

### 3. Google Search Console (search.google.com/search-console)

- [ ] Add a URL-prefix property `https://naas-zarify.shop/`. Use the HTML-tag method: its `content` goes into the GitHub variable `GOOGLE_SITE_VERIFICATION`, then redeploy.
- [ ] Submit `https://naas-zarify.shop/sitemap.xml`.

### 4. Outside the site

- [ ] An organisation card in **Яндекс Бизнес** and **2GIS**, but only with a public address or showroom. Don't list a home address.
- [ ] Put the site link in the RuStore listing, the Telegram channel and VK. Link previews now show the brand card or the product photo.
- [ ] Use utm tags on every campaign link. robots.txt tells Yandex to ignore them, so tagged links don't create duplicates.

### 5. Legal

- [ ] The privacy policy (edition of 24 October 2026) now describes Metrica: §4.7, §6.1, §10. Have it reviewed with the rest of the legal documents.
- [ ] The Roskomnadzor operator notification, still open, should list the analytics purpose too.

## Known limits and next steps

- **The pages render in the browser.** Crawlers get the right title, description, image and structured data from the server, but the visible text of product and catalog pages appears only after JavaScript runs. Yandex runs JavaScript for many sites, but less reliably than Google. Server-rendering the product and category content is the next big SEO step.
- **No language in the URL.** The language is a per-browser setting, so there are no `hreflang` alternates. Search engines see the Russian catalog only.
- **A product feed (YML)** for Yandex Webmaster "Товары и цены" and Yandex Direct product ads would show products in Yandex's shopping results. It needs a decision on how to present wholesale lots and prices.
- **Copy.** Unique Russian descriptions for categories and products are the main content lever. Titles and descriptions are generated from catalog names (`lib/site.ts` and the layouts), so better names give better snippets.
