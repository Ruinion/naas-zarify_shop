import {
  CONTENT_LANGS,
  companySignupVerdict,
  formatPhoneInput,
  formatStoredPhone,
  isSignupCountry,
  isValidByUnp,
  isValidRuInn,
  isValidTaxId,
  normalizeAnyPhone,
  normalizePhone,
  phoneBelongsToCountry,
  REGISTRATION_COUNTRIES,
  SIGNUP_COUNTRIES,
  type CompanyStatus,
} from '@zarify/shared-types';

// The sign-up rules live in packages/shared-types so the API, web and mobile
// agree; they are tested here because that package has no test runner.

describe('registration countries', () => {
  it('enables exactly the sign-up countries', () => {
    const enabled = REGISTRATION_COUNTRIES.filter((c) => c.enabled).map((c) => c.code);
    expect(enabled).toEqual([...SIGNUP_COUNTRIES]);
  });

  it('names every country in every content language', () => {
    for (const country of REGISTRATION_COUNTRIES) {
      for (const lang of CONTENT_LANGS) {
        expect(country.names[lang]).toBeTruthy();
      }
    }
  });

  it('recognises only enabled countries as sign-up countries', () => {
    expect(isSignupCountry('RU')).toBe(true);
    expect(isSignupCountry('BY')).toBe(true);
    expect(isSignupCountry('TR')).toBe(true);
    expect(isSignupCountry('AF')).toBe(true);
    expect(isSignupCountry('CN')).toBe(true);
    expect(isSignupCountry('KZ')).toBe(false);
    expect(isSignupCountry(undefined)).toBe(false);
  });
});

describe('Russian ИНН', () => {
  it.each(['7707083893', '7736207543', '500100732259'])('accepts %s (valid check digits)', (inn) => {
    expect(isValidRuInn(inn)).toBe(true);
  });

  it.each([
    ['7707083894', 'wrong check digit'],
    ['500100732258', 'wrong 12th digit'],
    ['500100732269', 'wrong 11th digit'],
    ['770708389', '9 digits'],
    ['77070838931', '11 digits'],
    ['77070838a3', 'a letter'],
    ['', 'empty'],
  ])('rejects %s (%s)', (inn) => {
    expect(isValidRuInn(inn)).toBe(false);
  });
});

describe('Belarusian УНП', () => {
  it('accepts 9 digits', () => expect(isValidByUnp('190657494')).toBe(true));
  it.each(['19065749', '1906574940', '19065749a'])('rejects %s', (unp) => expect(isValidByUnp(unp)).toBe(false));
  it('dispatches by country', () => {
    expect(isValidTaxId('RU', '7707083893')).toBe(true);
    expect(isValidTaxId('BY', '7707083893')).toBe(false);
    expect(isValidTaxId('BY', '190657494')).toBe(true);
    expect(isValidTaxId('TR', '1234567890')).toBe(true);
    expect(isValidTaxId('TR', '123456789')).toBe(false);
    expect(isValidTaxId('CN', '91110000000000000X')).toBe(true);
    expect(isValidTaxId('CN', '9111000000000000')).toBe(false);
    expect(isValidTaxId('AF', '123456789')).toBe(true);
    expect(isValidTaxId('AF', '12345678')).toBe(false);
  });
});

describe('company sign-up verdict', () => {
  it.each<[CompanyStatus, string]>([
    ['ACTIVE', 'VERIFIED'],
    ['LIQUIDATED', 'BLOCKED'],
    ['LIQUIDATING', 'BLOCKED'],
    ['BANKRUPT', 'BLOCKED'],
    ['REORGANIZING', 'REVIEW'],
    ['SUSPENDED', 'REVIEW'],
    ['UNKNOWN', 'REVIEW'],
  ])('%s → %s', (status, verdict) => {
    expect(companySignupVerdict({ status })).toBe(verdict);
  });
});

describe('phones', () => {
  describe('Russia', () => {
    it.each([
      '+7 (999) 123-45-67',
      '+79991234567',
      '89991234567',
      '79991234567',
      '9991234567',
      '8 (999) 123 45 67',
    ])('normalises %s', (raw) => {
      expect(normalizePhone('RU', raw)).toBe('+79991234567');
    });

    it('accepts city numbers such as Saint Petersburg (812)', () => {
      expect(normalizePhone('RU', '+7 (812) 345-67-89')).toBe('+78123456789');
    });

    it.each([
      ['+7 (999) 123-45-6', 'incomplete'],
      ['+7 (199) 123-45-67', 'no such area code'],
      ['+375291234567', 'a Belarusian number'],
      ['', 'empty'],
    ])('rejects %s (%s)', (raw) => {
      expect(normalizePhone('RU', raw)).toBeNull();
    });

    it('masks while typing', () => {
      expect(formatPhoneInput('RU', '+7 9')).toBe('+7 (9');
      expect(formatPhoneInput('RU', '+7 (999')).toBe('+7 (999');
      expect(formatPhoneInput('RU', '+7 (999) 1234')).toBe('+7 (999) 123-4');
      expect(formatPhoneInput('RU', '89991234567')).toBe('+7 (999) 123-45-67');
      expect(formatPhoneInput('RU', '+7 (999) 123-45-6789')).toBe('+7 (999) 123-45-67');
    });

    it('lets backspace remove the closing bracket', () => {
      // Deleting ")" from "+7 (999) 1" leaves "+7 (999 1": the digits stay.
      expect(formatPhoneInput('RU', '+7 (999')).toBe('+7 (999');
      expect(formatPhoneInput('RU', '+7 (99')).toBe('+7 (99');
    });

    it.each([
      ['+7 +7 999 123-45-67', 'a full number pasted after the "+7 " the field starts with'],
      ['+7 89991234567', 'a domestic number pasted after "+7 "'],
      ['+7 +79991234567', 'an E.164 number pasted after "+7 "'],
    ])('reads %s (%s)', (raw) => {
      expect(normalizePhone('RU', raw)).toBe('+79991234567');
      expect(formatPhoneInput('RU', raw)).toBe('+7 (999) 123-45-67');
    });

    it('rejects a number with an extra digit instead of cutting it', () => {
      expect(normalizePhone('RU', '+7 999 123 45 678')).toBeNull();
      expect(normalizePhone('RU', '+7 (812) 345-67-899')).toBeNull();
      // …and the extra digit does not shift a Saint Petersburg number.
      expect(formatPhoneInput('RU', '+7 (812) 345-67-899')).toBe('+7 (812) 345-67-89');
    });

    it('clears when everything after the prefix is deleted', () => {
      expect(formatPhoneInput('RU', '+7 ')).toBe('');
      expect(formatPhoneInput('RU', '')).toBe('');
    });
  });

  describe('Belarus', () => {
    it.each([
      '+375 (29) 123-45-67',
      '+375291234567',
      '375291234567',
      '80291234567',
      '291234567',
    ])('normalises %s', (raw) => {
      expect(normalizePhone('BY', raw)).toBe('+375291234567');
    });

    it('accepts Minsk city numbers (17)', () => {
      expect(normalizePhone('BY', '+375 (17) 123-45-67')).toBe('+375171234567');
    });

    it.each([
      ['+375 (99) 123-45-67', 'no such operator code'],
      ['+375 (29) 123-45', 'incomplete'],
      ['+79991234567', 'a Russian number'],
    ])('rejects %s (%s)', (raw) => {
      expect(normalizePhone('BY', raw)).toBeNull();
    });

    it('masks while typing', () => {
      expect(formatPhoneInput('BY', '+375 2')).toBe('+375 (2');
      expect(formatPhoneInput('BY', '+375 (29')).toBe('+375 (29');
      expect(formatPhoneInput('BY', '+375 (29) 12')).toBe('+375 (29) 12');
      expect(formatPhoneInput('BY', '80291234567')).toBe('+375 (29) 123-45-67');
    });

    it.each(['+375 +375 29 123-45-67', '+375 80291234567'])('reads %s pasted after "+375 "', (raw) => {
      expect(normalizePhone('BY', raw)).toBe('+375291234567');
    });

    it('rejects an extra digit', () => {
      expect(normalizePhone('BY', '+375 (29) 123-45-678')).toBeNull();
    });
  });

  describe('Turkey', () => {
    it.each(['+90 532 123 45 67', '+905321234567', '905321234567', '5321234567'])(
      'normalises %s',
      (raw) => {
        expect(normalizePhone('TR', raw)).toBe('+905321234567');
      },
    );

    it.each([
      ['+90 432 123 45 67', 'landline prefix'],
      ['+90 532 123 45', 'incomplete'],
      ['+79991234567', 'a Russian number'],
    ])('rejects %s (%s)', (raw) => {
      expect(normalizePhone('TR', raw)).toBeNull();
    });

    it('masks while typing', () => {
      expect(formatPhoneInput('TR', '+90 5')).toBe('+90 5');
      expect(formatPhoneInput('TR', '+90 532 1')).toBe('+90 532 1');
      expect(formatPhoneInput('TR', '5321234567')).toBe('+90 532 123 45 67');
    });

    it('rejects an extra digit', () => {
      expect(normalizePhone('TR', '+90 532 123 45 678')).toBeNull();
    });
  });

  describe('Afghanistan', () => {
    it.each(['+93 70 123 4567', '+93701234567', '93701234567', '701234567'])(
      'normalises %s',
      (raw) => {
        expect(normalizePhone('AF', raw)).toBe('+93701234567');
      },
    );

    it.each([
      ['+93 20 123 4567', 'non-mobile prefix'],
      ['+93 70 123 45', 'incomplete'],
      ['+79991234567', 'a Russian number'],
    ])('rejects %s (%s)', (raw) => {
      expect(normalizePhone('AF', raw)).toBeNull();
    });

    it('masks while typing', () => {
      expect(formatPhoneInput('AF', '+93 7')).toBe('+93 7');
      expect(formatPhoneInput('AF', '+93 70 1')).toBe('+93 70 1');
      expect(formatPhoneInput('AF', '701234567')).toBe('+93 70 123 4567');
    });
  });

  describe('China', () => {
    it.each(['+86 138 0013 8000', '+8613800138000', '8613800138000', '13800138000'])(
      'normalises %s',
      (raw) => {
        expect(normalizePhone('CN', raw)).toBe('+8613800138000');
      },
    );

    it.each([
      ['+86 038 0013 8000', 'non-mobile prefix'],
      ['+86 138 0013 80', 'incomplete'],
      ['+79991234567', 'a Russian number'],
    ])('rejects %s (%s)', (raw) => {
      expect(normalizePhone('CN', raw)).toBeNull();
    });

    it('masks while typing', () => {
      expect(formatPhoneInput('CN', '+86 1')).toBe('+86 1');
      expect(formatPhoneInput('CN', '+86 138 0')).toBe('+86 138 0');
      expect(formatPhoneInput('CN', '13800138000')).toBe('+86 138 0013 8000');
    });
  });

  it('finds the country of a number', () => {
    expect(normalizeAnyPhone('8 (999) 123-45-67')).toBe('+79991234567');
    expect(normalizeAnyPhone('+375 29 123 45 67')).toBe('+375291234567');
    expect(normalizeAnyPhone('+90 555 123 45 67')).toBe('+905551234567');
    expect(normalizeAnyPhone('+93 70 123 4567')).toBe('+93701234567');
    expect(normalizeAnyPhone('+86 138 0013 8000')).toBe('+8613800138000');
    expect(normalizeAnyPhone('+1 555 000 1212')).toBeNull();
  });

  it('checks that a phone belongs to the chosen country', () => {
    expect(phoneBelongsToCountry('RU', '+7 (999) 123-45-67')).toBe(true);
    expect(phoneBelongsToCountry('BY', '+7 (999) 123-45-67')).toBe(false);
    expect(phoneBelongsToCountry('TR', '+90 532 123 45 67')).toBe(true);
    expect(phoneBelongsToCountry('AF', '+93 70 123 4567')).toBe(true);
    expect(phoneBelongsToCountry('CN', '+86 138 0013 8000')).toBe(true);
    expect(phoneBelongsToCountry('CN', '+90 532 123 45 67')).toBe(false);
  });

  it('formats stored numbers for display', () => {
    expect(formatStoredPhone('+79991234567')).toBe('+7 (999) 123-45-67');
    expect(formatStoredPhone('+375291234567')).toBe('+375 (29) 123-45-67');
    expect(formatStoredPhone('+905321234567')).toBe('+90 532 123 45 67');
    expect(formatStoredPhone('+93701234567')).toBe('+93 70 123 4567');
    expect(formatStoredPhone('+8613800138000')).toBe('+86 138 0013 8000');
    expect(formatStoredPhone('+90 555 000')).toBe('+90 555 000');
    expect(formatStoredPhone(null)).toBe('');
  });
});
