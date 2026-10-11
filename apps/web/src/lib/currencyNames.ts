import type { Locale } from '@/lib/i18n';

/**
 * Localized currency display names, keyed by ISO 4217 code — the same table
 * as the app's src/lib/currencyNames.ts (minus the Persian column until the
 * storefront gains Farsi). The `/currency/cbr` feed's `<Name>` is Russian
 * whatever the UI language is, so it is only ever shown in the Russian UI;
 * every other language degrades to the bare ISO code.
 */
type LocalizedCurrencyName = readonly [en: string, ru: string, tr: string];

const NAME_INDEX: Record<Locale, number> = { en: 0, ru: 1, tr: 2 };

export const CURRENCY_NAMES: Record<string, LocalizedCurrencyName> = {
  // ─── Payable ───
  RUB: ['Russian Ruble', 'Российский рубль', 'Rus rublesi'],
  USD: ['US Dollar', 'Доллар США', 'ABD doları'],
  CNY: ['Chinese Yuan', 'Китайский юань', 'Çin yuanı'],
  TRY: ['Turkish Lira', 'Турецкая лира', 'Türk lirası'],

  // ─── Europe ───
  EUR: ['Euro', 'Евро', 'Euro'],
  GBP: ['Pound Sterling', 'Фунт стерлингов', 'İngiliz sterlini'],
  CHF: ['Swiss Franc', 'Швейцарский франк', 'İsviçre frangı'],
  SEK: ['Swedish Krona', 'Шведская крона', 'İsveç kronu'],
  NOK: ['Norwegian Krone', 'Норвежская крона', 'Norveç kronu'],
  DKK: ['Danish Krone', 'Датская крона', 'Danimarka kronu'],
  ISK: ['Icelandic Krona', 'Исландская крона', 'İzlanda kronu'],
  PLN: ['Polish Zloty', 'Польский злотый', 'Polonya zlotisi'],
  CZK: ['Czech Koruna', 'Чешская крона', 'Çek korunası'],
  HUF: ['Hungarian Forint', 'Венгерский форинт', 'Macar forinti'],
  RON: ['Romanian Leu', 'Румынский лей', 'Romen leyi'],
  BGN: ['Bulgarian Lev', 'Болгарский лев', 'Bulgar levası'],
  RSD: ['Serbian Dinar', 'Сербский динар', 'Sırp dinarı'],
  MDL: ['Moldovan Leu', 'Молдавский лей', 'Moldova leyi'],
  UAH: ['Ukrainian Hryvnia', 'Украинская гривна', 'Ukrayna grivnası'],
  BYN: ['Belarusian Ruble', 'Белорусский рубль', 'Belarus rublesi'],

  // ─── CIS / Caucasus / Central Asia ───
  KZT: ['Kazakhstani Tenge', 'Казахстанский тенге', 'Kazakistan tengesi'],
  UZS: ['Uzbekistani Sum', 'Узбекский сум', 'Özbekistan somu'],
  KGS: ['Kyrgyzstani Som', 'Киргизский сом', 'Kırgızistan somu'],
  TJS: ['Tajikistani Somoni', 'Таджикский сомони', 'Tacikistan somonisi'],
  TMT: ['Turkmenistani Manat', 'Туркменский манат', 'Türkmenistan manatı'],
  AZN: ['Azerbaijani Manat', 'Азербайджанский манат', 'Azerbaycan manatı'],
  AMD: ['Armenian Dram', 'Армянский драм', 'Ermenistan dramı'],
  GEL: ['Georgian Lari', 'Грузинский лари', 'Gürcistan larisi'],

  // ─── Middle East ───
  AED: ['UAE Dirham', 'Дирхам ОАЭ', 'BAE dirhemi'],
  SAR: ['Saudi Riyal', 'Саудовский риял', 'Suudi Arabistan riyali'],
  QAR: ['Qatari Riyal', 'Катарский риал', 'Katar riyali'],
  KWD: ['Kuwaiti Dinar', 'Кувейтский динар', 'Kuveyt dinarı'],
  BHD: ['Bahraini Dinar', 'Бахрейнский динар', 'Bahreyn dinarı'],
  OMR: ['Omani Rial', 'Оманский риал', 'Umman riyali'],
  JOD: ['Jordanian Dinar', 'Иорданский динар', 'Ürdün dinarı'],
  ILS: ['Israeli Shekel', 'Израильский шекель', 'İsrail şekeli'],
  IQD: ['Iraqi Dinar', 'Иракский динар', 'Irak dinarı'],
  IRR: ['Iranian Rial', 'Иранский риал', 'İran riyali'],
  LBP: ['Lebanese Pound', 'Ливанский фунт', 'Lübnan lirası'],
  YER: ['Yemeni Rial', 'Йеменский риал', 'Yemen riyali'],

  // ─── Africa ───
  EGP: ['Egyptian Pound', 'Египетский фунт', 'Mısır lirası'],
  MAD: ['Moroccan Dirham', 'Марокканский дирхам', 'Fas dirhemi'],
  DZD: ['Algerian Dinar', 'Алжирский динар', 'Cezayir dinarı'],
  TND: ['Tunisian Dinar', 'Тунисский динар', 'Tunus dinarı'],
  LYD: ['Libyan Dinar', 'Ливийский динар', 'Libya dinarı'],
  ETB: ['Ethiopian Birr', 'Эфиопский быр', 'Etiyopya birri'],
  KES: ['Kenyan Shilling', 'Кенийский шиллинг', 'Kenya şilini'],
  NGN: ['Nigerian Naira', 'Нигерийская найра', 'Nijerya nairası'],
  ZAR: ['South African Rand', 'Южноафриканский рэнд', 'Güney Afrika randı'],

  // ─── Asia / Pacific ───
  JPY: ['Japanese Yen', 'Японская иена', 'Japon yeni'],
  KRW: ['South Korean Won', 'Южнокорейская вона', 'Güney Kore wonu'],
  HKD: ['Hong Kong Dollar', 'Гонконгский доллар', 'Hong Kong doları'],
  TWD: ['New Taiwan Dollar', 'Новый тайваньский доллар', 'Yeni Tayvan doları'],
  SGD: ['Singapore Dollar', 'Сингапурский доллар', 'Singapur doları'],
  BND: ['Brunei Dollar', 'Брунейский доллар', 'Brunei doları'],
  MYR: ['Malaysian Ringgit', 'Малайзийский ринггит', 'Malezya ringgiti'],
  IDR: ['Indonesian Rupiah', 'Индонезийская рупия', 'Endonezya rupiahı'],
  PHP: ['Philippine Peso', 'Филиппинское песо', 'Filipin pesosu'],
  THB: ['Thai Baht', 'Таиландский бат', 'Tayland bahtı'],
  VND: ['Vietnamese Dong', 'Вьетнамский донг', 'Vietnam dongu'],
  KHR: ['Cambodian Riel', 'Камбоджийский риель', 'Kamboçya rieli'],
  LAK: ['Lao Kip', 'Лаосский кип', 'Laos kipi'],
  MMK: ['Myanmar Kyat', 'Мьянманский кьят', 'Myanmar kyatı'],
  MNT: ['Mongolian Tugrik', 'Монгольский тугрик', 'Moğolistan tugriki'],
  INR: ['Indian Rupee', 'Индийская рупия', 'Hindistan rupisi'],
  PKR: ['Pakistani Rupee', 'Пакистанская рупия', 'Pakistan rupisi'],
  BDT: ['Bangladeshi Taka', 'Бангладешская така', 'Bangladeş takası'],
  LKR: ['Sri Lankan Rupee', 'Шри-ланкийская рупия', 'Sri Lanka rupisi'],
  NPR: ['Nepalese Rupee', 'Непальская рупия', 'Nepal rupisi'],
  AFN: ['Afghan Afghani', 'Афганский афгани', 'Afgan afganisi'],
  AUD: ['Australian Dollar', 'Австралийский доллар', 'Avustralya doları'],
  NZD: ['New Zealand Dollar', 'Новозеландский доллар', 'Yeni Zelanda doları'],

  // ─── Americas ───
  CAD: ['Canadian Dollar', 'Канадский доллар', 'Kanada doları'],
  MXN: ['Mexican Peso', 'Мексиканское песо', 'Meksika pesosu'],
  BRL: ['Brazilian Real', 'Бразильский реал', 'Brezilya reali'],
  ARS: ['Argentine Peso', 'Аргентинское песо', 'Arjantin pesosu'],
  CLP: ['Chilean Peso', 'Чилийское песо', 'Şili pesosu'],
  COP: ['Colombian Peso', 'Колумбийское песо', 'Kolombiya pesosu'],
  PEN: ['Peruvian Sol', 'Перуанский соль', 'Peru solü'],
  CUP: ['Cuban Peso', 'Кубинское песо', 'Küba pesosu'],
};

/**
 * Display name for `code` in `lang`: the table row for the language, else
 * the server's (Russian) name in the Russian UI only, else the ISO code.
 */
export function currencyName(code: string, lang: string, fallback?: string): string {
  const normalizedCode = (code ?? '').trim().toUpperCase();
  const base = (lang ?? '').split('-')[0].toLowerCase();
  const row: LocalizedCurrencyName | undefined = CURRENCY_NAMES[normalizedCode];

  if (row) {
    const index = base in NAME_INDEX ? NAME_INDEX[base as Locale] : NAME_INDEX.en;
    return row[index] || row[NAME_INDEX.en];
  }

  const serverName = base === 'ru' ? (fallback ?? '').trim() : '';
  return serverName || normalizedCode;
}
