import type { AppLanguage } from '@/lib/i18n';

/**
 * Localized currency display names, keyed by ISO 4217 code.
 *
 * WHY A BUNDLED TABLE AND NOT `Intl.DisplayNames`
 * -----------------------------------------------
 * `Intl.DisplayNames(locale, { type: 'currency' })` would localize every code
 * for free, but it cannot be relied on here:
 *   - Hermes is built with `HERMES_ENABLE_INTL` on both platforms, yet the
 *     runtime is downloaded at build time and nothing in the tree exposes a
 *     `DisplayNames` constructor, so its presence is unverifiable.
 *   - Where it does exist it is backed by android.icu / Foundation, whose
 *     CLDR data varies by OS version and OEM — fa/tr coverage is not a
 *     given, and two devices could label the same row differently.
 *   - Jest cannot settle either question: jest-expo runs on full-ICU Node,
 *     so a test would report support unconditionally.
 * A bundled table is deterministic, identical on every device, works offline
 * and is unit-testable. Names come from the app, never from the server.
 *
 * THE SERVER NAME IS RUSSIAN
 * --------------------------
 * `/currency/cbr` forwards the Central Bank of Russia feed's `<Name>`, which
 * is Russian whatever the UI language is. `currencyName()` below therefore
 * only ever shows it in the Russian UI; every other language degrades to the
 * bare ISO code, so Russian can never reach a non-Russian session.
 */

/**
 * One row: the same currency in every UI language, in the order of
 * `NAME_INDEX` below. Extend BOTH when the app gains a language.
 */
type LocalizedCurrencyName = readonly [en: string, ru: string, tr: string, fa: string];

/**
 * Column per UI language. Typed against `AppLanguage`, so adding a language to
 * the app fails to compile here until this map is widened. Widening the tuple
 * above is the manual half: do it first, and every row then fails to compile
 * until it carries the new column. The table-wide test in
 * `__tests__/lib/currencyNames.test.ts` is what actually guards the rows.
 */
const NAME_INDEX: Record<AppLanguage, number> = { en: 0, ru: 1, tr: 2, fa: 3 };

/**
 * Best-effort coverage of the CBR feed, plus the payable four. The feed's
 * exact code set is not pinned anywhere in this repo and CBR widens it over
 * time, so treat this table as incomplete by design: a code missing here is
 * not a crash, it degrades to the ISO code through `currencyName()`. Add rows
 * as gaps are reported.
 */
export const CURRENCY_NAMES: Record<string, LocalizedCurrencyName> = {
  // ─── Payable ───
  RUB: ['Russian Ruble', 'Российский рубль', 'Rus rublesi', 'روبل روسیه'],
  USD: ['US Dollar', 'Доллар США', 'ABD doları', 'دلار آمریکا'],
  CNY: ['Chinese Yuan', 'Китайский юань', 'Çin yuanı', 'یوان چین'],
  TRY: ['Turkish Lira', 'Турецкая лира', 'Türk lirası', 'لیر ترکیه'],

  // ─── Europe ───
  EUR: ['Euro', 'Евро', 'Euro', 'یورو'],
  GBP: ['Pound Sterling', 'Фунт стерлингов', 'İngiliz sterlini', 'پوند استرلینگ'],
  CHF: ['Swiss Franc', 'Швейцарский франк', 'İsviçre frangı', 'فرانک سوئیس'],
  SEK: ['Swedish Krona', 'Шведская крона', 'İsveç kronu', 'کرون سوئد'],
  NOK: ['Norwegian Krone', 'Норвежская крона', 'Norveç kronu', 'کرون نروژ'],
  DKK: ['Danish Krone', 'Датская крона', 'Danimarka kronu', 'کرون دانمارک'],
  ISK: ['Icelandic Krona', 'Исландская крона', 'İzlanda kronu', 'کرون ایسلند'],
  PLN: ['Polish Zloty', 'Польский злотый', 'Polonya zlotisi', 'زلوتی لهستان'],
  CZK: ['Czech Koruna', 'Чешская крона', 'Çek korunası', 'کرون چک'],
  HUF: ['Hungarian Forint', 'Венгерский форинт', 'Macar forinti', 'فورینت مجارستان'],
  RON: ['Romanian Leu', 'Румынский лей', 'Romen leyi', 'لئوی رومانی'],
  BGN: ['Bulgarian Lev', 'Болгарский лев', 'Bulgar levası', 'لو بلغارستان'],
  RSD: ['Serbian Dinar', 'Сербский динар', 'Sırp dinarı', 'دینار صربستان'],
  MDL: ['Moldovan Leu', 'Молдавский лей', 'Moldova leyi', 'لئوی مولداوی'],
  UAH: ['Ukrainian Hryvnia', 'Украинская гривна', 'Ukrayna grivnası', 'هریونیای اوکراین'],
  BYN: ['Belarusian Ruble', 'Белорусский рубль', 'Belarus rublesi', 'روبل بلاروس'],

  // ─── CIS / Caucasus / Central Asia ───
  KZT: ['Kazakhstani Tenge', 'Казахстанский тенге', 'Kazakistan tengesi', 'تنگه قزاقستان'],
  UZS: ['Uzbekistani Sum', 'Узбекский сум', 'Özbekistan somu', 'سوم ازبکستان'],
  KGS: ['Kyrgyzstani Som', 'Киргизский сом', 'Kırgızistan somu', 'سوم قرقیزستان'],
  TJS: ['Tajikistani Somoni', 'Таджикский сомони', 'Tacikistan somonisi', 'سامانی تاجیکستان'],
  TMT: ['Turkmenistani Manat', 'Туркменский манат', 'Türkmenistan manatı', 'منات ترکمنستان'],
  AZN: ['Azerbaijani Manat', 'Азербайджанский манат', 'Azerbaycan manatı', 'منات آذربایجان'],
  AMD: ['Armenian Dram', 'Армянский драм', 'Ermenistan dramı', 'درام ارمنستان'],
  GEL: ['Georgian Lari', 'Грузинский лари', 'Gürcistan larisi', 'لاری گرجستان'],

  // ─── Middle East ───
  AED: ['UAE Dirham', 'Дирхам ОАЭ', 'BAE dirhemi', 'درهم امارات'],
  SAR: ['Saudi Riyal', 'Саудовский риял', 'Suudi Arabistan riyali', 'ریال عربستان'],
  QAR: ['Qatari Riyal', 'Катарский риал', 'Katar riyali', 'ریال قطر'],
  KWD: ['Kuwaiti Dinar', 'Кувейтский динар', 'Kuveyt dinarı', 'دینار کویت'],
  BHD: ['Bahraini Dinar', 'Бахрейнский динар', 'Bahreyn dinarı', 'دینار بحرین'],
  OMR: ['Omani Rial', 'Оманский риал', 'Umman riyali', 'ریال عمان'],
  JOD: ['Jordanian Dinar', 'Иорданский динар', 'Ürdün dinarı', 'دینار اردن'],
  ILS: ['Israeli Shekel', 'Израильский шекель', 'İsrail şekeli', 'شکل اسرائیل'],
  IQD: ['Iraqi Dinar', 'Иракский динар', 'Irak dinarı', 'دینار عراق'],
  IRR: ['Iranian Rial', 'Иранский риал', 'İran riyali', 'ریال ایران'],
  LBP: ['Lebanese Pound', 'Ливанский фунт', 'Lübnan lirası', 'پوند لبنان'],
  YER: ['Yemeni Rial', 'Йеменский риал', 'Yemen riyali', 'ریال یمن'],

  // ─── Africa ───
  EGP: ['Egyptian Pound', 'Египетский фунт', 'Mısır lirası', 'پوند مصر'],
  MAD: ['Moroccan Dirham', 'Марокканский дирхам', 'Fas dirhemi', 'درهم مراکش'],
  DZD: ['Algerian Dinar', 'Алжирский динар', 'Cezayir dinarı', 'دینار الجزایر'],
  TND: ['Tunisian Dinar', 'Тунисский динар', 'Tunus dinarı', 'دینار تونس'],
  LYD: ['Libyan Dinar', 'Ливийский динар', 'Libya dinarı', 'دینار لیبی'],
  ETB: ['Ethiopian Birr', 'Эфиопский быр', 'Etiyopya birri', 'بیر اتیوپی'],
  KES: ['Kenyan Shilling', 'Кенийский шиллинг', 'Kenya şilini', 'شیلینگ کنیا'],
  NGN: ['Nigerian Naira', 'Нигерийская найра', 'Nijerya nairası', 'نایرای نیجریه'],
  ZAR: ['South African Rand', 'Южноафриканский рэнд', 'Güney Afrika randı', 'راند آفریقای جنوبی'],

  // ─── Asia / Pacific ───
  JPY: ['Japanese Yen', 'Японская иена', 'Japon yeni', 'ین ژاپن'],
  KRW: ['South Korean Won', 'Южнокорейская вона', 'Güney Kore wonu', 'وون کره جنوبی'],
  HKD: ['Hong Kong Dollar', 'Гонконгский доллар', 'Hong Kong doları', 'دلار هنگ‌کنگ'],
  TWD: ['New Taiwan Dollar', 'Новый тайваньский доллар', 'Yeni Tayvan doları', 'دلار تایوان'],
  SGD: ['Singapore Dollar', 'Сингапурский доллар', 'Singapur doları', 'دلار سنگاپور'],
  BND: ['Brunei Dollar', 'Брунейский доллар', 'Brunei doları', 'دلار برونئی'],
  MYR: ['Malaysian Ringgit', 'Малайзийский ринггит', 'Malezya ringgiti', 'رینگیت مالزی'],
  IDR: ['Indonesian Rupiah', 'Индонезийская рупия', 'Endonezya rupiahı', 'روپیه اندونزی'],
  PHP: ['Philippine Peso', 'Филиппинское песо', 'Filipin pesosu', 'پزوی فیلیپین'],
  THB: ['Thai Baht', 'Таиландский бат', 'Tayland bahtı', 'بات تایلند'],
  VND: ['Vietnamese Dong', 'Вьетнамский донг', 'Vietnam dongu', 'دونگ ویتنام'],
  KHR: ['Cambodian Riel', 'Камбоджийский риель', 'Kamboçya rieli', 'ریل کامبوج'],
  LAK: ['Lao Kip', 'Лаосский кип', 'Laos kipi', 'کیپ لائوس'],
  MMK: ['Myanmar Kyat', 'Мьянманский кьят', 'Myanmar kyatı', 'چات میانمار'],
  MNT: ['Mongolian Tugrik', 'Монгольский тугрик', 'Moğolistan tugriki', 'توگریک مغولستان'],
  INR: ['Indian Rupee', 'Индийская рупия', 'Hindistan rupisi', 'روپیه هند'],
  PKR: ['Pakistani Rupee', 'Пакистанская рупия', 'Pakistan rupisi', 'روپیه پاکستان'],
  BDT: ['Bangladeshi Taka', 'Бангладешская така', 'Bangladeş takası', 'تاکای بنگلادش'],
  LKR: ['Sri Lankan Rupee', 'Шри-ланкийская рупия', 'Sri Lanka rupisi', 'روپیه سری‌لانکا'],
  NPR: ['Nepalese Rupee', 'Непальская рупия', 'Nepal rupisi', 'روپیه نپال'],
  AFN: ['Afghan Afghani', 'Афганский афгани', 'Afgan afganisi', 'افغانی افغانستان'],
  AUD: ['Australian Dollar', 'Австралийский доллар', 'Avustralya doları', 'دلار استرالیا'],
  NZD: ['New Zealand Dollar', 'Новозеландский доллар', 'Yeni Zelanda doları', 'دلار نیوزیلند'],

  // ─── Americas ───
  CAD: ['Canadian Dollar', 'Канадский доллар', 'Kanada doları', 'دلار کانادا'],
  MXN: ['Mexican Peso', 'Мексиканское песо', 'Meksika pesosu', 'پزوی مکزیک'],
  BRL: ['Brazilian Real', 'Бразильский реал', 'Brezilya reali', 'رئال برزیل'],
  ARS: ['Argentine Peso', 'Аргентинское песо', 'Arjantin pesosu', 'پزوی آرژانتین'],
  CLP: ['Chilean Peso', 'Чилийское песо', 'Şili pesosu', 'پزوی شیلی'],
  COP: ['Colombian Peso', 'Колумбийское песо', 'Kolombiya pesosu', 'پزوی کلمبیا'],
  PEN: ['Peruvian Sol', 'Перуанский соль', 'Peru solü', 'سول پرو'],
  CUP: ['Cuban Peso', 'Кубинское песо', 'Küba pesosu', 'پزوی کوبا'],
};

/**
 * Display name for `code` in `lang`.
 *
 * Pure and hook-free so it can be unit-tested directly, and cheap enough
 * (one object lookup) to call per row without memoisation.
 *
 * Resolution order:
 *   1. the table row for this language;
 *   2. the row's English name, when a language column is somehow empty;
 *   3. `fallback` — the server's CBR name, which is ALWAYS RUSSIAN, so it is
 *      only reachable from the Russian UI, and only for a code the table does
 *      not know;
 *   4. the ISO code itself.
 *
 * @param code ISO 4217 code, e.g. 'TRY' (case and padding tolerant).
 * @param lang UI language; a regional tag such as 'en-US' is accepted.
 * @param fallback Optional server-supplied name, used only per step 3.
 */
export function currencyName(code: string, lang: string, fallback?: string): string {
  const normalizedCode = (code ?? '').trim().toUpperCase();
  // A regional tag ('en-US') and an unsupported language both resolve the
  // same way the selector does: base code, else English — never Russian.
  const base = (lang ?? '').split('-')[0].toLowerCase();
  // An index signature hides the miss, so the optional type is spelled out.
  const row: LocalizedCurrencyName | undefined = CURRENCY_NAMES[normalizedCode];

  if (row) {
    const index = base in NAME_INDEX ? NAME_INDEX[base as AppLanguage] : NAME_INDEX.en;
    return row[index] || row[NAME_INDEX.en];
  }

  // The server name is Russian, so it may only surface in the Russian UI.
  // Everywhere else the bare code is the honest answer: the row already
  // carries a flag and a symbol, so it degrades cleanly and no Cyrillic can
  // reach a Farsi, Turkish or English session.
  const serverName = base === 'ru' ? (fallback ?? '').trim() : '';
  return serverName || normalizedCode;
}
