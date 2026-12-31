import type { ContentLang } from '@zarify/shared-types';

interface CatalogTextProps {
  text?: string | null;
  /** Language the API served `text` in (`nameLang` / `descriptionLang`). */
  textLang?: ContentLang;
}

/**
 * Catalog text exactly as the API resolved it for the UI language — the way
 * the app shows it. A row nobody has translated yet comes back in Russian and
 * is shown in Russian; it is never pushed through a machine translator, which
 * produced transliterations ("Khudi") and half-translated lists on phones.
 * `<bdi lang>` isolates such a fallback inside a right-to-left layout and
 * lets the browser pick a font for its script.
 */
export function CatalogText({ text, textLang }: CatalogTextProps) {
  if (!text) return null;
  return <bdi lang={textLang}>{text}</bdi>;
}
