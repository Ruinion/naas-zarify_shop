import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Country } from '@prisma/client';
import {
  ArrayUnique,
  IsArray,
  IsBoolean,
  IsEmail,
  IsEnum,
  IsIn,
  IsNumber,
  IsOptional,
  IsString,
  Max,
  MaxLength,
  Min,
  ValidateIf,
} from 'class-validator';

export class SetBlockedDto {
  @ApiProperty({ example: true })
  @IsBoolean()
  isBlocked: boolean;
}

const REVIEW_ACTIONS = ['APPROVE', 'REJECT', 'REQUEST_RESUBMIT'] as const;

/** PATCH /users/:id/registration — manager/owner moderation of a pending buyer. */
export class ReviewRegistrationDto {
  @ApiProperty({ enum: REVIEW_ACTIONS, example: 'APPROVE' })
  @IsIn(REVIEW_ACTIONS as unknown as string[])
  action: (typeof REVIEW_ACTIONS)[number];

  @ApiPropertyOptional({ example: 'Please retake exterior photos in daylight' })
  @IsOptional()
  @IsString()
  @MaxLength(1000)
  note?: string;
}

/** PATCH /users/addresses/:id/coordinates: a map pin, or null to remove it. */
export class SetCoordinatesDto {
  @ApiProperty({ example: 55.7558, nullable: true, type: Number })
  @ValidateIf((o: SetCoordinatesDto) => o.latitude !== null)
  @IsNumber({ allowNaN: false, allowInfinity: false })
  @Min(-90)
  @Max(90)
  latitude: number | null;

  @ApiProperty({ example: 37.6173, nullable: true, type: Number })
  @ValidateIf((o: SetCoordinatesDto) => o.longitude !== null)
  @IsNumber({ allowNaN: false, allowInfinity: false })
  @Min(-180)
  @Max(180)
  longitude: number | null;
}

/** POST /users/staff (owner): a new manager account. */
export class CreateStaffDto {
  @ApiProperty({ example: 'manager.by@naas-zarify.com' })
  @IsEmail()
  @MaxLength(254)
  email: string;

  @ApiPropertyOptional({ example: 'Иванов Иван' })
  @IsOptional()
  @IsString()
  @MaxLength(200)
  fullName?: string;

  @ApiPropertyOptional({ example: '+375291234567' })
  @IsOptional()
  @IsString()
  @MaxLength(32)
  phone?: string;

  @ApiProperty({ enum: Country, isArray: true, example: ['BY'] })
  @IsArray()
  @ArrayUnique()
  @IsEnum(Country, { each: true })
  countries: Country[];
}

/** PATCH /users/:id/countries (owner): the countries a manager works with. */
export class UpdateStaffCountriesDto {
  @ApiProperty({ enum: Country, isArray: true, example: ['RU', 'BY'] })
  @IsArray()
  @ArrayUnique()
  @IsEnum(Country, { each: true })
  countries: Country[];
}
