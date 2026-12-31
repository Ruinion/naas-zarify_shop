// Changing a password (POST /auth/change-password), shared by the web shop and
// the app. The rule mirrors the API's ChangePasswordDto, and the refusal
// reasons are read from the API's 400 answers, so both clients show the same
// message for the same mistake.

/** The API's @MinLength for a new password. */
export const PASSWORD_MIN_LENGTH = 8;

// The API's @Matches counts only these letters (no ё, Turkish or Persian ones).
const HAS_LETTER = /[A-Za-zА-Яа-я]/;
const HAS_DIGIT = /\d/;

/** Body of POST /auth/change-password; the API refuses any other field. */
export interface ChangePasswordDto {
  currentPassword: string;
  newPassword: string;
  confirmPassword: string;
}

/** Why a password change was refused, or would be. */
export type PasswordChangeProblem =
  | 'currentWrong'
  | 'mismatch'
  | 'tooShort'
  | 'weak'
  | 'unknown';

/** The check the API runs on the new password, run before sending it. */
export function newPasswordProblem(
  newPassword: string,
  confirmPassword: string,
): Exclude<PasswordChangeProblem, 'currentWrong' | 'unknown'> | null {
  if (newPassword.length < PASSWORD_MIN_LENGTH) return 'tooShort';
  if (!HAS_LETTER.test(newPassword) || !HAS_DIGIT.test(newPassword)) return 'weak';
  if (newPassword !== confirmPassword) return 'mismatch';
  return null;
}

// Fragments of the API's messages: AuthService.changePassword throws the first
// two as plain strings, the ValidationPipe sends the others as an array.
const MESSAGE_PROBLEMS: ReadonlyArray<[string, PasswordChangeProblem]> = [
  ['current password is incorrect', 'currentWrong'],
  ['confirmation do not match', 'mismatch'],
  ['must be longer than or equal to', 'tooShort'],
  ['at least one letter and one digit', 'weak'],
];

/** Reads the reason out of a refused POST /auth/change-password. */
export function changePasswordProblem(status: number | undefined, body: unknown): PasswordChangeProblem {
  if (status !== 400 || typeof body !== 'object' || body === null) return 'unknown';
  const raw = (body as { message?: unknown }).message;
  const messages = (Array.isArray(raw) ? raw : [raw])
    .filter((m): m is string => typeof m === 'string')
    .map((m) => m.toLowerCase());
  const match = MESSAGE_PROBLEMS.find(([fragment]) => messages.some((m) => m.includes(fragment)));
  return match ? match[1] : 'unknown';
}
