import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { PaymentPurpose } from '@prisma/client';
import { Type } from 'class-transformer';
import {
  IsBoolean,
  IsDateString,
  IsEnum,
  IsIn,
  IsNotEmpty,
  IsNumber,
  IsOptional,
  IsPositive,
  IsString,
  Max,
  MaxLength,
  Min,
} from 'class-validator';
import { IsMoney } from '../../../common/validation/is-money';

/** Bounds for a single money input; well above any wholesale order. */
const MAX_MONEY = 10_000_000_000;

export class CreatePaymentDto {
  @ApiProperty({ example: 'yookassa' })
  @IsString()
  @IsNotEmpty()
  @MaxLength(64)
  methodCode: string;

  @ApiPropertyOptional({
    description: 'Where a hosted checkout returns the buyer; must match PAYMENT_RETURN_URL_PREFIXES',
    example: 'zarify://orders/<id>/pay',
  })
  @IsOptional()
  @IsString()
  @MaxLength(2048)
  returnUrl?: string;
}

export class RecordManualPaymentDto {
  @ApiProperty({ description: 'RUB received', example: 500 })
  @Type(() => Number)
  @IsNumber()
  @IsMoney()
  @IsPositive()
  @Max(MAX_MONEY)
  amount: number;

  @ApiPropertyOptional({ enum: PaymentPurpose, description: "Defaults to the order's current stage" })
  @IsOptional()
  @IsEnum(PaymentPurpose)
  purpose?: PaymentPurpose;

  @ApiProperty({ description: 'Bank payment-order number or similar', example: 'п/п № 123' })
  @IsString()
  @IsNotEmpty()
  @MaxLength(200)
  reference: string;

  @ApiPropertyOptional({ description: 'When the money arrived (ISO date); defaults to now' })
  @IsOptional()
  @IsDateString()
  receivedAt?: string;

  @ApiPropertyOptional({
    description: 'Record it even above what is owed (the money really arrived); the order then reads as overpaid',
  })
  @IsOptional()
  @IsBoolean()
  allowOverpayment?: boolean;
}

export class MarkReceivedDto {
  @ApiProperty({ example: 'п/п № 123' })
  @IsString()
  @IsNotEmpty()
  @MaxLength(200)
  reference: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsDateString()
  receivedAt?: string;
}

export class CompleteTestCheckoutDto {
  @IsString()
  @MaxLength(128)
  sig: string;

  @IsIn(['pay', 'decline'])
  outcome: 'pay' | 'decline';
}

export class UpdatePaymentSettingsDto {
  @ApiProperty({ description: 'Deposit share of the estimated total, 0–100', example: 5 })
  @Type(() => Number)
  @IsNumber()
  @IsMoney({ message: 'depositPercent must have at most 2 decimals' })
  @Min(0)
  @Max(100)
  depositPercent: number;
}
