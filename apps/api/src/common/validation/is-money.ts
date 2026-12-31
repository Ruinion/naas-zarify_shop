import { registerDecorator, type ValidationOptions } from 'class-validator';

// Absorbs binary float noise (0.1 + 0.2) while still rejecting a third decimal
// place (0.1 kopeck). The noise in `value * 100` grows with the amount, so the
// tolerance does too: a fixed 1e-6 rejected valid amounts such as 270000000.03.
const KOPECK_TOLERANCE = 1e-6;
const RELATIVE_TOLERANCE = 1e-15;

/**
 * A finite number with at most two decimal places.
 *
 * Replaces `@IsNumber({ maxDecimalPlaces: 2 })`, which counts decimals by
 * splitting `value.toString()` on "." and throws a TypeError for exponent
 * notation such as `1e-7` — a 500 instead of a 400.
 */
export function isMoneyValue(value: unknown): boolean {
  if (typeof value !== 'number' || !Number.isFinite(value)) return false;
  const kopecks = value * 100;
  const tolerance = Math.max(KOPECK_TOLERANCE, Math.abs(kopecks) * RELATIVE_TOLERANCE);
  return Math.abs(kopecks - Math.round(kopecks)) < tolerance;
}

export function IsMoney(options?: ValidationOptions): PropertyDecorator {
  return (target: object, propertyName: string | symbol) => {
    registerDecorator({
      name: 'isMoney',
      target: target.constructor,
      propertyName: propertyName as string,
      options: { message: `${String(propertyName)} must be an amount with at most 2 decimals`, ...options },
      validator: { validate: isMoneyValue },
    });
  };
}
