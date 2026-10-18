import { characteristicText, characteristicValueText } from '@zarify/shared-types';
import type { FilterOption, FilterOptionValue } from '@/lib/api';

/**
 * A filter's characteristic / value name in the active locale. The rule —
 * English in the base column, Turkish tries the Russian first — is
 * shared-types characteristicText, which the product pages use too.
 */
export function optionName(o: FilterOption, locale: string): string {
  return characteristicText({ en: o.name, ru: o.nameRu, tr: o.nameTr, fa: o.nameFa, es: o.nameEs }, locale);
}

export function filterValueName(v: FilterOptionValue, locale: string): string {
  return characteristicValueText(v, locale);
}
