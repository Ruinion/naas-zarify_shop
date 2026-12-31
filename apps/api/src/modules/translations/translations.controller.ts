import { BadRequestException, Body, Controller, Get, Param, Post, Put, Query } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiParam, ApiTags } from '@nestjs/swagger';
import { Role } from '@prisma/client';
import { TranslationsService } from './translations.service';
import {
  BatchTranslateDto,
  ExportQueryDto,
  ImportTranslationsDto,
  MachineTranslateDto,
  QueueQueryDto,
  TARGET_LANGS,
  UpdateTranslationsDto,
  type TargetLang,
} from './dto/translation.dto';
import { TRANSLATABLE_ENTITIES, isTranslatableEntity } from './translations.entities';
import { Roles } from '../auth/decorators/roles.decorator';
import { CurrentUser, type JwtUser } from '../auth/decorators/current-user.decorator';

/**
 * Catalog translations live behind their own endpoint rather than inside the
 * entity forms. That is not tidiness: the admin's shared category modal has two
 * save branches — plain JSON, and FormData when an icon is attached — and the
 * FormData branch appends a fixed field list. A translation field added to the
 * entity form would therefore vanish whenever a manager also uploaded an icon,
 * intermittently, and would read as a backend bug.
 */
@ApiTags('translations')
@ApiBearerAuth()
@Controller('translations')
@Roles(Role.MANAGER, Role.OWNER)
export class TranslationsController {
  constructor(private readonly translations: TranslationsService) {}

  @Get('report')
  @ApiOperation({ summary: 'Coverage matrix: entity type × language (manager only)' })
  async report() {
    return this.translations.report();
  }

  @Get('queue')
  @ApiOperation({
    summary: 'Rows awaiting review — unapproved machine output and stale translations',
  })
  async queue(@Query() query: QueueQueryDto) {
    return this.translations.queue(query);
  }

  @Post('machine')
  @ApiOperation({ summary: 'Machine-translate one string from Russian' })
  async machine(@Body() dto: MachineTranslateDto) {
    return this.translations.machine(dto.text, dto.targetLang);
  }

  @Post('batch')
  @ApiOperation({ summary: 'Machine-translate rows that have no translation yet' })
  async batch(@Body() dto: BatchTranslateDto) {
    return this.translations.batch(dto);
  }

  @Get('export')
  @ApiOperation({
    summary: 'Every row of one entity with its source and translation, for a translator',
  })
  async export(@Query() query: ExportQueryDto) {
    return this.translations.exportRows(query.entity, query.lang, query.limit);
  }

  @Post('import')
  @ApiOperation({ summary: 'Apply a translated spreadsheet back, matched by id' })
  async import(@Body() dto: ImportTranslationsDto, @CurrentUser() user: JwtUser) {
    return this.translations.importRows(dto.entity, dto.lang, dto.rows, user.email);
  }

  @Get(':entity/:id')
  @ApiOperation({ summary: 'Read every translation of one entity, with provenance' })
  @ApiParam({ name: 'entity', enum: TRANSLATABLE_ENTITIES })
  async findOne(@Param('entity') entity: string, @Param('id') id: string) {
    return this.translations.findOne(this.parseEntity(entity), id);
  }

  @Put(':entity/:id')
  @ApiOperation({
    summary: 'Write translations for one entity — a blank field clears that translation',
  })
  @ApiParam({ name: 'entity', enum: TRANSLATABLE_ENTITIES })
  async update(
    @Param('entity') entity: string,
    @Param('id') id: string,
    @Body() dto: UpdateTranslationsDto,
    @CurrentUser() user: JwtUser,
  ) {
    return this.translations.update(this.parseEntity(entity), id, dto, user.email);
  }

  @Put(':entity/:id/approve/:lang')
  @ApiOperation({ summary: 'Sign off a machine translation without changing its text' })
  @ApiParam({ name: 'entity', enum: TRANSLATABLE_ENTITIES })
  @ApiParam({ name: 'lang', enum: TARGET_LANGS })
  async approve(
    @Param('entity') entity: string,
    @Param('id') id: string,
    @Param('lang') lang: string,
    @CurrentUser() user: JwtUser,
  ) {
    return this.translations.approve(
      this.parseEntity(entity),
      id,
      this.parseLang(lang),
      user.email,
    );
  }

  private parseEntity(value: string) {
    if (!isTranslatableEntity(value)) {
      throw new BadRequestException(
        `Unknown entity "${value}". Expected one of: ${TRANSLATABLE_ENTITIES.join(', ')}`,
      );
    }
    return value;
  }

  private parseLang(value: string): TargetLang {
    if (!(TARGET_LANGS as readonly string[]).includes(value)) {
      throw new BadRequestException(
        `Unknown language "${value}". Expected one of: ${TARGET_LANGS.join(', ')}`,
      );
    }
    return value as TargetLang;
  }
}
