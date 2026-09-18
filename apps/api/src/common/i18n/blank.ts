/**
 * Write-side counterpart of the "missing translation = SQL NULL" rule.
 *
 * A manager who clears a translation field sends `''`, not `undefined`. Storing
 * that would make an empty string count as translated in every coverage query
 * and would trip the `*_not_blank` CHECK constraints, so it is coerced to NULL
 * before it reaches Prisma. Whitespace is trimmed off what is kept.
 */
export function blankToNull(value: string | null | undefined): string | null {
  const trimmed = (value ?? '').trim();
  return trimmed === '' ? null : trimmed;
}
