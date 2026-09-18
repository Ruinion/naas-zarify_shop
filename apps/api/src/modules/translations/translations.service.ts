import { Injectable, Logger, NotFoundException } from '@nestjs/common';
import { createHash } from 'crypto';
import { Prisma } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import { blankToNull } from '../../common/i18n/blank';
import { columnFor } from '../../common/i18n/pick';
import { TranslationProvider } from './providers/translation.provider';
import {
  TARGET_LANGS,
  type BatchTranslateDto,
  type QueueQueryDto,
  type TargetLang,
  type TranslationFieldsDto,
  type UpdateTranslationsDto,
} from './dto/translation.dto';
import {
  ENTITY_SHAPES,
  TRANSLATABLE_ENTITIES,
  tableFor,
  type TranslatableEntity,
} from './translations.entities';

/** What a manager sees for one language of one entity. */
export interface LanguageView {
  name: string | null;
  description?: string | null;
  keywords?: string[];
  origin: 'MACHINE' | 'HUMAN' | 'IMPORT' | null;
  reviewedAt: string | null;
  /** True when the Russian source changed after this translation was written. */
  stale: boolean;
}

export interface TranslationsView {
  entity: TranslatableEntity;
  id: string;
  /** The Russian source, shown read-only above each target field. */
  source: { name: string; description?: string | null; keywords?: string[] };
  translations: Record<TargetLang, LanguageView>;
}

type TextRow = Record<string, unknown>;

@Injectable()
export class TranslationsService {
  private readonly logger = new Logger(TranslationsService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly provider: TranslationProvider,
  ) {}

  // ─── Read ───

  async findOne(entity: TranslatableEntity, id: string): Promise<TranslationsView> {
    const row = await this.loadRow(entity, id);
    const shape = ENTITY_SHAPES[entity];
    const audits = await this.prisma.translationAudit.findMany({
      where: { entity, entityId: id },
    });

    const source = {
      name: row.name as string,
      ...(shape.textFields.includes('description') && {
        description: (row.description as string | null) ?? null,
      }),
      ...(shape.listFields.includes('keywords') && {
        keywords: (row.keywords as string[]) ?? [],
      }),
    };
    const sourceHash = this.hashSource(entity, row);

    const translations = Object.fromEntries(
      TARGET_LANGS.map((lang) => {
        const audit = audits.find((a) => a.lang === lang);
        return [
          lang,
          {
            name: (row[columnFor('name', lang)] as string | null) ?? null,
            ...(shape.textFields.includes('description') && {
              description: (row[columnFor('description', lang)] as string | null) ?? null,
            }),
            ...(shape.listFields.includes('keywords') && {
              keywords: (row[columnFor('keywords', lang)] as string[]) ?? [],
            }),
            origin: (audit?.origin as LanguageView['origin']) ?? null,
            reviewedAt: audit?.reviewedAt?.toISOString() ?? null,
            stale: audit ? audit.sourceHash !== sourceHash : false,
          } satisfies LanguageView,
        ];
      }),
    ) as Record<TargetLang, LanguageView>;

    return { entity, id, source, translations };
  }

  // ─── Write ───

  /**
   * Applies a manager's edits. Absent fields are left alone; present-but-blank
   * fields clear the column, which is how a translation is removed.
   *
   * Everything written here is `origin: 'HUMAN'` and reviewed as of now — a
   * manager typing into the drawer IS the review. Clearing every field of a
   * language drops its audit row too, so the entity reads as untranslated
   * rather than as reviewed-but-empty.
   */
  async update(
    entity: TranslatableEntity,
    id: string,
    dto: UpdateTranslationsDto,
    reviewedBy: string,
  ): Promise<TranslationsView> {
    const row = await this.loadRow(entity, id);
    const sourceHash = this.hashSource(entity, row);
    const data: Record<string, unknown> = {};

    for (const lang of TARGET_LANGS) {
      const fields = dto[lang];
      if (!fields) continue;
      Object.assign(data, this.columnsFor(entity, lang, fields));
    }

    await this.prisma.$transaction(async (tx) => {
      if (Object.keys(data).length > 0) {
        await this.delegate(tx, entity).update({ where: { id }, data });
      }

      const after = (await this.delegate(tx, entity).findUnique({ where: { id } })) as TextRow;

      for (const lang of TARGET_LANGS) {
        if (!dto[lang]) continue;

        if (this.hasAnyTranslation(entity, after, lang)) {
          await tx.translationAudit.upsert({
            where: { entity_entityId_lang: { entity, entityId: id, lang } },
            create: {
              entity,
              entityId: id,
              lang,
              origin: 'HUMAN',
              sourceHash,
              reviewedAt: new Date(),
              reviewedBy,
            },
            update: {
              origin: 'HUMAN',
              sourceHash,
              reviewedAt: new Date(),
              reviewedBy,
            },
          });
        } else {
          await tx.translationAudit.deleteMany({ where: { entity, entityId: id, lang } });
        }
      }
    });

    return this.findOne(entity, id);
  }

  /** Marks an existing machine translation as reviewed, without changing text. */
  async approve(
    entity: TranslatableEntity,
    id: string,
    lang: TargetLang,
    reviewedBy: string,
  ): Promise<TranslationsView> {
    const row = await this.loadRow(entity, id);

    await this.prisma.translationAudit.upsert({
      where: { entity_entityId_lang: { entity, entityId: id, lang } },
      create: {
        entity,
        entityId: id,
        lang,
        origin: 'HUMAN',
        sourceHash: this.hashSource(entity, row),
        reviewedAt: new Date(),
        reviewedBy,
      },
      // Approving re-hashes the source, which is what clears a `stale` banner
      // once a manager has looked at the change and decided it is still fine.
      update: { sourceHash: this.hashSource(entity, row), reviewedAt: new Date(), reviewedBy },
    });

    return this.findOne(entity, id);
  }

  // ─── Machine translation ───

  /** One-off translation for the admin's per-field "translate from RU" action. */
  async machine(text: string, targetLang: TargetLang): Promise<{ text: string }> {
    const [translated] = await this.provider.translate([text], targetLang);
    return { text: translated ?? '' };
  }

  providerStatus() {
    return this.provider.describe();
  }

  /**
   * Fills in missing translations for one entity type and language.
   *
   * Only rows with no translation at all are touched, and a row whose audit
   * says HUMAN is never overwritten even if the source has since changed —
   * a machine pass must not silently undo a person's work. Refreshing a stale
   * human translation is a decision, and it is made in the review queue.
   */
  async batch(dto: BatchTranslateDto): Promise<{
    entity: TranslatableEntity;
    lang: TargetLang;
    candidates: number;
    translated: number;
    dryRun: boolean;
  }> {
    const { entity, targetLang, limit = 50, dryRun = false } = dto;
    const shape = ENTITY_SHAPES[entity];
    const nameColumn = columnFor('name', targetLang);

    const human = await this.prisma.translationAudit.findMany({
      where: { entity, lang: targetLang, origin: 'HUMAN' },
      select: { entityId: true },
    });

    const rows = (await this.delegate(this.prisma, entity).findMany({
      where: {
        [nameColumn]: null,
        ...(human.length > 0 && { id: { notIn: human.map((h) => h.entityId) } }),
      },
      take: limit,
    })) as TextRow[];

    if (dryRun || rows.length === 0) {
      return {
        entity,
        lang: targetLang,
        candidates: rows.length,
        translated: 0,
        dryRun,
      };
    }

    // One provider call per field across the whole page, not per row: 50 rows
    // is 1–3 requests instead of 150.
    const translatedByField = new Map<string, string[]>();
    for (const field of shape.textFields) {
      const sources = rows.map((r) => (r[field] as string | null) ?? '');
      translatedByField.set(field, await this.provider.translate(sources, targetLang));
    }

    let translated = 0;
    for (const [i, row] of rows.entries()) {
      const data: Record<string, unknown> = {};
      for (const field of shape.textFields) {
        const value = blankToNull(translatedByField.get(field)?.[i]);
        if (value) data[columnFor(field, targetLang)] = value;
      }
      if (Object.keys(data).length === 0) continue;

      await this.prisma.$transaction(async (tx) => {
        await this.delegate(tx, entity).update({ where: { id: row.id as string }, data });
        await tx.translationAudit.upsert({
          where: {
            entity_entityId_lang: { entity, entityId: row.id as string, lang: targetLang },
          },
          create: {
            entity,
            entityId: row.id as string,
            lang: targetLang,
            origin: 'MACHINE',
            sourceHash: this.hashSource(entity, row),
            reviewedAt: null,
          },
          update: { origin: 'MACHINE', sourceHash: this.hashSource(entity, row) },
        });
      });
      translated += 1;
    }

    this.logger.log(`Machine-translated ${translated} ${entity} row(s) into ${targetLang}`);
    return { entity, lang: targetLang, candidates: rows.length, translated, dryRun };
  }

  // ─── Reporting ───

  /**
   * Coverage matrix: per entity type and language, how many rows have a name
   * at all and how many of those a person has signed off.
   */
  async report() {
    const rows = [];

    for (const entity of TRANSLATABLE_ENTITIES) {
      const table = tableFor(entity);
      const total = await this.delegate(this.prisma, entity).count();

      for (const lang of TARGET_LANGS) {
        const column = `name_${lang}`;
        // Prisma cannot count a dynamically named column, and the column set is
        // a fixed literal list from ENTITY_SHAPES — never user input.
        const [{ translated }] = await this.prisma.$queryRawUnsafe<{ translated: bigint }[]>(
          `SELECT COUNT(*)::bigint AS translated FROM "${table}" WHERE "${column}" IS NOT NULL`,
        );
        const reviewed = await this.prisma.translationAudit.count({
          where: { entity, lang, reviewedAt: { not: null } },
        });

        rows.push({
          entity,
          label: ENTITY_SHAPES[entity].label,
          lang,
          total,
          translated: Number(translated),
          reviewed,
        });
      }
    }

    return { provider: this.provider.describe(), rows };
  }

  /**
   * Rows a person still has to look at: machine output nobody approved, plus
   * anything whose Russian source moved after it was translated.
   */
  async queue(query: QueueQueryDto) {
    const { limit = 50 } = query;
    const entities = query.entity ? [query.entity] : [...TRANSLATABLE_ENTITIES];
    const langs = query.lang ? [query.lang] : [...TARGET_LANGS];

    const audits = await this.prisma.translationAudit.findMany({
      where: { entity: { in: entities }, lang: { in: langs } },
      orderBy: { updatedAt: 'desc' },
      take: limit * 4, // over-fetch: most are already approved and current
    });

    const items = [];
    for (const audit of audits) {
      if (items.length >= limit) break;
      const entity = audit.entity as TranslatableEntity;
      const lang = audit.lang as TargetLang;
      const row = (await this.delegate(this.prisma, entity).findUnique({
        where: { id: audit.entityId },
      })) as TextRow | null;

      // The sidecar has no FK, so a row deleted elsewhere leaves audit behind.
      if (!row) continue;

      const stale = audit.sourceHash !== this.hashSource(entity, row);
      const unreviewed = audit.origin === 'MACHINE' && audit.reviewedAt === null;
      if (!stale && !unreviewed) continue;

      items.push({
        entity,
        id: audit.entityId,
        lang,
        origin: audit.origin,
        reviewedAt: audit.reviewedAt?.toISOString() ?? null,
        stale,
        source: row.name as string,
        translated: (row[columnFor('name', lang)] as string | null) ?? null,
      });
    }

    return { items, total: items.length };
  }

  // ─── Bulk hand-off ───

  /**
   * Every row of one entity type with its source and current translation, for
   * handing to an outside translator as a spreadsheet.
   *
   * Unlike the queue this returns rows that have never been touched, because
   * those are exactly the ones a translator is being paid to fill. The id is
   * carried so the round trip can be matched back without relying on the
   * source text, which a translator may well edit in passing.
   */
  async exportRows(entity: TranslatableEntity, lang: TargetLang, limit = 2000) {
    const shape = ENTITY_SHAPES[entity];
    const rows = (await this.delegate(this.prisma, entity).findMany({ take: limit })) as TextRow[];
    const audits = await this.prisma.translationAudit.findMany({
      where: { entity, lang },
    });

    return {
      entity,
      lang,
      fields: [...shape.textFields, ...shape.listFields],
      rows: rows.map((row) => {
        const audit = audits.find((a) => a.entityId === row.id);
        const cells: Record<string, string> = { id: row.id as string };

        for (const field of shape.textFields) {
          cells[`source_${field}`] = (row[field] as string | null) ?? '';
          cells[field] = (row[columnFor(field, lang)] as string | null) ?? '';
        }
        for (const field of shape.listFields) {
          cells[`source_${field}`] = ((row[field] as string[] | null) ?? []).join('; ');
          cells[field] = ((row[columnFor(field, lang)] as string[] | null) ?? []).join('; ');
        }
        cells.origin = audit?.origin ?? '';
        return cells;
      }),
    };
  }

  /**
   * Applies a translated spreadsheet back.
   *
   * Recorded as IMPORT rather than HUMAN: a person did write these, but not in
   * a review UI against the current source, so they land unreviewed and show
   * up in the queue. A row whose id is unknown is reported rather than
   * silently dropped — a translator working from a stale export would
   * otherwise appear to succeed while changing nothing.
   */
  async importRows(
    entity: TranslatableEntity,
    lang: TargetLang,
    rows: { id: string; name?: string; description?: string; keywords?: string[] }[],
    importedBy: string,
  ): Promise<{ applied: number; skipped: string[] }> {
    const ids = rows.map((r) => r.id);
    const existing = (await this.delegate(this.prisma, entity).findMany({
      where: { id: { in: ids } },
    })) as TextRow[];
    const byId = new Map(existing.map((row) => [row.id as string, row]));

    let applied = 0;
    const skipped: string[] = [];

    for (const incoming of rows) {
      const row = byId.get(incoming.id);
      if (!row) {
        skipped.push(incoming.id);
        continue;
      }

      const { id: _id, ...fields } = incoming;
      const data = this.columnsFor(entity, lang, fields);
      if (Object.keys(data).length === 0) continue;

      await this.prisma.$transaction(async (tx) => {
        await this.delegate(tx, entity).update({ where: { id: incoming.id }, data });
        const after = (await this.delegate(tx, entity).findUnique({
          where: { id: incoming.id },
        })) as TextRow;

        if (this.hasAnyTranslation(entity, after, lang)) {
          await tx.translationAudit.upsert({
            where: { entity_entityId_lang: { entity, entityId: incoming.id, lang } },
            create: {
              entity,
              entityId: incoming.id,
              lang,
              origin: 'IMPORT',
              sourceHash: this.hashSource(entity, row),
              reviewedAt: null,
              reviewedBy: importedBy,
            },
            update: {
              origin: 'IMPORT',
              sourceHash: this.hashSource(entity, row),
              reviewedAt: null,
              reviewedBy: importedBy,
            },
          });
        } else {
          await tx.translationAudit.deleteMany({
            where: { entity, entityId: incoming.id, lang },
          });
        }
      });
      applied += 1;
    }

    this.logger.log(`Imported ${applied} ${entity} translation(s) into ${lang}`);
    return { applied, skipped };
  }

  /** Removes the sidecar rows for an entity that is being deleted. */
  async forget(entity: TranslatableEntity, id: string): Promise<void> {
    await this.prisma.translationAudit.deleteMany({ where: { entity, entityId: id } });
  }

  // ─── Internals ───

  /**
   * sha1 of the Russian source fields. Changing any of them invalidates every
   * translation of the row, which is what turns "the source moved" from silent
   * rot into a banner and a queue entry.
   */
  private hashSource(entity: TranslatableEntity, row: TextRow): string {
    const shape = ENTITY_SHAPES[entity];
    const parts = [
      ...shape.textFields.map((f) => (row[f] as string | null) ?? ''),
      ...shape.listFields.map((f) => ((row[f] as string[] | null) ?? []).join(' ')),
    ];
    return createHash('sha1').update(parts.join('')).digest('hex');
  }

  /** Maps a DTO for one language onto its schema columns, blanks becoming NULL. */
  private columnsFor(
    entity: TranslatableEntity,
    lang: TargetLang,
    fields: TranslationFieldsDto,
  ): Record<string, unknown> {
    const shape = ENTITY_SHAPES[entity];
    const data: Record<string, unknown> = {};

    for (const field of shape.textFields) {
      const value = fields[field];
      if (value !== undefined) data[columnFor(field, lang)] = blankToNull(value);
    }
    for (const field of shape.listFields) {
      const value = fields[field];
      if (value !== undefined) {
        data[columnFor(field, lang)] = value.map((k) => k.trim()).filter(Boolean);
      }
    }
    return data;
  }

  /** True when the row holds any non-empty translation in this language. */
  private hasAnyTranslation(
    entity: TranslatableEntity,
    row: TextRow,
    lang: TargetLang,
  ): boolean {
    const shape = ENTITY_SHAPES[entity];
    const hasText = shape.textFields.some((f) => {
      const value = row[columnFor(f, lang)];
      return typeof value === 'string' && value.trim() !== '';
    });
    const hasList = shape.listFields.some((f) => {
      const value = row[columnFor(f, lang)];
      return Array.isArray(value) && value.length > 0;
    });
    return hasText || hasList;
  }

  private async loadRow(entity: TranslatableEntity, id: string): Promise<TextRow> {
    const row = (await this.delegate(this.prisma, entity).findUnique({
      where: { id },
    })) as TextRow | null;

    if (!row) throw new NotFoundException(`${ENTITY_SHAPES[entity].label} row not found`);
    return row;
  }

  /**
   * The Prisma delegate for an entity. The four models share the subset of
   * operations used here, but their argument types differ, so the delegate is
   * reached through a narrow structural type rather than a union of four.
   */
  private delegate(client: Prisma.TransactionClient | PrismaService, entity: TranslatableEntity) {
    return (client as unknown as Record<string, DynamicDelegate>)[ENTITY_SHAPES[entity].model];
  }
}

/** The slice of a Prisma delegate this service uses. */
interface DynamicDelegate {
  findUnique(args: { where: { id: string } }): Promise<unknown>;
  findMany(args: { where?: unknown; take?: number }): Promise<unknown[]>;
  update(args: { where: { id: string }; data: Record<string, unknown> }): Promise<unknown>;
  count(): Promise<number>;
}
