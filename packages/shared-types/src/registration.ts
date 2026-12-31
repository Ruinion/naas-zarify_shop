// ─── Registration: countries, phone masks, tax numbers, company lookup ───
// One source of truth for the API (validation), the web storefront and the
// mobile app (sign-up wizard). Plain functions only — no Intl, so Hermes runs it.

import type { ContentLang } from './index';

// ─── Countries ───

/** Every country shown on the first sign-up step. */
export type RegistrationCountryCode =
  | 'RU' | 'BY'
  | 'TR' | 'AF' | 'CN' | 'VN'
  | 'KZ' | 'UZ' | 'KG'
  | 'IR' | 'TJ'
  | 'AM' | 'GE' | 'AZ';

/** Countries that can sign up today. Phone masks and tax rules exist for these. */
export type SignupCountry = 'RU' | 'BY' | 'TR' | 'AF' | 'CN';

export const SIGNUP_COUNTRIES: readonly SignupCountry[] = ['RU', 'BY', 'TR', 'AF', 'CN'];

export interface RegistrationCountry {
  code: RegistrationCountryCode;
  flag: string;
  /** False = shown greyed out as "coming soon". */
  enabled: boolean;
  names: Record<ContentLang, string>;
}

export const REGISTRATION_COUNTRIES: readonly RegistrationCountry[] = [
  { code: 'RU', flag: '🇷🇺', enabled: true, names: { ru: 'Россия', en: 'Russia', tr: 'Rusya', fa: 'روسیه', es: 'Rusia' } },
  { code: 'BY', flag: '🇧🇾', enabled: true, names: { ru: 'Беларусь', en: 'Belarus', tr: 'Belarus', fa: 'بلاروس', es: 'Bielorrusia' } },
  { code: 'TR', flag: '🇹🇷', enabled: true, names: { ru: 'Турция', en: 'Turkey', tr: 'Türkiye', fa: 'ترکیه', es: 'Turquía' } },
  { code: 'AF', flag: '🇦🇫', enabled: true, names: { ru: 'Афганистан', en: 'Afghanistan', tr: 'Afganistan', fa: 'افغانستان', es: 'Afganistán' } },
  { code: 'CN', flag: '🇨🇳', enabled: true, names: { ru: 'Китай', en: 'China', tr: 'Çin', fa: 'چین', es: 'China' } },
  { code: 'VN', flag: '🇻🇳', enabled: false, names: { ru: 'Вьетнам', en: 'Vietnam', tr: 'Vietnam', fa: 'ویتنام', es: 'Vietnam' } },
  { code: 'KZ', flag: '🇰🇿', enabled: false, names: { ru: 'Казахстан', en: 'Kazakhstan', tr: 'Kazakistan', fa: 'قزاقستان', es: 'Kazajistán' } },
  { code: 'UZ', flag: '🇺🇿', enabled: false, names: { ru: 'Узбекистан', en: 'Uzbekistan', tr: 'Özbekistan', fa: 'ازبکستان', es: 'Uzbekistán' } },
  { code: 'KG', flag: '🇰🇬', enabled: false, names: { ru: 'Киргизия', en: 'Kyrgyzstan', tr: 'Kırgızistan', fa: 'قرقیزستان', es: 'Kirguistán' } },
  { code: 'IR', flag: '🇮🇷', enabled: false, names: { ru: 'Иран', en: 'Iran', tr: 'İran', fa: 'ایران', es: 'Irán' } },
  { code: 'TJ', flag: '🇹🇯', enabled: false, names: { ru: 'Таджикистан', en: 'Tajikistan', tr: 'Tacikistan', fa: 'تاجیکستان', es: 'Tayikistán' } },
  { code: 'AM', flag: '🇦🇲', enabled: false, names: { ru: 'Армения', en: 'Armenia', tr: 'Ermenistan', fa: 'ارمنستان', es: 'Armenia' } },
  { code: 'GE', flag: '🇬🇪', enabled: false, names: { ru: 'Грузия', en: 'Georgia', tr: 'Gürcistan', fa: 'گرجستان', es: 'Georgia' } },
  { code: 'AZ', flag: '🇦🇿', enabled: false, names: { ru: 'Азербайджан', en: 'Azerbaijan', tr: 'Azerbaycan', fa: 'آذربایجان', es: 'Azerbaiyán' } },
];

export function isSignupCountry(code: unknown): code is SignupCountry {
  return typeof code === 'string' && (SIGNUP_COUNTRIES as readonly string[]).includes(code);
}

// ─── Phones ───

interface PhonePlan {
  /** Country calling code digits, without "+". */
  dialCode: string;
  /** Digits after the calling code. */
  nationalLength: number;
  /** Valid starts of the national number (area / operator codes). */
  nationalPattern: RegExp;
  placeholder: string;
  /** Formats up to `nationalLength` national digits; partial input allowed. */
  format: (national: string) => string;
}

const PHONE_PLANS: Record<SignupCountry, PhonePlan> = {
  // +7 (999) 123-45-67 — mobile 9xx, landlines 3xx/4xx/8xx (e.g. 812, 495).
  RU: {
    dialCode: '7',
    nationalLength: 10,
    nationalPattern: /^[3489]/,
    placeholder: '+7 (999) 123-45-67',
    // Separators appear only once a digit follows them, so backspace is never
    // stuck on a ")" the mask would put straight back.
    format: (n) => {
      let r = '+7';
      if (n.length > 0) r += ` (${n.slice(0, 3)}`;
      if (n.length > 3) r += `) ${n.slice(3, 6)}`;
      if (n.length > 6) r += `-${n.slice(6, 8)}`;
      if (n.length > 8) r += `-${n.slice(8, 10)}`;
      return r;
    },
  },
  // +375 (29) 123-45-67 — mobile 25/29/33/44, city codes 15/16/17/21/22/23.
  BY: {
    dialCode: '375',
    nationalLength: 9,
    nationalPattern: /^(25|29|33|44|15|16|17|21|22|23)/,
    placeholder: '+375 (29) 123-45-67',
    format: (n) => {
      let r = '+375';
      if (n.length > 0) r += ` (${n.slice(0, 2)}`;
      if (n.length > 2) r += `) ${n.slice(2, 5)}`;
      if (n.length > 5) r += `-${n.slice(5, 7)}`;
      if (n.length > 7) r += `-${n.slice(7, 9)}`;
      return r;
    },
  },
  // +90 532 123 45 67 — mobile 5xx (10 national digits).
  TR: {
    dialCode: '90',
    nationalLength: 10,
    nationalPattern: /^5/,
    placeholder: '+90 532 123 45 67',
    format: (n) => {
      let r = '+90';
      if (n.length > 0) r += ` ${n.slice(0, 3)}`;
      if (n.length > 3) r += ` ${n.slice(3, 6)}`;
      if (n.length > 6) r += ` ${n.slice(6, 8)}`;
      if (n.length > 8) r += ` ${n.slice(8, 10)}`;
      return r;
    },
  },
  // +93 70 123 4567 — mobile 70–79 (9 national digits).
  AF: {
    dialCode: '93',
    nationalLength: 9,
    nationalPattern: /^7/,
    placeholder: '+93 70 123 4567',
    format: (n) => {
      let r = '+93';
      if (n.length > 0) r += ` ${n.slice(0, 2)}`;
      if (n.length > 2) r += ` ${n.slice(2, 5)}`;
      if (n.length > 5) r += ` ${n.slice(5, 9)}`;
      return r;
    },
  },
  // +86 138 0013 8000 — mainland mobile 1xxxxxxxxxx (11 digits).
  CN: {
    dialCode: '86',
    nationalLength: 11,
    nationalPattern: /^1/,
    placeholder: '+86 138 0013 8000',
    format: (n) => {
      let r = '+86';
      if (n.length > 0) r += ` ${n.slice(0, 3)}`;
      if (n.length > 3) r += ` ${n.slice(3, 7)}`;
      if (n.length > 7) r += ` ${n.slice(7, 11)}`;
      return r;
    },
  },
};

export const PHONE_PLACEHOLDERS: Record<SignupCountry, string> = {
  RU: PHONE_PLANS.RU.placeholder,
  BY: PHONE_PLANS.BY.placeholder,
  TR: PHONE_PLANS.TR.placeholder,
  AF: PHONE_PLANS.AF.placeholder,
  CN: PHONE_PLANS.CN.placeholder,
};

/** Calling code with "+", e.g. "+7" — handy as the initial value of a phone field. */
export function phonePrefix(country: SignupCountry): string {
  return `+${PHONE_PLANS[country].dialCode}`;
}

/** One leading trunk/country prefix of a too-long number, or null. */
function strippablePrefix(country: SignupCountry, digits: string): number | null {
  const plan = PHONE_PLANS[country];
  if (digits.startsWith(plan.dialCode)) return plan.dialCode.length;
  if (country === 'RU' && digits.startsWith('8')) return 1; // domestic trunk 8
  if (country === 'BY' && digits.startsWith('80')) return 2; // domestic trunk 80
  return null;
}

/**
 * All national digits of whatever the user typed or pasted — "+7 (999) 123…",
 * "89991234567", "9991234567", "+375 29 …", "80291234567" (Belarus domestic),
 * or a full number pasted after the "+7 " the field starts with — untruncated,
 * so a too-long number stays detectable.
 */
function nationalDigitsRaw(country: SignupCountry, raw: string): string {
  const plan = PHONE_PLANS[country];
  let digits = raw.replace(/\D/g, '');
  if (raw.trim().startsWith('+')) {
    // An international number must carry this country's code; "+375…" in the
    // Russian field is a foreign number, not a Russian one starting with 3.
    if (!digits.startsWith(plan.dialCode)) return '';
    digits = digits.slice(plan.dialCode.length);
  }
  // Still longer than a national number: a prefix was typed or pasted twice
  // ("+7 " + "+7 999…", "+7 " + "8 999…"). Strip prefixes until it fits.
  // Strip only when what is left could still be the number: an extra digit
  // typed after "+7 (812) 345-67-89" must not turn 812 into 12….
  while (digits.length > plan.nationalLength) {
    const cut = strippablePrefix(country, digits);
    if (cut === null) break;
    const next = digits.slice(cut);
    if (next.length < plan.nationalLength) break;
    if (next.length === plan.nationalLength && !plan.nationalPattern.test(next)) break;
    digits = next;
  }
  return digits;
}

/** The national digits for display, capped at the national length. */
export function nationalPhoneDigits(country: SignupCountry, raw: string): string {
  return nationalDigitsRaw(country, raw).slice(0, PHONE_PLANS[country].nationalLength);
}

/** Live mask for a phone field: call on every change, show the result. */
export function formatPhoneInput(country: SignupCountry, raw: string): string {
  const national = nationalPhoneDigits(country, raw);
  return national ? PHONE_PLANS[country].format(national) : '';
}

/** E.164 ("+79991234567") when the number is complete and plausible, else null. */
export function normalizePhone(country: SignupCountry, raw: string): string | null {
  const plan = PHONE_PLANS[country];
  // Untruncated: an extra digit is a wrong number, not one to cut silently.
  const national = nationalDigitsRaw(country, raw);
  if (national.length !== plan.nationalLength || !plan.nationalPattern.test(national)) return null;
  return `+${plan.dialCode}${national}`;
}

/** True when `raw` is a complete number that belongs to the sign-up country. */
export function phoneBelongsToCountry(country: SignupCountry, raw: string): boolean {
  return normalizePhone(country, raw) !== null;
}

/** E.164 for whichever sign-up country the number belongs to, or null. */
export function normalizeAnyPhone(raw: string): string | null {
  for (const country of SIGNUP_COUNTRIES) {
    const phone = normalizePhone(country, raw);
    if (phone) return phone;
  }
  return null;
}

/** Display form of a stored E.164 number, e.g. "+7 (999) 123-45-67". */
export function formatStoredPhone(phone: string | null | undefined): string {
  if (!phone) return '';
  for (const country of SIGNUP_COUNTRIES) {
    const code = `+${PHONE_PLANS[country].dialCode}`;
    if (phone.startsWith(code) && phone.length === code.length + PHONE_PLANS[country].nationalLength) {
      return PHONE_PLANS[country].format(phone.slice(code.length));
    }
  }
  return phone;
}

// ─── Tax numbers ───

const INN10_WEIGHTS = [2, 4, 10, 3, 5, 9, 4, 6, 8];
const INN11_WEIGHTS = [7, 2, 4, 10, 3, 5, 9, 4, 6, 8];
const INN12_WEIGHTS = [3, 7, 2, 4, 10, 3, 5, 9, 4, 6, 8];

function innCheckDigit(digits: number[], weights: number[]): number {
  const sum = weights.reduce((acc, w, i) => acc + w * digits[i], 0);
  return (sum % 11) % 10;
}

/** Russian ИНН with check digits: 10 digits (company) or 12 digits (ИП / person). */
export function isValidRuInn(value: string): boolean {
  if (!/^\d{10}$|^\d{12}$/.test(value)) return false;
  const d = value.split('').map(Number);
  if (d.length === 10) return innCheckDigit(d, INN10_WEIGHTS) === d[9];
  return innCheckDigit(d, INN11_WEIGHTS) === d[10] && innCheckDigit(d, INN12_WEIGHTS) === d[11];
}

/** Belarusian УНП: 9 digits (companies and ИП). Existence is checked by the registry. */
export function isValidByUnp(value: string): boolean {
  return /^\d{9}$/.test(value);
}

/**
 * Turkish Vergi Kimlik No (VKN): 10 digits. Check-digit rules vary by issuer;
 * length is enforced here, the register (when wired) confirms the number.
 */
export function isValidTrVkn(value: string): boolean {
  return /^\d{10}$/.test(value);
}

/**
 * China Unified Social Credit Code (USCC): 18 alphanumeric characters.
 * Full GB 32100 checksum is not re-implemented here — length and charset only;
 * the live register (when wired) confirms the number.
 */
export function isValidCnUscc(value: string): boolean {
  return /^[0-9A-Z]{18}$/.test(value);
}

/** Afghanistan TIN / license number: 9–15 digits as used on trade licenses. */
export function isValidAfTin(value: string): boolean {
  return /^\d{9,15}$/.test(value);
}

export function isValidTaxId(country: SignupCountry, value: string): boolean {
  switch (country) {
    case 'RU':
      return isValidRuInn(value);
    case 'BY':
      return isValidByUnp(value);
    case 'TR':
      return isValidTrVkn(value);
    case 'CN':
      return isValidCnUscc(value);
    case 'AF':
      return isValidAfTin(value);
  }
}

/** Name of the tax number on forms. */
export const TAX_ID_LABELS: Record<SignupCountry, string> = {
  RU: 'ИНН',
  BY: 'УНП',
  TR: 'VKN',
  AF: 'TIN',
  CN: 'USCC',
};

export const TAX_ID_PLACEHOLDERS: Record<SignupCountry, string> = {
  RU: '7707083893',
  BY: '190657494',
  TR: '1234567890',
  AF: '123456789',
  CN: '91110000000000000X',
};

/** Max characters a tax-number field accepts. */
export const TAX_ID_MAX_LENGTH: Record<SignupCountry, number> = {
  RU: 12,
  BY: 9,
  TR: 10,
  AF: 15,
  CN: 18,
};

// ─── Company lookup ───

export type CompanyKind = 'LEGAL' | 'INDIVIDUAL';

export type CompanyStatus =
  | 'ACTIVE'
  | 'LIQUIDATING'
  | 'LIQUIDATED'
  | 'BANKRUPT'
  | 'REORGANIZING'
  | 'SUSPENDED'
  | 'UNKNOWN';

export type CompanySource = 'DADATA' | 'BY_MNS';

/** A company (or ИП) as the state register knows it. */
export interface CompanyInfo {
  country: SignupCountry;
  taxId: string;
  kind: CompanyKind;
  fullName: string;
  shortName: string | null;
  kpp: string | null;
  /** ОГРН / ОГРНИП (Russia only). */
  ogrn: string | null;
  address: string | null;
  directorName: string | null;
  status: CompanyStatus;
  /** ISO date (YYYY-MM-DD). */
  registeredAt: string | null;
  source: CompanySource;
}

/**
 * GET /registry/company?country=..&taxId=..
 * UNAVAILABLE = the register could not be asked (no key, timeout): the client
 * then lets the user type the company data, and the account stays unverified.
 */
export type CompanyLookupResponse =
  | { status: 'FOUND'; company: CompanyInfo }
  | { status: 'NOT_FOUND' }
  | { status: 'UNAVAILABLE' };

export function isCompanyActive(company: Pick<CompanyInfo, 'status'>): boolean {
  return company.status === 'ACTIVE';
}

/**
 * What sign-up does with a company the register knows:
 * - VERIFIED: active — the account is marked verified;
 * - REVIEW: reorganising, suspended or a status we cannot read — signs up, but
 *   stays unverified for a manager to check;
 * - BLOCKED: liquidated, being liquidated or bankrupt — cannot sign up.
 */
export type CompanySignupVerdict = 'VERIFIED' | 'REVIEW' | 'BLOCKED';

export function companySignupVerdict(company: Pick<CompanyInfo, 'status'>): CompanySignupVerdict {
  if (company.status === 'ACTIVE') return 'VERIFIED';
  if (company.status === 'LIQUIDATED' || company.status === 'LIQUIDATING' || company.status === 'BANKRUPT') {
    return 'BLOCKED';
  }
  return 'REVIEW';
}

// ─── Sign-up errors ───

export type RegistrationErrorField =
  | 'phone'
  | 'email'
  | 'taxId'
  | 'companyName'
  | 'consents'
  | 'shopPhotos'
  | 'account';

/** `code` in the body of a failed POST /auth/register (or login approval gate). */
export type RegistrationErrorCode =
  | 'INVALID_PHONE'
  | 'EMAIL_TAKEN'
  | 'PHONE_TAKEN'
  | 'INVALID_TAX_ID'
  | 'COMPANY_NOT_FOUND'
  | 'COMPANY_INACTIVE'
  | 'COMPANY_NAME_REQUIRED'
  /** @deprecated Personal sign-up is allowed; kept so old clients still map the code. */
  | 'BUSINESS_ONLY'
  /** One of the three consent boxes was not ticked. */
  | 'CONSENT_REQUIRED'
  /** Fewer than 2 or more than 5 shop photos. */
  | 'SHOP_PHOTOS_COUNT'
  /** Login blocked: awaiting manager/owner approval. */
  | 'REGISTRATION_PENDING'
  /** Login blocked: registration was rejected. */
  | 'REGISTRATION_REJECTED'
  /** Login blocked: staff asked the buyer to resubmit (photos / data). */
  | 'REGISTRATION_RESUBMIT'
  /** Resubmit endpoint called when status is not RESUBMIT_REQUIRED. */
  | 'RESUBMIT_NOT_ALLOWED'
  /** Cancel endpoint called for an approved account: that one is deleted after signing in. */
  | 'CANCEL_NOT_ALLOWED';

/** Buyer account moderation after sign-up. Staff skip the login gate by role. */
export type RegistrationStatus = 'PENDING' | 'APPROVED' | 'REJECTED' | 'RESUBMIT_REQUIRED';

export const SHOP_PHOTOS_MIN = 2;
export const SHOP_PHOTOS_MAX = 5;

/** Staff action on PATCH /users/:id/registration. */
export type RegistrationReviewAction = 'APPROVE' | 'REJECT' | 'REQUEST_RESUBMIT';

/**
 * Sign-up error code → the form field it belongs to and the `auth.<textKey>`
 * translation both clients show. Complete by type: a new code needs a row here.
 */
export const REGISTRATION_ERRORS: Readonly<Record<string, { field: RegistrationErrorField; textKey: string }>> &
  Readonly<Record<RegistrationErrorCode, { field: RegistrationErrorField; textKey: string }>> = {
  INVALID_PHONE: { field: 'phone', textKey: 'phoneInvalid' },
  PHONE_TAKEN: { field: 'phone', textKey: 'phoneTaken' },
  EMAIL_TAKEN: { field: 'email', textKey: 'emailTaken' },
  INVALID_TAX_ID: { field: 'taxId', textKey: 'invalidTaxId' },
  COMPANY_NOT_FOUND: { field: 'taxId', textKey: 'companyNotFound' },
  COMPANY_INACTIVE: { field: 'taxId', textKey: 'companyInactive' },
  COMPANY_NAME_REQUIRED: { field: 'companyName', textKey: 'registryUnavailable' },
  BUSINESS_ONLY: { field: 'taxId', textKey: 'businessOnly' },
  CONSENT_REQUIRED: { field: 'consents', textKey: 'required' },
  SHOP_PHOTOS_COUNT: { field: 'shopPhotos', textKey: 'shopPhotosCount' },
  REGISTRATION_PENDING: { field: 'account', textKey: 'registrationPending' },
  REGISTRATION_REJECTED: { field: 'account', textKey: 'registrationRejected' },
  REGISTRATION_RESUBMIT: { field: 'account', textKey: 'registrationResubmit' },
  RESUBMIT_NOT_ALLOWED: { field: 'account', textKey: 'resubmitNotAllowed' },
  CANCEL_NOT_ALLOWED: { field: 'account', textKey: 'cancelNotAllowed' },
};
