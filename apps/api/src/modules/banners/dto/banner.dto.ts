import { ApiPropertyOptional, PartialType } from '@nestjs/swagger';
import { Transform, type TransformFnParams } from 'class-transformer';
import {
  ArrayUnique, IsArray, IsBoolean, IsIn, IsInt, IsISO8601, IsOptional, IsString,
  MaxLength, Min, Validate, ValidatorConstraint, type ValidatorConstraintInterface,
} from 'class-validator';
import { BANNER_TITLE_MAX, CONTENT_LANGS, parseBannerLink } from '@zarify/shared-types';

// The admin sends banners as multipart form data, so every field arrives as a
// string. The transforms read the raw value (`obj[key]`): implicit conversion
// has already turned 'false' into true by the time `value` gets here.

/** Trims; an empty string becomes null, which clears the field on update. */
const blankToNull = ({ obj, key }: TransformFnParams) => {
  const raw = obj[key];
  if (typeof raw !== 'string') return raw;
  const trimmed = raw.trim();
  return trimmed === '' ? null : trimmed;
};

const toBoolean = ({ obj, key }: TransformFnParams) => obj[key] === true || obj[key] === 'true';

/** 'ru,en' (or repeated form fields) → ['ru', 'en']; '' → [] (everyone). */
const toLanguages = ({ obj, key }: TransformFnParams) => {
  const raw = obj[key];
  const parts = Array.isArray(raw) ? raw : typeof raw === 'string' ? raw.split(',') : raw;
  return Array.isArray(parts) ? parts.map((p) => String(p).trim()).filter(Boolean) : parts;
};

@ValidatorConstraint({ name: 'bannerLink' })
class BannerLinkConstraint implements ValidatorConstraintInterface {
  validate(value: unknown) {
    return typeof value === 'string' && parseBannerLink(value) !== null;
  }

  defaultMessage() {
    return 'linkUrl must be a store link (/product/…, /catalog/list?…) or an http(s) web address';
  }
}

export class CreateBannerDto {
  @ApiPropertyOptional({ example: 'Autumn sale', description: 'Alt text and the admin name' })
  @IsOptional()
  @Transform(blankToNull)
  @IsString()
  @MaxLength(BANNER_TITLE_MAX)
  title?: string | null;

  @ApiPropertyOptional({ example: '/catalog/list?categoryId=3f1c…' })
  @IsOptional()
  @Transform(blankToNull)
  @Validate(BannerLinkConstraint)
  linkUrl?: string | null;

  @ApiPropertyOptional({ example: 'ru,en', description: 'Content languages, comma-separated; empty = everyone' })
  @IsOptional()
  @Transform(toLanguages)
  @IsArray()
  @ArrayUnique()
  @IsIn(CONTENT_LANGS, { each: true })
  languages?: string[];

  @ApiPropertyOptional({ example: '2026-11-01T00:00:00.000Z', description: 'Empty = from now on' })
  @IsOptional()
  @Transform(blankToNull)
  @IsISO8601({ strict: true })
  startsAt?: string | null;

  @ApiPropertyOptional({ example: '2026-11-12T00:00:00.000Z', description: 'Empty = no end' })
  @IsOptional()
  @Transform(blankToNull)
  @IsISO8601({ strict: true })
  endsAt?: string | null;

  @ApiPropertyOptional({ example: 0 })
  @IsOptional()
  @IsInt()
  @Min(0)
  sortOrder?: number;

  @ApiPropertyOptional({ example: true })
  @IsOptional()
  @Transform(toBoolean)
  @IsBoolean()
  isActive?: boolean;
}

export class UpdateBannerDto extends PartialType(CreateBannerDto) {
  @ApiPropertyOptional({ example: false, description: 'Drop the phone picture; phones then show the wide one' })
  @IsOptional()
  @Transform(toBoolean)
  @IsBoolean()
  removeMobileImage?: boolean;
}
