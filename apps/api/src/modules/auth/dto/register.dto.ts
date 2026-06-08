import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import {
  IsBoolean,
  IsEmail,
  IsEnum,
  IsNotEmpty,
  IsOptional,
  IsString,
  Matches,
  MinLength,
  ValidateIf,
} from 'class-validator';

export enum AccountType {
  INDIVIDUAL = 'INDIVIDUAL',
  LEGAL = 'LEGAL',
}

const LETTERS_PATTERN = /^[а-яёА-ЯЁa-zA-Z\s\-']+$/;

export class RegisterDto {
  @ApiProperty({ enum: AccountType, example: 'INDIVIDUAL' })
  @IsEnum(AccountType)
  accountType: AccountType;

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

  // ─── Legal entity fields ───

  @ApiPropertyOptional({ example: 'ООО «Оптторг»' })
  @ValidateIf((o) => o.accountType === AccountType.LEGAL)
  @IsNotEmpty({ message: 'Company name is required for legal entities' })
  @IsString()
  companyName?: string;

  @ApiPropertyOptional({ example: '7701234567' })
  @ValidateIf((o) => o.accountType === AccountType.LEGAL)
  @IsNotEmpty({ message: 'INN is required for legal entities' })
  @IsString()
  @Matches(/^\d{10}$|^\d{12}$/, { message: 'INN must be 10 or 12 digits' })
  inn?: string;

  // ─── Shared fields ───

  @ApiPropertyOptional({ example: '+7 (999) 123-45-67' })
  @IsOptional()
  @IsString()
  phone?: string;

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
