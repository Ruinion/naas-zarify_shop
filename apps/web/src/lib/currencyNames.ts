import type { Locale } from '@/lib/i18n';

/**
 * Localized currency display names, keyed by ISO 4217 code — the same table
 * as the app's src/lib/currencyNames.ts. The `/currency/cbr` feed's `<Name>` is Russian
 * whatever the UI language is, so it is only ever shown in the Russian UI;
 * every other language degrades to the bare ISO code.
 */
type LocalizedCurrencyName = readonly [en: string, ru: string, tr: string, fa: string, es: string];

const NAME_INDEX: Record<Locale, number> = { en: 0, ru: 1, tr: 2, fa: 3, es: 4 };

export const CURRENCY_NAMES: Record<string, LocalizedCurrencyName> = {
  // ─── Payable ───
  RUB: ['Russian Ruble', 'Российский рубль', 'Rus rublesi', 'روبل روسیه', 'Rublo ruso'],
  USD: ['US Dollar', 'Доллар США', 'ABD doları', 'دلار آمریکا', 'Dólar estadounidense'],
  CNY: ['Chinese Yuan', 'Китайский юань', 'Çin yuanı', 'یوان چین', 'Yuan chino'],
  TRY: ['Turkish Lira', 'Турецкая лира', 'Türk lirası', 'لیر ترکیه', 'Lira turca'],

  // ─── Europe ───
  EUR: ['Euro', 'Евро', 'Euro', 'یورو', 'Euro'],
  GBP: ['Pound Sterling', 'Фунт стерлингов', 'İngiliz sterlini', 'پوند استرلینگ', 'Libra esterlina'],
  CHF: ['Swiss Franc', 'Швейцарский франк', 'İsviçre frangı', 'فرانک سوئیس', 'Franco suizo'],
  SEK: ['Swedish Krona', 'Шведская крона', 'İsveç kronu', 'کرون سوئد', 'Corona sueca'],
  NOK: ['Norwegian Krone', 'Норвежская крона', 'Norveç kronu', 'کرون نروژ', 'Corona noruega'],
  DKK: ['Danish Krone', 'Датская крона', 'Danimarka kronu', 'کرون دانمارک', 'Corona danesa'],
  ISK: ['Icelandic Krona', 'Исландская крона', 'İzlanda kronu', 'کرون ایسلند', 'Corona islandesa'],
  PLN: ['Polish Zloty', 'Польский злотый', 'Polonya zlotisi', 'زلوتی لهستان', 'Zloty polaco'],
  CZK: ['Czech Koruna', 'Чешская крона', 'Çek korunası', 'کرون چک', 'Corona checa'],
  HUF: ['Hungarian Forint', 'Венгерский форинт', 'Macar forinti', 'فورینت مجارستان', 'Forinto húngaro'],
  RON: ['Romanian Leu', 'Румынский лей', 'Romen leyi', 'لئوی رومانی', 'Leu rumano'],
  BGN: ['Bulgarian Lev', 'Болгарский лев', 'Bulgar levası', 'لو بلغارستان', 'Lev búlgaro'],
  RSD: ['Serbian Dinar', 'Сербский динар', 'Sırp dinarı', 'دینار صربستان', 'Dinar serbio'],
  MDL: ['Moldovan Leu', 'Молдавский лей', 'Moldova leyi', 'لئوی مولداوی', 'Leu moldavo'],
  UAH: ['Ukrainian Hryvnia', 'Украинская гривна', 'Ukrayna grivnası', 'هریونیای اوکراین', 'Grivna ucraniana'],
  BYN: ['Belarusian Ruble', 'Белорусский рубль', 'Belarus rublesi', 'روبل بلاروس', 'Rublo bielorruso'],

  // ─── CIS / Caucasus / Central Asia ───
  KZT: ['Kazakhstani Tenge', 'Казахстанский тенге', 'Kazakistan tengesi', 'تنگه قزاقستان', 'Tenge kazajo'],
  UZS: ['Uzbekistani Sum', 'Узбекский сум', 'Özbekistan somu', 'سوم ازبکستان', 'Sum uzbeko'],
  KGS: ['Kyrgyzstani Som', 'Киргизский сом', 'Kırgızistan somu', 'سوم قرقیزستان', 'Som kirguís'],
  TJS: ['Tajikistani Somoni', 'Таджикский сомони', 'Tacikistan somonisi', 'سامانی تاجیکستان', 'Somoni tayiko'],
  TMT: ['Turkmenistani Manat', 'Туркменский манат', 'Türkmenistan manatı', 'منات ترکمنستان', 'Manat turcomano'],
  AZN: ['Azerbaijani Manat', 'Азербайджанский манат', 'Azerbaycan manatı', 'منات آذربایجان', 'Manat azerbaiyano'],
  AMD: ['Armenian Dram', 'Армянский драм', 'Ermenistan dramı', 'درام ارمنستان', 'Dram armenio'],
  GEL: ['Georgian Lari', 'Грузинский лари', 'Gürcistan larisi', 'لاری گرجستان', 'Lari georgiano'],

  // ─── Middle East ───
  AED: ['UAE Dirham', 'Дирхам ОАЭ', 'BAE dirhemi', 'درهم امارات', 'Dírham de los EAU'],
  SAR: ['Saudi Riyal', 'Саудовский риял', 'Suudi Arabistan riyali', 'ریال عربستان', 'Riyal saudí'],
  QAR: ['Qatari Riyal', 'Катарский риал', 'Katar riyali', 'ریال قطر', 'Riyal catarí'],
  KWD: ['Kuwaiti Dinar', 'Кувейтский динар', 'Kuveyt dinarı', 'دینار کویت', 'Dinar kuwaití'],
  BHD: ['Bahraini Dinar', 'Бахрейнский динар', 'Bahreyn dinarı', 'دینار بحرین', 'Dinar bareiní'],
  OMR: ['Omani Rial', 'Оманский риал', 'Umman riyali', 'ریال عمان', 'Rial omaní'],
  JOD: ['Jordanian Dinar', 'Иорданский динар', 'Ürdün dinarı', 'دینار اردن', 'Dinar jordano'],
  ILS: ['Israeli Shekel', 'Израильский шекель', 'İsrail şekeli', 'شکل اسرائیل', 'Séquel israelí'],
  IQD: ['Iraqi Dinar', 'Иракский динар', 'Irak dinarı', 'دینار عراق', 'Dinar iraquí'],
  IRR: ['Iranian Rial', 'Иранский риал', 'İran riyali', 'ریال ایران', 'Rial iraní'],
  LBP: ['Lebanese Pound', 'Ливанский фунт', 'Lübnan lirası', 'پوند لبنان', 'Libra libanesa'],
  YER: ['Yemeni Rial', 'Йеменский риал', 'Yemen riyali', 'ریال یمن', 'Rial yemení'],

  // ─── Africa ───
  EGP: ['Egyptian Pound', 'Египетский фунт', 'Mısır lirası', 'پوند مصر', 'Libra egipcia'],
  MAD: ['Moroccan Dirham', 'Марокканский дирхам', 'Fas dirhemi', 'درهم مراکش', 'Dírham marroquí'],
  DZD: ['Algerian Dinar', 'Алжирский динар', 'Cezayir dinarı', 'دینار الجزایر', 'Dinar argelino'],
  TND: ['Tunisian Dinar', 'Тунисский динар', 'Tunus dinarı', 'دینار تونس', 'Dinar tunecino'],
  LYD: ['Libyan Dinar', 'Ливийский динар', 'Libya dinarı', 'دینار لیبی', 'Dinar libio'],
  ETB: ['Ethiopian Birr', 'Эфиопский быр', 'Etiyopya birri', 'بیر اتیوپی', 'Bir etíope'],
  KES: ['Kenyan Shilling', 'Кенийский шиллинг', 'Kenya şilini', 'شیلینگ کنیا', 'Chelín keniano'],
  NGN: ['Nigerian Naira', 'Нигерийская найра', 'Nijerya nairası', 'نایرای نیجریه', 'Naira nigeriano'],
  ZAR: ['South African Rand', 'Южноафриканский рэнд', 'Güney Afrika randı', 'راند آفریقای جنوبی', 'Rand sudafricano'],

  // ─── Asia / Pacific ───
  JPY: ['Japanese Yen', 'Японская иена', 'Japon yeni', 'ین ژاپن', 'Yen japonés'],
  KRW: ['South Korean Won', 'Южнокорейская вона', 'Güney Kore wonu', 'وون کره جنوبی', 'Won surcoreano'],
  HKD: ['Hong Kong Dollar', 'Гонконгский доллар', 'Hong Kong doları', 'دلار هنگ‌کنگ', 'Dólar de Hong Kong'],
  TWD: ['New Taiwan Dollar', 'Новый тайваньский доллар', 'Yeni Tayvan doları', 'دلار تایوان', 'Nuevo dólar taiwanés'],
  SGD: ['Singapore Dollar', 'Сингапурский доллар', 'Singapur doları', 'دلار سنگاپور', 'Dólar de Singapur'],
  BND: ['Brunei Dollar', 'Брунейский доллар', 'Brunei doları', 'دلار برونئی', 'Dólar de Brunéi'],
  MYR: ['Malaysian Ringgit', 'Малайзийский ринггит', 'Malezya ringgiti', 'رینگیت مالزی', 'Ringgit malayo'],
  IDR: ['Indonesian Rupiah', 'Индонезийская рупия', 'Endonezya rupiahı', 'روپیه اندونزی', 'Rupia indonesia'],
  PHP: ['Philippine Peso', 'Филиппинское песо', 'Filipin pesosu', 'پزوی فیلیپین', 'Peso filipino'],
  THB: ['Thai Baht', 'Таиландский бат', 'Tayland bahtı', 'بات تایلند', 'Baht tailandés'],
  VND: ['Vietnamese Dong', 'Вьетнамский донг', 'Vietnam dongu', 'دونگ ویتنام', 'Dong vietnamita'],
  KHR: ['Cambodian Riel', 'Камбоджийский риель', 'Kamboçya rieli', 'ریل کامبوج', 'Riel camboyano'],
  LAK: ['Lao Kip', 'Лаосский кип', 'Laos kipi', 'کیپ لائوس', 'Kip laosiano'],
  MMK: ['Myanmar Kyat', 'Мьянманский кьят', 'Myanmar kyatı', 'چات میانمار', 'Kyat birmano'],
  MNT: ['Mongolian Tugrik', 'Монгольский тугрик', 'Moğolistan tugriki', 'توگریک مغولستان', 'Tugrik mongol'],
  INR: ['Indian Rupee', 'Индийская рупия', 'Hindistan rupisi', 'روپیه هند', 'Rupia india'],
  PKR: ['Pakistani Rupee', 'Пакистанская рупия', 'Pakistan rupisi', 'روپیه پاکستان', 'Rupia pakistaní'],
  BDT: ['Bangladeshi Taka', 'Бангладешская така', 'Bangladeş takası', 'تاکای بنگلادش', 'Taka bangladesí'],
  LKR: ['Sri Lankan Rupee', 'Шри-ланкийская рупия', 'Sri Lanka rupisi', 'روپیه سری‌لانکا', 'Rupia de Sri Lanka'],
  NPR: ['Nepalese Rupee', 'Непальская рупия', 'Nepal rupisi', 'روپیه نپال', 'Rupia nepalí'],
  AFN: ['Afghan Afghani', 'Афганский афгани', 'Afgan afganisi', 'افغانی افغانستان', 'Afgani afgano'],
  AUD: ['Australian Dollar', 'Австралийский доллар', 'Avustralya doları', 'دلار استرالیا', 'Dólar australiano'],
  NZD: ['New Zealand Dollar', 'Новозеландский доллар', 'Yeni Zelanda doları', 'دلار نیوزیلند', 'Dólar neozelandés'],

  // ─── Americas ───
  CAD: ['Canadian Dollar', 'Канадский доллар', 'Kanada doları', 'دلار کانادا', 'Dólar canadiense'],
  MXN: ['Mexican Peso', 'Мексиканское песо', 'Meksika pesosu', 'پزوی مکزیک', 'Peso mexicano'],
  BRL: ['Brazilian Real', 'Бразильский реал', 'Brezilya reali', 'رئال برزیل', 'Real brasileño'],
  ARS: ['Argentine Peso', 'Аргентинское песо', 'Arjantin pesosu', 'پزوی آرژانتین', 'Peso argentino'],
  CLP: ['Chilean Peso', 'Чилийское песо', 'Şili pesosu', 'پزوی شیلی', 'Peso chileno'],
  COP: ['Colombian Peso', 'Колумбийское песо', 'Kolombiya pesosu', 'پزوی کلمبیا', 'Peso colombiano'],
  PEN: ['Peruvian Sol', 'Перуанский соль', 'Peru solü', 'سول پرو', 'Sol peruano'],
  CUP: ['Cuban Peso', 'Кубинское песо', 'Küba pesosu', 'پزوی کوبا', 'Peso cubano'],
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
