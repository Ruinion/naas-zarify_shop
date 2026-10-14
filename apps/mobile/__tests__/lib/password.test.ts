import { changePasswordProblem, newPasswordProblem, PASSWORD_MIN_LENGTH } from '@zarify/shared-types';

// The password rules live in packages/shared-types so the web shop and the
// app check what the API's ChangePasswordDto checks; that package has no test
// runner, so they are tested here.

describe('newPasswordProblem', () => {
  it('accepts 8+ characters with a Latin or Cyrillic letter and a digit', () => {
    expect(newPasswordProblem('passw0rd', 'passw0rd')).toBeNull();
    expect(newPasswordProblem('пароль12', 'пароль12')).toBeNull();
  });

  it('reports a short password before anything else', () => {
    expect(PASSWORD_MIN_LENGTH).toBe(8);
    expect(newPasswordProblem('abc1234', 'abc1234')).toBe('tooShort');
    expect(newPasswordProblem('abc1234', 'different')).toBe('tooShort');
  });

  it('reports a password without a letter or without a digit as weak', () => {
    expect(newPasswordProblem('abcdefgh', 'abcdefgh')).toBe('weak');
    expect(newPasswordProblem('12345678', '12345678')).toBe('weak');
    // The API counts only Latin and Cyrillic letters.
    expect(newPasswordProblem('رمزعبور12', 'رمزعبور12')).toBe('weak');
  });

  it('reports a confirmation that differs from the new password', () => {
    expect(newPasswordProblem('passw0rd', 'passw0rd ')).toBe('mismatch');
  });
});

describe('changePasswordProblem', () => {
  const badRequest = (message: unknown) => ({ statusCode: 400, message, error: 'Bad Request' });

  it('recognises a wrong current password', () => {
    expect(changePasswordProblem(400, badRequest('Current password is incorrect'))).toBe('currentWrong');
  });

  it('recognises a confirmation that does not match', () => {
    expect(changePasswordProblem(400, badRequest('New password and confirmation do not match'))).toBe('mismatch');
  });

  it('recognises the length rule among the validation messages', () => {
    const body = badRequest([
      'newPassword must be longer than or equal to 8 characters',
      'Password must contain at least one letter and one digit',
    ]);

    expect(changePasswordProblem(400, body)).toBe('tooShort');
  });

  it('recognises the letter-and-digit rule', () => {
    const body = badRequest(['Password must contain at least one letter and one digit']);

    expect(changePasswordProblem(400, body)).toBe('weak');
  });

  it('treats any other answer as unknown', () => {
    expect(changePasswordProblem(400, badRequest(['property oldPassword should not exist']))).toBe('unknown');
    expect(changePasswordProblem(500, badRequest('Current password is incorrect'))).toBe('unknown');
    expect(changePasswordProblem(400, 'Bad Request')).toBe('unknown');
    expect(changePasswordProblem(400, null)).toBe('unknown');
    expect(changePasswordProblem(undefined, undefined)).toBe('unknown');
  });
});
