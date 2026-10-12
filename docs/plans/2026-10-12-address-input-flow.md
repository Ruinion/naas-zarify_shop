# Saved-address input flow: provider choice and design

Date: 2026-10-12. Status: implemented (API + web), shipped with this document.

## Why

The saved-address form (Profile → Addresses → New address, and the checkout
address step) was map-first: the buyer had to click a Yandex map, wait for the
reverse geocoder and only then could save. A warehouse or shop owner knows the
postal address; the pin is a bonus for the driver, not the input. The owner
asked for an address-first flow where the map point is optional and the
address is standardised by an external service, and for a provider
comparison with the free limits.

## Providers compared (official tariff pages, read 2026-10-12)

| | DaData Suggestions | DaData Clean | Yandex Geosuggest | Yandex Geocoder / JS API |
|---|---|---|---|---|
| Free | 10,000 requests a day, shared by every suggestion type on the key (the company lookup at sign-up already uses it); the free plan asks for the DaData logo next to the field | none | none for a shop | JS API: 500 a day under the free-use conditions, which do not cover a commercial site |
| Paid | 14,000 / 28,000 / 56,000 ₽ a year for 50k / 100k / 200k+ requests a day, one year minimum | 20 kopecks an address, pay as you go | from 10,000 a day with the extended licence, 208,800 ₽ a year | Geocoder from 1,000 a day, 226,200 ₽ a year |
| Where | Russia to the flat, Belarus / Kazakhstan / Uzbekistan to the house, Turkey and the rest of the world to the city | Russia only, server side, 20 requests a second | world | world |
| Gives | the standardised address split into fields, postal code, FIAS codes, coordinates (on the one-address lookup) | corrected free text with quality codes | text suggestions | coordinates |
| Cost per typed address | 10–30 suggestion calls (one per keystroke after the debounce) plus one lookup | one call | 10–30 calls | one call |

## Decision

**DaData Suggestions, called from the API** (`GET /addresses/suggest` and
`GET /addresses/resolve`), with the key the company lookup already has
(`DADATA_API_KEY`, GitHub `production` secret).

- Clean is not bought: the suggestion a buyer picks is already the
  standardised address, split into fields with the postal code and the
  coordinates. Clean only adds Russia-only correction of free text that we
  never accept unverified anyway.
- The Yandex JS map stays for the optional pin only; the Yandex Geosuggest
  key is no longer built into the web bundle (the mobile app still calls
  Geosuggest directly, see follow-ups).
- Quota: every suggest and resolve answer is cached in Redis (24 h / 7 d) and
  each user gets 120 lookups a minute. At roughly 20 calls a typed address the
  free 10,000 a day covers 400–500 new addresses a day on top of sign-ups.
  The paid 50k plan is the next step when the daily counter on dadata.ru
  nears the limit; the API logs `Address suggestions unavailable … HTTP 429`
  and the form degrades to manual entry, nothing breaks.

## The flow

1. Label (the name of the warehouse or shop) and the country as a segmented
   control (Russia / Belarus / Turkey), like the app's form.
2. **Find address**: a combobox over the API's suggestions. Typing three or
   more characters asks the API after a 300 ms pause; picking a suggestion
   fills city, street, building, office and postal code, then the
   one-address lookup adds the coordinates. The line under the field says
   "Standardised address", or that only the street / only the city was
   recognised, or that suggestions are unavailable and the fields are to be
   filled by hand.
3. The fields stay editable. Editing the city, street or building drops a
   suggestion's coordinates (they no longer match); a point pinned on the
   map is kept.
4. **Point on the map (optional)**, hidden when the build has no Yandex JS
   key: opens the picker centred on the current point; the pin can be
   confirmed even when the reverse geocoder has nothing to say; on an empty
   form the pin also fills the address from the map.
5. Save sends the text fields plus `latitude` / `longitude` (`null` = none).
   The API falls back to its Nominatim geocoding only for addresses saved
   without a point, so the admin map link keeps working for manual entries.

Both storefront shells use the one form: the phone pages (`/profile/addresses`,
`/checkout/address`) and the desktop profile and checkout cards.

## Follow-ups

- Mobile app: done the same day. `AddressAutocomplete` asks
  `GET /addresses/suggest` / `resolve` (src/lib/addressSuggest.ts) and
  `EXPO_PUBLIC_YANDEX_SUGGEST_KEY` is gone. The one-address lookup only
  fills gaps (`mergeResolvedAddress` in shared-types): a live check showed it
  can answer with less than the list entry (no postal code, street-level
  point).
- GitHub `production` environment: the `YANDEX_SUGGEST_KEY` variable is no
  longer read by any build and can be deleted.
- A `comment` column on addresses for the driver (gate, opening hours): the
  old form collected a comment that was never saved; the field is gone until
  the API stores it.
- Watch the DaData daily counter (dadata.ru → profile) during the first weeks.
