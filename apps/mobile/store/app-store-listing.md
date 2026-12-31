# App Store listing — Naas-Zarify

Texts and answers for App Store Connect. Limits are Apple's as of 2026-12-30
(name and subtitle 30 characters, keywords 100 **bytes**, promotional text 170,
description 4000, review notes 4000 bytes). Checked against the app's code on
the same date; if the app starts or stops collecting something, change the
privacy answers here and the privacy policy together.

## Identity

| Field | Value |
|---|---|
| Bundle ID (permanent) | `com.zarify.shop` |
| SKU (internal, any text) | `naas-zarify-ios` |
| Name | `Naas-Zarify` |
| Primary language | Russian; add English (U.S.). Turkish is possible later. Apple has no Persian store page; the app itself still speaks Persian |
| Category | Shopping; secondary: Business |
| Price | Free, no in-app purchases |
| Copyright | `2026 ИП Ашрафи Ахмад Зариф` |
| Privacy policy URL | https://naas-zarify.shop/privacy |
| Support URL | https://naas-zarify.shop/legal |
| Marketing URL | leave empty: the shop opens on a sign-in page |
| Icon | taken from the build (`assets/icon.png`), nothing to upload |

## Subtitle (≤ 30 characters)

- ru: `Оптовые закупки для бизнеса`
- en: `Wholesale fashion sourcing`

## Promotional text (≤ 170 characters, editable without a review)

- ru: `Одежда, обувь и аксессуары оптом: цена за единицу снижается с размером партии, доставка рассчитывается в корзине, менеджер отвечает в чате.`
- en: `Clothing, footwear and accessories in bulk: unit prices drop with lot size, delivery is estimated in the cart, and a manager answers in chat.`

## Keywords (≤ 100 bytes; a Cyrillic letter is 2 bytes)

- ru: `опт,оптом,одежда,обувь,закупки,поставщик,аксессуары`
- en: `wholesale,bulk,clothing,footwear,supplier,b2b,shoes,accessories,apparel,textile,retail,stock`

## Description (≤ 4000 characters)

### ru

Naas-Zarify — оптовый магазин одежды, обуви и аксессуаров для тех, кто закупает товар партиями: магазинов, предпринимателей и компаний.

Что умеет приложение:
• Каталог по категориям с фильтрами, поиском и избранным.
• Оптовые цены: чем больше партия, тем ниже цена за единицу. Минимальная партия и шаг указаны у каждого товара.
• Цены в рублях с пересчётом в доллары, юани и лиры.
• Корзина с весом и объёмом партии и расчётом доставки: автомобиль, железная дорога, авиа.
• Заказы: статусы, история и оплата.
• Чат с менеджером прямо в приложении.
• Интерфейс на русском, английском, турецком, персидском и испанском языках.

Как начать: выберите страну (Россия, Беларусь, Турция, Афганистан или Китай) и тип учётной записи, заполните данные и сфотографируйте свой магазин. Менеджер проверит заявку, после чего откроются каталог и цены.

Вопросы и помощь: zashrafi@bk.ru

### en

Naas-Zarify is a wholesale store of clothing, footwear and accessories for people who buy in lots: shops, sole proprietors and companies.

What the app does:
• Catalog by category with filters, search and favourites.
• Wholesale prices: the bigger the lot, the lower the unit price. Minimum lot and step are shown on every product.
• Prices in roubles, converted to US dollars, yuan and lira.
• Cart with the lot's weight and volume and a delivery estimate: road, rail, air.
• Orders: statuses, history and payment.
• Chat with a manager inside the app.
• Interface in Russian, English, Turkish, Persian and Spanish.

Getting started: choose your country (Russia, Belarus, Turkey, Afghanistan or China) and account type, fill in your details and photograph your shop. A manager reviews the application, and then the catalog and prices open.

Help: zashrafi@bk.ru

## Screenshots

- Required: at least one for "iPhone with Dynamic Island (medium display)",
  1179×2556 or 1206×2622 px portrait. Better to supply the large display too:
  1260×2736, 1290×2796 or 1320×2868. PNG or JPEG without transparency, up to 10
  per size. No iPad set: the app is iPhone-only.
- GitHub Actions → "Mobile test (iOS simulator)" → `target` = `production` takes
  them from the live shop in both sizes, in Russian: 1 Home, 2 Catalog, 3 Product,
  4 Cart, 5 Orders, 6 Chat (7 Profile is for checking only). It signs in with the
  secrets `DEMO_BUYER_EMAIL` and `DEMO_BUYER_PASSWORD`; give that buyer an order,
  or leave picture 5 out. The files are in the run's artifacts
  `ios-simulator-medium` and `ios-simulator-large`, as JPEG. Look through them
  before uploading.
- Or take them on an iPhone from the TestFlight build.
- **Do not reuse the Android screenshots**: another platform's status bar is a
  rejection under 2.3.10. The Android screenshot workflow does not help either:
  it shoots guest screens, and since the login gate a guest sees only sign-in.

## App Review information

Sign-in required: **yes**. Put the demo buyer's email and password into the
form in App Store Connect, never into this file. The account must be a real
buyer in production, already **approved** in the admin panel, with an address
and one or two orders, one of them waiting for payment. Make a **second**
approved account with no orders for the deletion test (an account with an order
in progress refuses deletion) and add its login to the notes, in App Store
Connect only. Keep both approved and the API up until the review is over.

Notes (paste; ≤ 4000 bytes):

> Naas-Zarify is a wholesale store. Buyers order clothing, footwear and
> accessories in lots; the goods are physical and delivered by road, rail or air.
>
> WHY SIGN-IN IS REQUIRED. Prices, minimum lots and delivery terms are offered
> only to approved wholesale buyers and depend on the buyer's country, so the
> catalog opens after sign-in. Please use the demo account provided: it is
> already approved.
>
> WHO CAN REGISTER. The app is for the general public of wholesale buyers, not
> for one company or its staff: any shop, sole proprietor, company or individual
> reseller in Russia, Belarus, Turkey, Afghanistan or China can apply in the app
> for free. A manager reviews each application by hand, so a new account cannot
> sign in at once.
>
> CAMERA. Registration asks for 2 to 5 photos of the applicant's shop, taken with
> the camera; a manager uses them to approve the account. PHOTO LIBRARY is used
> only for an optional profile picture. FACE ID is an optional way to sign in.
>
> PAYMENTS. Orders are for physical goods used outside the app and are paid by
> bank transfer or on a bank's page (guideline 3.1.3(e)). Nothing digital is sold.
>
> ACCOUNT DELETION. Profile > Settings > Delete account. To try it, please use the
> second account: [login and password of the second demo buyer]. An applicant who
> is not approved yet, or was rejected, can delete everything too: the button
> "Cancel registration" is on the screen shown after registering, and in the
> message shown when they try to sign in.
>
> CHAT connects a buyer with the store's managers only. Buyers cannot see or
> message each other.

## App Privacy (nutrition label)

"Do you or your third-party partners collect data from this app?" — **Yes**.
Every type below: purpose **App Functionality**, **linked** to the user, **not**
used for tracking. There are no ads, analytics or crash-report SDKs in the app,
so no App Tracking Transparency prompt.

| Apple's data type | What it is here |
|---|---|
| Name | Personal registration, optional in the profile |
| Email Address, Phone Number | Registration |
| Physical Address | Delivery addresses |
| Photos or Videos | Shop photos at registration, optional profile picture |
| Customer Support | Chat with the manager |
| Purchase History | Orders and their payments |
| User ID | Account id |
| Other Data Types | Company name, tax number (ИНН/УНП), registered address |

Not collected: card data (typed on the bank's page), device location (an address
is typed or picked from suggestions), contacts, advertising ID, browsing history.

## Age rating questionnaire

Every content question: **None / No**. Capabilities:

| Question | Answer |
|---|---|
| Unrestricted web access | No: only the shop's own links open |
| User-generated content | No |
| Messaging and chat | No. Apple defines it as users communicating **with one another**; here a buyer writes only to the shop. Change to Yes if App Review asks |
| Advertising | No (banners promote the shop's own goods) |
| Gambling, contests, loot boxes | No |

## Other forms

| Form | Answer |
|---|---|
| Export compliance | Answered in the build (`ITSAppUsesNonExemptEncryption = false`: HTTPS only) |
| Content rights | Shows third-party content (product photos and brands): confirm you hold the rights |
| Digital Services Act | Apple asks for a trader status even without EU sales. Selling through the app makes you a trader in the EU: either fill in the contacts Apple will publish, or leave the EU out of the availability |
| Availability | Russia, Belarus, Turkey, Afghanistan first; add countries later |
| China mainland | Leave off for now: Apple hides apps there without a Chinese ICP filing number. Buyers with a mainland Apple Account will not see the app |

## What's New

Not shown for the first version. Later: same text as in the other stores, without
naming them.
