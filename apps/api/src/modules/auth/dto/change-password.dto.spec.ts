import { BadRequestException, ValidationPipe } from '@nestjs/common';
import { changePasswordProblem } from '@zarify/shared-types';
import { ChangePasswordDto } from './change-password.dto';

// The options of the global pipe in main.ts.
const pipe = new ValidationPipe({
  whitelist: true,
  forbidNonWhitelisted: true,
  transform: true,
  transformOptions: { enableImplicitConversion: true },
});

function validate(body: unknown): Promise<unknown> {
  return pipe.transform(body, { type: 'body', metatype: ChangePasswordDto });
}

async function refusalOf(body: unknown): Promise<{ status: number; body: { message: string[] } }> {
  try {
    await validate(body);
  } catch (err) {
    if (err instanceof BadRequestException) {
      return { status: err.getStatus(), body: err.getResponse() as { message: string[] } };
    }
    throw err;
  }
  throw new Error('expected the body to be refused');
}

describe('POST /auth/change-password body', () => {
  it('accepts the current password, the new one and its confirmation', async () => {
    const body = { currentPassword: 'OldPass123', newPassword: 'NewPass456', confirmPassword: 'NewPass456' };

    await expect(validate(body)).resolves.toBeInstanceOf(ChangePasswordDto);
  });

  it('refuses the { oldPassword, newPassword } body the web shop and the app used to send', async () => {
    const { status, body } = await refusalOf({ oldPassword: 'OldPass123', newPassword: 'NewPass456' });

    expect(status).toBe(400);
    expect(body.message).toEqual(
      expect.arrayContaining([
        'property oldPassword should not exist',
        'currentPassword must be a string',
        'confirmPassword must be a string',
      ]),
    );
  });

  it.each([
    ['Pass123', 'tooShort'],
    ['Password', 'weak'],
    ['12345678', 'weak'],
  ])('refuses the new password %s in words the clients read as %s', async (password, problem) => {
    const { status, body } = await refusalOf({
      currentPassword: 'OldPass123',
      newPassword: password,
      confirmPassword: password,
    });

    expect(changePasswordProblem(status, body)).toBe(problem);
  });
});
