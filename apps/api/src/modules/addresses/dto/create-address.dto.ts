import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { IsBoolean, IsEnum, IsNotEmpty, IsNumber, IsOptional, IsString, Max, Min } from 'class-validator';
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

  // The point of the gate/entrance: from the standardised suggestion or a pin
  // on the map. Optional; `null` on PATCH clears it. Both or neither.
  @ApiPropertyOptional({ example: 55.7596, nullable: true, description: 'WGS-84 latitude' })
  @IsOptional()
  @IsNumber()
  @Min(-90)
  @Max(90)
  latitude?: number | null;

  @ApiPropertyOptional({ example: 37.6097, nullable: true, description: 'WGS-84 longitude' })
  @IsOptional()
  @IsNumber()
  @Min(-180)
  @Max(180)
  longitude?: number | null;
}
