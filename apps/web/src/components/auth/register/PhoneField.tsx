'use client';

import { Input, Label } from '@zarify/ui';
import { PHONE_PLACEHOLDERS, formatPhoneInput, phonePrefix, type SignupCountry } from '@zarify/shared-types';

interface PhoneFieldProps {
  id: string;
  label: string;
  country: SignupCountry;
  value: string;
  onChange: (value: string) => void;
  error?: string;
}

/** Phone input with the sign-up country's mask, e.g. +7 (999) 123-45-67. */
export function PhoneField({ id, label, country, value, onChange, error }: PhoneFieldProps) {
  return (
    <div className="space-y-1.5">
      <Label htmlFor={id}>{label} *</Label>
      <Input
        id={id}
        type="tel"
        inputMode="tel"
        autoComplete="tel"
        value={value}
        // Start with the calling code so the user only types the national number.
        onFocus={() => {
          if (!value) onChange(`${phonePrefix(country)} `);
        }}
        onChange={(e) => onChange(formatPhoneInput(country, e.target.value))}
        placeholder={PHONE_PLACEHOLDERS[country]}
        aria-invalid={!!error}
      />
      {error && <p className="text-xs text-error">{error}</p>}
    </div>
  );
}
