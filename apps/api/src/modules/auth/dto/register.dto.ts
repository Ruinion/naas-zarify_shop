import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import {
  IsBoolean,
  IsEmail,
  IsEnum,
  IsIn,
  IsNotEmpty,
  IsOptional,
  IsString,
  Matches,
  MaxLength,
  MinLength,
  ValidateIf,
} from 'class-validator';
import { SIGNUP_COUNTRIES, type SignupCountry } from '@zarify/shared-types';

export enum AccountType {
  INDIVIDUAL = 'INDIVIDUAL',
  LEGAL = 'LEGAL',
}

const LETTERS_PATTERN = /^[а-яёА-ЯЁa-zA-Z\s\-']+$/;

export class RegisterDto {
  @ApiProperty({ enum: AccountType, example: 'INDIVIDUAL' })
  @IsEnum(AccountType)
  accountType: AccountType;

  @ApiProperty({ enum: SIGNUP_COUNTRIES, example: 'RU', description: 'Sign-up country: phone mask and tax-number rules' })
  @IsIn(SIGNUP_COUNTRIES as unknown as string[], { message: 'Sign-up is open for Russia and Belarus only' })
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

  // ─── Individual fields ───

  @ApiPropertyOptional({ example: 'Петров' })
  @ValidateIf((o) => o.accountType === AccountType.INDIVIDUAL)
  @IsNotEmpty({ message: 'Last name is required for individual accounts' })
  @IsString()
  @Matches(LETTERS_PATTERN, { message: 'Last name must contain only letters' })
  lastName?: string;

  @ApiPropertyOptional({ example: 'Иван' })
  @ValidateIf((o) => o.accountType === AccountType.INDIVIDUAL)
  @IsNotEmpty({ message: 'First name is required for individual accounts' })
  @IsString()
  @Matches(LETTERS_PATTERN, { message: 'First name must contain only letters' })
  firstName?: string;

  @ApiPropertyOptional({ example: 'Сергеевич' })
  @ValidateIf((o) => o.accountType === AccountType.INDIVIDUAL && !!o.middleName)
  @IsString()
  @Matches(LETTERS_PATTERN, { message: 'Middle name must contain only letters' })
  middleName?: string;

  // ─── Legal entity / ИП fields ───
  // The server looks the tax number up in the state register and stores the
  // register's company data; companyName counts only while the register is
  // unavailable (the account then stays unverified).

  @ApiPropertyOptional({ example: '7707083893', description: 'ИНН (Russia: 10 digits company, 12 digits ИП) or УНП (Belarus: 9 digits)' })
  @ValidateIf((o) => o.accountType === AccountType.LEGAL)
  @IsNotEmpty({ message: 'Tax number is required for business accounts' })
  @IsString()
  @Matches(/^\d{9}$|^\d{10}$|^\d{12}$/, { message: 'Tax number must be 9, 10 or 12 digits' })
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

  // ─── Consent fields ───

  @ApiPropertyOptional()
  @ValidateIf((o) => o.accountType === AccountType.INDIVIDUAL)
  @IsBoolean()
  consentPersonalData?: boolean;

  @ApiPropertyOptional()
  @ValidateIf((o) => o.accountType === AccountType.INDIVIDUAL)
  @IsBoolean()
  consentProcessing?: boolean;

  @ApiProperty()
  @IsBoolean()
  consentOffer: boolean;
}
