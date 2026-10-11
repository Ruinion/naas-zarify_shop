/**
 * Fills `{{name}}` placeholders in a translated template, the way the app's
 * i18next strings are written ("from {{units}}", "Hi, {{name}}!"). Strings
 * are never concatenated in JSX: word order differs per language, so the
 * template owns the sentence and the screen only supplies the values.
 */
export function interpolate(
  template: string,
  values: Record<string, string | number | undefined>,
): string {
  return template.replace(/\{\{\s*(\w+)\s*\}\}/g, (_, key: string) => {
    const value = values[key];
    return value === undefined ? '' : String(value);
  });
}

/**
 * Wraps a left-to-right fragment (a price, "×12", a SKU) so it reads correctly
 * inside right-to-left text. A no-op visually in LTR locales.
 */
export function isolateLTR(value: string): string {
  return `⁦${value}⁩`;
}
