import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { IsBoolean, IsEnum, IsNotEmpty, IsOptional, IsString } from 'class-validator';
import { Country } from '@prisma/client';

export class CreateAddressDto {
  @ApiProperty({ enum: Country, example: 'RU' })
  @IsEnum(Country)
  country: Country;

  @ApiProperty({ example: 'Москва' })
  @IsString()
  @IsNotEmpty()
  city: string;

  @ApiPropertyOptional({ example: 'ул. Тверская' })
  @IsOptional()
  @IsString()
  street?: string;

  @ApiPropertyOptional({ example: '12' })
  @IsOptional()
  @IsString()
  building?: string;

  @ApiPropertyOptional({ example: '45' })
  @IsOptional()
  @IsString()
  apartment?: string;

  @ApiPropertyOptional({ example: '125009' })
  @IsOptional()
  @IsString()
  zipCode?: string;

  @ApiPropertyOptional({ example: 'Офис', description: 'Label for this address' })
  @IsOptional()
  @IsString()
  label?: string;

  @ApiPropertyOptional({ example: false })
  @IsOptional()
  @IsBoolean()
  isPrimary?: boolean;
}
