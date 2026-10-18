import type { FilterOption, FilterOptionValue } from '@/lib/api';

/**
 * A filter's characteristic / value name in the active locale. These tables
 * keep English in the base column: Turkish falls back to Russian first (as it
 * always has), Persian and Spanish to that English.
 */
export function optionName(o: FilterOption, locale: string): string {
  if (locale === 'ru') return o.nameRu ?? o.name;
  if (locale === 'tr') return o.nameTr ?? o.nameRu ?? o.name;
  if (locale === 'fa') return o.nameFa ?? o.name;
  if (locale === 'es') return o.nameEs ?? o.name;
  return o.name;
}

export function filterValueName(v: FilterOptionValue, locale: string): string {
  if (locale === 'ru') return v.valueRu ?? v.value;
  if (locale === 'tr') return v.valueTr ?? v.valueRu ?? v.value;
  if (locale === 'fa') return v.valueFa ?? v.value;
  if (locale === 'es') return v.valueEs ?? v.value;
  return v.value;
}
