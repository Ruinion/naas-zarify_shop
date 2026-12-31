import { ApiProperty } from '@nestjs/swagger';
import { IsEnum, IsString, Length } from 'class-validator';
import { Country } from '@prisma/client';

/** Query of GET /addresses/suggest and GET /addresses/resolve. */
export class AddressSuggestQueryDto {
  @ApiProperty({ enum: Country, example: 'RU', description: 'Suggestions are limited to this country' })
  @IsEnum(Country)
  country: Country;

  @ApiProperty({ example: 'Москва Тверская 12', description: 'Free text (suggest) or the full address of a suggestion (resolve)' })
  @IsString()
  @Length(2, 300)
  q: string;
}
