import { ApiPropertyOptional } from '@nestjs/swagger';
import { Transform, type TransformFnParams } from 'class-transformer';
import {
  IsOptional, IsString, MaxLength, Validate, ValidatorConstraint,
  type ValidationArguments, type ValidatorConstraintInterface,
} from 'class-validator';
import { CONTACT_INPUT_MAX, normalizeContact, type ContactField } from '@zarify/shared-types';

/** Trims; an empty string becomes null, which switches that channel off. */
const blankToNull = ({ value }: TransformFnParams) => {
  if (typeof value !== 'string') return value;
  const trimmed = value.trim();
  return trimmed === '' ? null : trimmed;
};

const FORMAT: Record<ContactField, string> = {
  telegram: 'a Telegram username (5–32 letters, digits or _) or a phone with its country code, like +79991234567',
  whatsapp: 'a phone with its country code, like +79991234567',
  wechatId: 'a WeChat ID (6–20 letters, digits, _ or -, starting with a letter) or a phone like +8613812345678',
  instagram: 'an Instagram username or an instagram.com link',
  facebook: 'a Facebook page slug or a facebook.com link',
  telegramChannel: 'a public Telegram channel username (@name or a t.me link)',
  vkontakte: 'a VK page slug or a vk.com link',
};

@ValidatorConstraint({ name: 'contact' })
class ContactConstraint implements ValidatorConstraintInterface {
  validate(value: unknown, args: ValidationArguments) {
    const [field] = args.constraints as [ContactField];
    return typeof value === 'string' && normalizeContact(field, value) !== null;
  }

  defaultMessage(args: ValidationArguments) {
    const [field] = args.constraints as [ContactField];
    return `${args.property} must be ${FORMAT[field]}`;
  }
}

/** Fields left out keep their value; null or "" switches that channel off. */
export class UpdateContactsDto {
  @ApiPropertyOptional({ example: '@naas_support', description: 'Telegram DM: username or +phone' })
  @IsOptional()
  @Transform(blankToNull)
  @IsString()
  @MaxLength(CONTACT_INPUT_MAX)
  @Validate(ContactConstraint, ['telegram'])
  telegram?: string | null;

  @ApiPropertyOptional({ example: '+79991234567' })
  @IsOptional()
  @Transform(blankToNull)
  @IsString()
  @MaxLength(CONTACT_INPUT_MAX)
  @Validate(ContactConstraint, ['whatsapp'])
  whatsapp?: string | null;

  @ApiPropertyOptional({ example: 'naas-zarify' })
  @IsOptional()
  @Transform(blankToNull)
  @IsString()
  @MaxLength(CONTACT_INPUT_MAX)
  @Validate(ContactConstraint, ['wechatId'])
  wechatId?: string | null;

  @ApiPropertyOptional({ example: 'naas_zarify' })
  @IsOptional()
  @Transform(blankToNull)
  @IsString()
  @MaxLength(CONTACT_INPUT_MAX)
  @Validate(ContactConstraint, ['instagram'])
  instagram?: string | null;

  @ApiPropertyOptional({ example: 'NaasZarify' })
  @IsOptional()
  @Transform(blankToNull)
  @IsString()
  @MaxLength(CONTACT_INPUT_MAX)
  @Validate(ContactConstraint, ['facebook'])
  facebook?: string | null;

  @ApiPropertyOptional({ example: 'naas_zarify', description: 'Public Telegram channel (not the DM handle)' })
  @IsOptional()
  @Transform(blankToNull)
  @IsString()
  @MaxLength(CONTACT_INPUT_MAX)
  @Validate(ContactConstraint, ['telegramChannel'])
  telegramChannel?: string | null;

  @ApiPropertyOptional({ example: 'naas_zarify' })
  @IsOptional()
  @Transform(blankToNull)
  @IsString()
  @MaxLength(CONTACT_INPUT_MAX)
  @Validate(ContactConstraint, ['vkontakte'])
  vkontakte?: string | null;
}
