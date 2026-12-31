/**
 * Normalizes a raw search-box value before it is sent to the API or stored
 * in recent searches: strips leading/trailing whitespace and collapses runs
 * of inner whitespace to a single space. Returns '' for whitespace-only
 * input so callers can treat it as "no search".
 *
 * The TextInput keeps showing exactly what the user typed — normalization
 * only affects the query itself.
 */
export function normalizeSearchQuery(raw: string): string {
  return raw.trim().replace(/\s+/g, ' ');
}
