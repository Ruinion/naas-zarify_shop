import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import {
  ArrayMaxSize,
  IsArray,
  IsBoolean,
  IsIn,
  IsInt,
  IsNotEmpty,
  IsOptional,
  IsString,
  Max,
  MaxLength,
  Min,
  ValidateNested,
} from 'class-validator';
import { TRANSLATABLE_ENTITIES, type TranslatableEntity } from '../translations.entities';

/** The target languages. Russian is the source and is never written here. */
export const TARGET_LANGS = ['en', 'tr', 'fa', 'es'] as const;
export type TargetLang = (typeof TARGET_LANGS)[number];

/**
 * One language's worth of translation for an entity.
 *
 * A field that is absent is left alone. A field that is present but blank
 * clears the column — that is how a manager un-translates — so the fields are
 * optional but explicitly nullable, and `undefined` and `''` mean different
 * things.
 */
export class TranslationFieldsDto {
  @ApiPropertyOptional({ example: 'Construction nails' })
  @IsOptional()
  @IsString()
  @MaxLength(500)
  name?: string;

  @ApiPropertyOptional({ example: 'Galvanised, 90 mm.' })
  @IsOptional()
  @IsString()
  @MaxLength(20000)
  description?: string;

  @ApiPropertyOptional({ example: ['nails', 'fasteners'] })
  @IsOptional()
  @IsArray()
  @IsString({ each: true })
  @ArrayMaxSize(50)
  keywords?: string[];
}

export class UpdateTranslationsDto {
  @ApiPropertyOptional({ type: TranslationFieldsDto })
  @IsOptional()
  @ValidateNested()
  @Type(() => TranslationFieldsDto)
  en?: TranslationFieldsDto;

  @ApiPropertyOptional({ type: TranslationFieldsDto })
  @IsOptional()
  @ValidateNested()
  @Type(() => TranslationFieldsDto)
  tr?: TranslationFieldsDto;

  @ApiPropertyOptional({ type: TranslationFieldsDto })
  @IsOptional()
  @ValidateNested()
  @Type(() => TranslationFieldsDto)
  fa?: TranslationFieldsDto;

  @ApiPropertyOptional({ type: TranslationFieldsDto })
  @IsOptional()
  @ValidateNested()
  @Type(() => TranslationFieldsDto)
  es?: TranslationFieldsDto;
}

export class MachineTranslateDto {
  @ApiProperty({ example: 'Гвозди строительные', description: 'Russian source text' })
  @IsString()
  @MaxLength(20000)
  text: string;

  @ApiProperty({ enum: TARGET_LANGS, example: 'fa' })
  @IsIn(TARGET_LANGS)
  targetLang: TargetLang;
}

export class BatchTranslateDto {
  @ApiProperty({ enum: TRANSLATABLE_ENTITIES, example: 'product' })
  @IsIn(TRANSLATABLE_ENTITIES)
  entity: TranslatableEntity;

  @ApiProperty({ enum: TARGET_LANGS, example: 'fa' })
  @IsIn(TARGET_LANGS)
  targetLang: TargetLang;

  @ApiPropertyOptional({
    example: 50,
    description: 'How many rows to process in this call (1–200).',
  })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(200)
  limit?: number;

  @ApiPropertyOptional({
    example: false,
    description:
      'Report what would be translated without calling the provider or writing anything.',
  })
  @IsOptional()
  @Type(() => Boolean)
  @IsBoolean()
  dryRun?: boolean;

  @ApiPropertyOptional({
    description:
      "Continue after this row id — the previous call's `lastId`. Rows the provider could not translate stay untranslated, so walking a table needs it.",
  })
  @IsOptional()
  @IsString()
  @MaxLength(64)
  afterId?: string;
}

export class ExportQueryDto {
  @ApiProperty({ enum: TRANSLATABLE_ENTITIES, example: 'product' })
  @IsIn(TRANSLATABLE_ENTITIES)
  entity: TranslatableEntity;

  @ApiProperty({ enum: TARGET_LANGS, example: 'fa' })
  @IsIn(TARGET_LANGS)
  lang: TargetLang;

  @ApiPropertyOptional({ example: 2000, description: 'Row cap (1–5000).' })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(5000)
  limit?: number;
}

/** One spreadsheet row coming back from a translator. */
export class ImportRowDto {
  @ApiProperty({ description: 'The id from the export — matching is by id, not by text.' })
  @IsString()
  @IsNotEmpty()
  id: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(500)
  name?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(20000)
  description?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsArray()
  @IsString({ each: true })
  @ArrayMaxSize(50)
  keywords?: string[];
}

export class ImportTranslationsDto {
  @ApiProperty({ enum: TRANSLATABLE_ENTITIES, example: 'product' })
  @IsIn(TRANSLATABLE_ENTITIES)
  entity: TranslatableEntity;

  @ApiProperty({ enum: TARGET_LANGS, example: 'fa' })
  @IsIn(TARGET_LANGS)
  lang: TargetLang;

  @ApiProperty({ type: [ImportRowDto] })
  @IsArray()
  @ArrayMaxSize(5000)
  @ValidateNested({ each: true })
  @Type(() => ImportRowDto)
  rows: ImportRowDto[];
}

export class QueueQueryDto {
  @ApiPropertyOptional({ enum: TRANSLATABLE_ENTITIES })
  @IsOptional()
  @IsIn(TRANSLATABLE_ENTITIES)
  entity?: TranslatableEntity;

  @ApiPropertyOptional({ enum: TARGET_LANGS })
  @IsOptional()
  @IsIn(TARGET_LANGS)
  lang?: TargetLang;

  @ApiPropertyOptional({ example: 50 })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(200)
  limit?: number;
}
