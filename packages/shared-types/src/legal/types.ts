// ─── Legal documents: the shape both clients render ───
// The texts are Russian only: Russian is the governing language for the
// operator (152-ФЗ) and for every buyer the Service signs up (RU and BY
// businesses). The web shop and the app render the same data, so the store
// listing, the website and the in-app screens never drift apart.

/** One document per page: /privacy, /consent, /terms, /offer on the website. */
export type LegalDocumentSlug = 'privacy' | 'consent' | 'terms' | 'offer';

export type LegalBlock =
  /** A numbered clause or a plain paragraph. */
  | { type: 'p'; text: string }
  | { type: 'list'; items: string[] }
  /** A heading inside a section (one processing purpose, one stage). */
  | { type: 'subheading'; text: string }
  /** Label → text pairs: the categories, grounds and term of one purpose. */
  | { type: 'fields'; rows: { label: string; text: string }[] };

export interface LegalSection {
  heading: string;
  blocks: LegalBlock[];
}

export interface LegalDocument {
  slug: LegalDocumentSlug;
  title: string;
  /** "Редакция от …": when this text took effect. */
  edition: string;
  /** Path on the storefront, e.g. `/privacy`. */
  path: string;
  sections: LegalSection[];
}
