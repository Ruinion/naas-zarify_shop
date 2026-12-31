import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { AccountType, Country, PaymentProvider, PaymentPurpose } from '@prisma/client';
import { Type } from 'class-transformer';
import {
  ArrayUnique,
  IsArray,
  IsBoolean,
  IsEnum,
  IsInt,
  IsNotEmpty,
  IsNumber,
  IsObject,
  IsOptional,
  IsString,
  Matches,
  Max,
  MaxLength,
  Min,
  ValidateIf,
} from 'class-validator';
import { IsMoney } from '../../../common/validation/is-money';

const MAX_MONEY = 10_000_000_000;

/** Optional fields shared by create and update. `null` clears a field. */
abstract class PaymentMethodFieldsDto {
  @ApiPropertyOptional({ description: "Adapter preselection, e.g. YooKassa 'sbp' or 'bank_card'" })
  @IsOptional()
  @IsString()
  @MaxLength(40)
  providerMethod?: string | null;

  @ApiPropertyOptional({ enum: Country, isArray: true })
  @IsOptional()
  @IsArray()
  @ArrayUnique()
  @IsEnum(Country, { each: true })
  countries?: Country[];

  @ApiPropertyOptional({ enum: AccountType, isArray: true, description: 'Empty = everyone' })
  @IsOptional()
  @IsArray()
  @ArrayUnique()
  @IsEnum(AccountType, { each: true })
  accountTypes?: AccountType[];

  @ApiPropertyOptional({ enum: PaymentPurpose, isArray: true, description: 'Empty = both' })
  @IsOptional()
  @IsArray()
  @ArrayUnique()
  @IsEnum(PaymentPurpose, { each: true })
  purposes?: PaymentPurpose[];

  @ApiPropertyOptional({ nullable: true })
  @IsOptional()
  @Type(() => Number)
  @IsNumber()
  @IsMoney()
  @Min(0)
  @Max(MAX_MONEY)
  minAmount?: number | null;

  @ApiPropertyOptional({ nullable: true })
  @IsOptional()
  @Type(() => Number)
  @IsNumber()
  @IsMoney()
  @Min(0)
  @Max(MAX_MONEY)
  maxAmount?: number | null;

  @ApiPropertyOptional()
  @IsOptional()
  @IsBoolean()
  isEnabled?: boolean;

  @ApiPropertyOptional()
  @IsOptional()
  @IsInt()
  @Min(0)
  @Max(1000)
  sortOrder?: number;

  @ApiPropertyOptional({ nullable: true }) @IsOptional() @IsString() @MaxLength(120) nameEn?: string | null;
  @ApiPropertyOptional({ nullable: true }) @IsOptional() @IsString() @MaxLength(120) nameTr?: string | null;
  @ApiPropertyOptional({ nullable: true }) @IsOptional() @IsString() @MaxLength(120) nameFa?: string | null;
  @ApiPropertyOptional({ nullable: true }) @IsOptional() @IsString() @MaxLength(120) nameEs?: string | null;

  @ApiPropertyOptional({ nullable: true }) @IsOptional() @IsString() @MaxLength(500) description?: string | null;
  @ApiPropertyOptional({ nullable: true }) @IsOptional() @IsString() @MaxLength(500) descriptionEn?: string | null;
  @ApiPropertyOptional({ nullable: true }) @IsOptional() @IsString() @MaxLength(500) descriptionTr?: string | null;
  @ApiPropertyOptional({ nullable: true }) @IsOptional() @IsString() @MaxLength(500) descriptionFa?: string | null;
  @ApiPropertyOptional({ nullable: true }) @IsOptional() @IsString() @MaxLength(500) descriptionEs?: string | null;

  @ApiPropertyOptional({
    nullable: true,
    description: 'Non-secret provider settings, e.g. bank requisites for BANK_TRANSFER',
  })
  @IsOptional()
  @IsObject()
  settings?: Record<string, unknown> | null;
}

/** `name` (the Russian source) can be changed but never cleared. */
export class UpdatePaymentMethodDto extends PaymentMethodFieldsDto {
  @ApiPropertyOptional({ description: 'Russian source name' })
  @ValidateIf((o: UpdatePaymentMethodDto) => o.name !== undefined)
  @IsString()
  @IsNotEmpty()
  @MaxLength(120)
  name?: string;
}

export class CreatePaymentMethodDto extends PaymentMethodFieldsDto {
  @ApiProperty({ example: 'bank_transfer_tr' })
  @Matches(/^[a-z0-9_]{2,40}$/, { message: 'code must be 2–40 lowercase letters, digits or _' })
  code: string;

  @ApiProperty({ enum: PaymentProvider })
  @IsEnum(PaymentProvider)
  provider: PaymentProvider;

  @ApiProperty({ description: 'Russian source name' })
  @IsString()
  @IsNotEmpty()
  @MaxLength(120)
  name: string;
}
