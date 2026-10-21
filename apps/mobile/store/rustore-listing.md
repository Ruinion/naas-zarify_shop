# RuStore listing — Naas-Zarify

Texts and answers for the app card in RuStore Console (limits from
rustore.ru/help/developers/publishing-and-verifying-apps/app-publication,
checked 2026-10-12). Paste them as they are or edit the wording; keep the
limits.

## Identity

| Field | Value |
|---|---|
| Package name (permanent) | `com.zarify.shop` |
| App name (≤ 30) | `Naas-Zarify` |
| Type | Application (MAIN) |
| Category | Покупки (secondary: Бизнес) |
| Age rating | 0+ (business buyers; no restricted content) |
| Icon 512×512 | `apps/mobile/store/icon-512.png` (background filled to the edges) |
| Privacy policy | https://naas-zarify.shop/privacy (also in the app: login screen link, Profile → Политика конфиденциальности) |
| Other legal documents | https://naas-zarify.shop/legal — consent (/consent), terms of use (/terms), agency agreement (/offer); texts in `packages/shared-types/src/legal/` |
| Developer (publisher) | ИП Ашрафи Ахмад Зариф, ИНН 772433267315, ОГРНИП 324330000040410 |
| Developer contacts | email zashrafi@bk.ru, website https://naas-zarify.shop |
| Minimum Android | from the APK manifest (Expo SDK 56: Android 7.0, API 24) |

## Short description (≤ 80 characters)

- ru: `Оптовые закупки одежды, обуви и аксессуаров для бизнеса` (55)
- en: `Wholesale fashion sourcing for business buyers` (46)

## Full description (≤ 4000 characters; the first 2000 are shown unfolded)

### ru

Naas-Zarify — оптовый магазин одежды, обуви и аксессуаров для предпринимателей и компаний из России, Беларуси и Турции.

Что умеет приложение:
• Каталог по категориям с фильтрами, поиском и избранным.
• Оптовые цены с объёмными скидками: чем больше партия, тем ниже цена за единицу. Минимальная партия и шаг указаны у каждого товара.
• Цены в рублях с пересчётом в доллары, юани, лиры и евро по курсу ЦБ.
• Корзина с весом и объёмом партии и расчётом доставки: автомобиль, железная дорога, авиа.
• Адреса складов и магазинов с подсказками и стандартизацией; точка на карте для водителя — по желанию.
• Заказы: статусы, история, оплата банковским переводом с подтверждением менеджером.
• Чат с менеджером прямо в приложении.
• Интерфейс на русском, английском, турецком и персидском языках.

Покупателем может стать индивидуальный предприниматель или организация: при регистрации реквизиты подтягиваются из государственных реестров по ИНН (Россия) или УНП (Беларусь).

Вопросы и помощь: zashrafi@bk.ru, сайт https://naas-zarify.shop.

### en

Naas-Zarify is a wholesale store of clothing, footwear and accessories for sole proprietors and companies in Russia, Belarus and Turkey.

What the app does:
• Catalog by category with filters, search and favourites.
• Wholesale prices with volume tiers: the bigger the lot, the lower the unit price. Minimum lot and step are shown on every product.
• Prices in roubles, converted to USD, CNY, TRY and EUR at the Central Bank rate.
• Cart with the lot's weight and volume and a delivery estimate: road, rail, air.
• Warehouse and shop addresses with standardised suggestions; an optional map pin for the driver.
• Orders: statuses, history, payment by bank transfer confirmed by a manager.
• Chat with your manager inside the app.
• Interface in Russian, English, Turkish and Persian.

Buyers are businesses: at sign-up the company details are pulled from the state registers by tax number (INN for Russia, UNP for Belarus).

Help: zashrafi@bk.ru, https://naas-zarify.shop.

## What's new (first version)

- ru: `Первая версия приложения Naas-Zarify: каталог, оптовые цены, корзина с расчётом доставки, адреса, заказы и чат с менеджером.`
- en: `First release of Naas-Zarify: catalog, wholesale prices, cart with delivery estimate, addresses, orders and manager chat.`

## Screenshots (phone, ≥ 3, PNG/JPG, ≤ 3 MB each, ≤ 2160×3840)

Take them from the release APK on a phone (Settings → Developer → screenshot,
or `adb exec-out screencap -p > 1.png`) in Russian, with real catalog
content: 1 Home, 2 Catalog, 3 Product with volume tiers, 4 Cart, 5 Orders.
Save them to `apps/mobile/store/screenshots/` (not committed yet).

## Moderator comment (paste with every submission)

Rejection of 2026-10 (п. 5.1: policy missing / not in Russian / no data
categories, purposes, terms) was answered by putting the policy inside the app
before sign-in and rewriting it per purpose. The RuStore publisher (ИП Куликов,
ИНН 770771074343) is not the operator (ИП Ашрафи, ИНН 772433267315); the
documents name both (policy п. 1.2.1, terms п. 1.1). Paste:

> Политика конфиденциальности доступна в приложении без входа: на экране входа
> ссылка «Политика конфиденциальности» (также «Профиль» → «Правовая
> информация»), и на сайте https://naas-zarify.shop/privacy. В разделе 4
> политики для каждой цели указаны категории данных, основания и сроки
> обработки. Оператор персональных данных — ИП Ашрафи Ахмад Зариф
> (ИНН 772433267315); приложение публикует разработчик ИП Куликов А. В.
> (ИНН 770771074343) по поручению оператора (п. 1.2.1 политики).
> Регистрация доступна только ИП и организациям. Для проверки: «Регистрация» →
> «Россия» → ИНН 770771074343 → «Найти», затем любой e-mail, телефон и пароль.

## Data safety section (answers)

| Question | Answer |
|---|---|
| Does the app collect or share user data? | Yes, collects; does not share for advertising. |
| Personal data | Email, phone, name if given in the profile, company details (name, tax numbers, address; a sole proprietor's name). Purpose: account, orders under the agency agreement, legal obligations. Buyers are businesses only. |
| Delivery addresses, map point | Purpose: order delivery. |
| Orders, payments | Order history and bank-transfer details; no card data. |
| Messages | Chat with the manager. |
| Device / IDs | IP address and browser/device type (User-Agent) in rate-limit counters and server logs. No push token is sent to the server yet. |
| Encrypted in transit | Yes (HTTPS). |
| Deletion | In the app (Profile → Settings → Удаление аккаунта) and on the web at https://naas-zarify.shop/account/delete (also the page to give stores as the "account deletion URL"), or on request to the privacy contact (policy §9). Completed orders and a business's requisites on them are kept for accounting. |
| Third parties | Hosting (Selectel, RU), DaData (addresses, company registers), Yandex Maps (map pin on the website), Belarus MNS register (UNP only), carriers (delivery), banks (payments). |
| Ads SDKs / analytics SDKs | None. |
| In-app purchases | None (orders are paid by bank transfer outside the app). |

## Permissions the APK declares (as the Console will detect them)

INTERNET, ACCESS_NETWORK_STATE, VIBRATE, POST_NOTIFICATIONS,
RECEIVE_BOOT_COMPLETED (notification channels), USE_BIOMETRIC /
USE_FINGERPRINT (expo-local-authentication), plus what Expo modules add.
None of them is "sensitive" in RuStore's list; explain notifications as
"order status updates" if asked.
