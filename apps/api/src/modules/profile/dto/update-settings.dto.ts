import { ApiPropertyOptional } from '@nestjs/swagger';
import { IsEnum, IsOptional } from 'class-validator';
import { Language, Currency } from '@prisma/client';

export class UpdateSettingsDto {
  @ApiPropertyOptional({ enum: Language, example: 'RU' })
  @IsOptional()
  @IsEnum(Language)
  language?: Language;

  @ApiPropertyOptional({ enum: Currency, example: 'RUB' })
  @IsOptional()
  @IsEnum(Currency)
  currency?: Currency;
}
