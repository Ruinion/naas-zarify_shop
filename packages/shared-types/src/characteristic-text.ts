// ─── Characteristic names and values in the buyer's language ───
//
// The characteristic tables are the opposite of the catalog ones: English sits
// in the base column (`name`, `value`) and the other languages in the
// `*Ru/Tr/Fa/Es` siblings. A missing translation shows that English — except
// Turkish, which has always tried the Russian first. The storefront's filters
// and product pages share this one rule. Russian and Turkish cells can hold an
// empty string (no blank check in the database), so blank counts as missing.
// Structural types keep this file free of imports (index.ts re-exports it).

/** One characteristic name or value in every content language. */
export interface CharacteristicTexts {
  /** The base column. */
  en: string;
  ru?: string | null;
  tr?: string | null;
  fa?: string | null;
  es?: string | null;
}

/** The translations to try for `lang`, best first; the English base comes after them. */
function preferred(texts: CharacteristicTexts, lang: string): Array<string | null | undefined> {
  switch (lang) {
    case 'ru':
      return [texts.ru];
    case 'tr':
      return [texts.tr, texts.ru];
    case 'fa':
      return [texts.fa];
    case 'es':
      return [texts.es];
    default:
      return [];
  }
}

/** A characteristic name or value in `lang` (a content language or a UI locale). */
export function characteristicText(texts: CharacteristicTexts, lang: string): string {
  return preferred(texts, lang).find((text): text is string => !!text?.trim()) ?? texts.en;
}

/** The characteristic's name on a product characteristic, a variant axis or a variant value. */
export function characteristicNameText(
  c: {
    characteristicName: string;
    characteristicNameRu?: string | null;
    characteristicNameTr?: string | null;
    characteristicNameFa?: string | null;
    characteristicNameEs?: string | null;
  },
  lang: string,
): string {
  return characteristicText(
    {
      en: c.characteristicName,
      ru: c.characteristicNameRu,
      tr: c.characteristicNameTr,
      fa: c.characteristicNameFa,
      es: c.characteristicNameEs,
    },
    lang,
  );
}

/** A characteristic value: on a product, a variant, a variant axis or a filter. */
export function characteristicValueText(
  v: {
    value: string;
    valueRu?: string | null;
    valueTr?: string | null;
    valueFa?: string | null;
    valueEs?: string | null;
  },
  lang: string,
): string {
  return characteristicText({ en: v.value, ru: v.valueRu, tr: v.valueTr, fa: v.valueFa, es: v.valueEs }, lang);
}
