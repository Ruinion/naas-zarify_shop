import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import {
  ArrayMaxSize,
  ArrayMinSize,
  IsArray,
  IsBoolean,
  IsEmail,
  IsEnum,
  IsIn,
  IsNotEmpty,
  IsOptional,
  IsString,
  IsUrl,
  Matches,
  MaxLength,
  MinLength,
  ValidateIf,
} from 'class-validator';
import {
  SHOP_PHOTOS_MAX,
  SHOP_PHOTOS_MIN,
  SIGNUP_COUNTRIES,
  type CancelRegistrationDto as CancelRegistrationBody,
  type SignupCountry,
} from '@zarify/shared-types';

export enum AccountType {
  INDIVIDUAL = 'INDIVIDUAL',
  LEGAL = 'LEGAL',
}

export class RegisterDto {
  /** Personal (INDIVIDUAL) or company / sole proprietor (LEGAL). Both await approval. */
  @ApiProperty({ enum: AccountType, example: 'LEGAL' })
  @IsEnum(AccountType)
  accountType: AccountType;

  @ApiProperty({ enum: SIGNUP_COUNTRIES, example: 'RU', description: 'Sign-up country: phone mask and tax-number rules' })
  @IsIn(SIGNUP_COUNTRIES as unknown as string[])
  country: SignupCountry;

  @ApiProperty({ example: 'buyer@example.com' })
  @IsEmail()
  email: string;

  @ApiProperty({ example: 'MyPass123', description: 'Min 8 chars, must contain letters and digits' })
  @IsString()
  @MinLength(8)
  @Matches(/^(?=.*[A-Za-zА-Яа-я])(?=.*\d).+$/, {
    message: 'Password must contain at least one letter and one digit',
  })
  password: string;

  @ApiPropertyOptional({ example: 'Иван Иванов', description: 'Display name (especially for personal accounts)' })
  @IsOptional()
  @IsString()
  @MaxLength(200)
  fullName?: string;

  // ─── Legal entity / ИП fields ───
  // The server looks the tax number up in the state register and stores the
  // register's company data; companyName counts only while the register is
  // unavailable (the account then stays unverified at the company level).

  @ApiPropertyOptional({ example: '7707083893', description: 'ИНН / УНП / VKN / … — required for LEGAL; format checked per country in the service' })
  @ValidateIf((o) => o.accountType === AccountType.LEGAL)
  @IsNotEmpty({ message: 'Tax number is required for business accounts' })
  @IsString()
  @MaxLength(32)
  inn?: string;

  @ApiPropertyOptional({ example: 'ООО «Оптторг»', description: 'Used only when the state register is unavailable' })
  @IsOptional()
  @IsString()
  @MaxLength(300)
  companyName?: string;

  // ─── Shared fields ───

  @ApiProperty({ example: '+7 (999) 123-45-67', description: 'Must match the country; stored as E.164' })
  @IsString()
  @IsNotEmpty({ message: 'Phone is required' })
  @MaxLength(32)
  phone: string;

  @ApiProperty({
    type: [String],
    description: `Shop photo URLs from POST /auth/register/photos (${SHOP_PHOTOS_MIN}–${SHOP_PHOTOS_MAX})`,
    example: [
      'https://cdn.example/shop-photos/pending/a.webp',
      'https://cdn.example/shop-photos/pending/b.webp',
    ],
  })
  @IsArray()
  @ArrayMinSize(SHOP_PHOTOS_MIN)
  @ArrayMaxSize(SHOP_PHOTOS_MAX)
  @IsUrl({}, { each: true })
  shopPhotoUrls: string[];

  // ─── Consent fields ───
  // All three must be true; the service refuses with CONSENT_REQUIRED otherwise.

  @ApiProperty({ description: 'Read the privacy policy (/privacy)' })
  @IsOptional()
  @IsBoolean()
  consentPersonalData?: boolean;

  @ApiProperty({ description: 'Consent to personal-data processing, a separate document (/consent)' })
  @IsOptional()
  @IsBoolean()
  consentProcessing?: boolean;

  @ApiProperty({ description: 'Accepted the terms of use (/terms) and the agency agreement (/offer)' })
  @IsOptional()
  @IsBoolean()
  consentOffer?: boolean;
}

/** Body of POST /auth/resubmit — credentials + replacement shop photos. */
export class ResubmitRegistrationDto {
  @ApiProperty({ example: 'buyer@example.com' })
  @IsEmail()
  email: string;

  @ApiProperty({ example: 'MyPass123' })
  @IsString()
  @MinLength(8)
  password: string;

  @ApiPropertyOptional({ example: 'Иван Иванов' })
  @IsOptional()
  @IsString()
  @MaxLength(200)
  fullName?: string;

  @ApiProperty({
    type: [String],
    description: `Replacement shop photos (${SHOP_PHOTOS_MIN}–${SHOP_PHOTOS_MAX})`,
  })
  @IsArray()
  @ArrayMinSize(SHOP_PHOTOS_MIN)
  @ArrayMaxSize(SHOP_PHOTOS_MAX)
  @IsUrl({}, { each: true })
  shopPhotoUrls: string[];
}

/** Body of POST /auth/cancel-registration — the applicant's own credentials. */
export class CancelRegistrationDto implements CancelRegistrationBody {
  @ApiProperty({ example: 'buyer@example.com' })
  @IsEmail()
  email: string;

  @ApiProperty({ example: 'MyPass123' })
  @IsString()
  @MinLength(1)
  @MaxLength(200)
  password: string;
}
