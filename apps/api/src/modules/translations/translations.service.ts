import { Injectable, Logger, NotFoundException } from '@nestjs/common';
import { createHash } from 'crypto';
import { Prisma } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import { blankToNull } from '../../common/i18n/blank';
import { columnFor } from '../../common/i18n/pick';
import {
  hasRussianText,
  translationRejection,
  type TextKind,
  type TranslationRejection,
} from '../../common/i18n/translation-quality';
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

export interface BatchOptions {
  /** Receives one line per cell the provider answered for. */
  log?: (line: string) => void;
}

export interface BatchResult {
  entity: TranslatableEntity;
  lang: TargetLang;
  /** Rows on this page whose name is untranslated in `lang`. */
  candidates: number;
  /** Rows that got at least one column written. */
  translated: number;
  dryRun: boolean;
  /**
   * Columns (row × field): written; left empty because the machine output was
   * rejected; left alone because someone filled them while the provider ran.
   */
  cells: { written: number; rejected: number; changedMeanwhile: number };
  /** Rejected cells by reason. */
  rejected: Partial<Record<TranslationRejection, number>>;
  /** Id of the page's last row — the next page's `afterId`; null for an empty page. */
  lastId: string | null;
}

export interface RecheckResult {
  entity: TranslatableEntity;
  lang: TargetLang;
  dryRun: boolean;
  /** Machine-written, unreviewed cells looked at. */
  checked: number;
  /** Of those, cells emptied because they fail the checks now (a dry run: would be). */
  cleared: number;
  rejected: Partial<Record<TranslationRejection, number>>;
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
   * Candidates are rows whose name has no translation in that language. A
   * language a person wrote (HUMAN) or imported (IMPORT) is never touched,
   * even if the source has since changed — a machine pass must not silently
   * undo a person's work; refreshing it is a decision made in the review
   * queue. Within a candidate only empty columns are filled, and only with
   * output that passes `translationRejection`: anything else stays NULL for a
   * person. Each write is conditional on its columns still being empty, so an
   * edit made while the provider was answering is never overwritten.
   *
   * Rows come in id order. Rows left empty stay candidates, so a caller that
   * walks the whole table passes the previous page's `lastId` as `afterId`.
   */
  async batch(dto: BatchTranslateDto, options: BatchOptions = {}): Promise<BatchResult> {
    const { entity, targetLang, limit = 50, dryRun = false, afterId } = dto;
    const nameColumn = columnFor('name', targetLang);

    const people = await this.prisma.translationAudit.findMany({
      where: { entity, lang: targetLang, origin: { in: ['HUMAN', 'IMPORT'] } },
      select: { entityId: true },
    });
    const idFilter = {
      ...(people.length > 0 && { notIn: people.map((p) => p.entityId) }),
      ...(afterId !== undefined && { gt: afterId }),
    };

    const rows = (await this.delegate(this.prisma, entity).findMany({
      where: {
        [nameColumn]: null,
        ...(Object.keys(idFilter).length > 0 && { id: idFilter }),
      },
      orderBy: { id: 'asc' },
      take: limit,
    })) as TextRow[];

    const result: BatchResult = {
      entity,
      lang: targetLang,
      candidates: rows.length,
      translated: 0,
      dryRun,
      cells: { written: 0, rejected: 0, changedMeanwhile: 0 },
      rejected: {},
      lastId: rows.length > 0 ? (rows[rows.length - 1].id as string) : null,
    };
    if (dryRun || rows.length === 0) return result;

    const { fills, rejections } = await this.machineFills(entity, targetLang, rows, options.log);
    for (const reason of rejections) {
      result.cells.rejected += 1;
      result.rejected[reason] = (result.rejected[reason] ?? 0) + 1;
    }
    for (const row of rows) {
      const data = fills.get(row.id as string);
      if (!data) continue;
      const cells = Object.keys(data).length;
      if (await this.writeMachineFill(entity, targetLang, row, data)) {
        result.translated += 1;
        result.cells.written += cells;
      } else {
        result.cells.changedMeanwhile += cells;
        options.log?.(`  ${entity}/${targetLang} ${row.id as string}: a person got there first, left alone`);
      }
    }

    this.logger.log(
      `Machine-translated ${result.translated} ${entity} row(s) into ${targetLang}` +
        ` (${result.cells.rejected} cell(s) left empty)`,
    );
    return result;
  }

  /**
   * Runs `translationRejection` again over machine output nobody has reviewed
   * and clears the cells that fail it, so a rule added after a fill reaches
   * text already in the catalog. Only MACHINE languages with no review are
   * read. Each clear is conditional on the cell still holding the text that
   * was checked and on the language still being machine-written and
   * unreviewed; a language left with no text loses its audit row, as when a
   * manager clears it. A dry run counts what it would clear.
   */
  async recheck(
    entity: TranslatableEntity,
    lang: TargetLang,
    options: { dryRun?: boolean; log?: (line: string) => void } = {},
  ): Promise<RecheckResult> {
    const { dryRun = false, log } = options;
    const result: RecheckResult = { entity, lang, dryRun, checked: 0, cleared: 0, rejected: {} };

    const audits = await this.prisma.translationAudit.findMany({
      where: { entity, lang, origin: 'MACHINE', reviewedAt: null },
      select: { entityId: true },
    });
    if (audits.length === 0) return result;

    const rows = (await this.delegate(this.prisma, entity).findMany({
      where: { id: { in: audits.map((a) => a.entityId) } },
    })) as TextRow[];

    for (const row of rows) {
      const id = row.id as string;
      for (const field of ENTITY_SHAPES[entity].textFields) {
        const column = columnFor(field, lang);
        const text = blankToNull(row[column] as string | null);
        const source = blankToNull(row[field] as string | null);
        if (text === null || source === null) continue;

        result.checked += 1;
        const english = blankToNull(row[columnFor(field, 'en')] as string | null);
        const rejection = translationRejection(lang, text, source, english, kindOf(field));
        if (!rejection) continue;
        if (!dryRun && !(await this.clearMachineCell(entity, lang, id, column, row[column]))) continue;

        const verb = dryRun ? 'would clear' : 'cleared';
        log?.(`  ${entity}/${lang} ${id} ${field}: ${verb}, ${rejection} "${clip(source)}" → "${clip(text)}"`);
        result.cleared += 1;
        result.rejected[rejection] = (result.rejected[rejection] ?? 0) + 1;
      }
    }
    return result;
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
   * Machine output for the empty fields of a page: the columns to write per
   * row, and why each left-out cell was rejected. Texts of a field go to the
   * provider together — 50 names are one request, not 50 — up to
   * MAX_CHARS_PER_CALL, so a page of long descriptions cannot outrun the
   * self-hosted translator's timeout. A field with no Russian in it (empty, or
   * only a brand or model number) is not sent and not counted.
   */
  private async machineFills(
    entity: TranslatableEntity,
    lang: TargetLang,
    rows: TextRow[],
    log?: (line: string) => void,
  ): Promise<{ fills: Map<string, Record<string, string>>; rejections: TranslationRejection[] }> {
    const fills = new Map<string, Record<string, string>>();
    const rejections: TranslationRejection[] = [];

    for (const field of ENTITY_SHAPES[entity].textFields) {
      const column = columnFor(field, lang);
      const todo = rows.flatMap((row) => {
        const source = blankToNull(row[field] as string | null);
        const empty = blankToNull(row[column] as string | null) === null;
        // A Latin-only source (a brand, a model number) has nothing to translate.
        const translatable = source !== null && hasRussianText(source);
        return translatable && empty ? [{ id: row.id as string, row, source }] : [];
      });
      if (todo.length === 0) continue;

      const translated: string[] = [];
      for (const chunk of chunkByLength(todo, (t) => t.source.length, MAX_CHARS_PER_CALL)) {
        translated.push(...(await this.provider.translate(chunk.map((t) => t.source), lang)));
      }
      for (const [i, { id, row, source }] of todo.entries()) {
        const text = (translated[i] ?? '').trim();
        // Turkish is compared with the row's English: the pivot passed through.
        const english = blankToNull(row[columnFor(field, 'en')] as string | null);
        const rejection = translationRejection(lang, text, source, english, kindOf(field));
        log?.(`  ${entity}/${lang} ${id} ${field}: ${rejection ?? 'ok'} "${clip(source)}" → "${clip(text)}"`);
        if (rejection) {
          rejections.push(rejection);
          continue;
        }
        fills.set(id, { ...fills.get(id), [column]: text });
      }
    }
    return { fills, rejections };
  }

  /**
   * Writes one row's machine fill and marks the language MACHINE, unreviewed.
   * False, and nothing written, when someone got there after the page was
   * read: a person took the language over, or filled one of the columns.
   *
   * Over an earlier partial fill (a description written, the name rejected)
   * the audit loses its review — an approval covered the text that was there,
   * not this — and keeps its source hash, so a source that moved since still
   * reads as stale for the text written then.
   */
  private async writeMachineFill(
    entity: TranslatableEntity,
    lang: TargetLang,
    row: TextRow,
    data: Record<string, string>,
  ): Promise<boolean> {
    const id = row.id as string;
    const where = { entity_entityId_lang: { entity, entityId: id, lang } };
    const stillEmpty = Object.fromEntries(Object.keys(data).map((column) => [column, null]));

    return this.prisma.$transaction(async (tx) => {
      const audit = await tx.translationAudit.findUnique({ where });
      if (audit && audit.origin !== 'MACHINE') return false;

      const { count } = await this.delegate(tx, entity).updateMany({
        where: { id, ...stillEmpty },
        data,
      });
      if (count === 0) return false;

      await tx.translationAudit.upsert({
        where,
        create: {
          entity,
          entityId: id,
          lang,
          origin: 'MACHINE',
          sourceHash: this.hashSource(entity, row),
          reviewedAt: null,
        },
        update: { origin: 'MACHINE', reviewedAt: null, reviewedBy: null },
      });
      return true;
    });
  }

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

  /**
   * Empties one machine-written cell. False, and nothing changed, when the
   * language was reviewed or taken over by a person, or the cell no longer
   * holds `expected`, since it was read.
   */
  private async clearMachineCell(
    entity: TranslatableEntity,
    lang: TargetLang,
    id: string,
    column: string,
    expected: unknown,
  ): Promise<boolean> {
    return this.prisma.$transaction(async (tx) => {
      // An UPDATE rather than a read: it matches only while the language is
      // still machine-written and unreviewed, and locks the audit row until
      // this commits, so an approval cannot land between check and clear.
      const { count: stillMachine } = await tx.translationAudit.updateMany({
        where: { entity, entityId: id, lang, origin: 'MACHINE', reviewedAt: null },
        data: { updatedAt: new Date() },
      });
      if (stillMachine === 0) return false;

      const { count } = await this.delegate(tx, entity).updateMany({
        where: { id, [column]: expected },
        data: { [column]: null },
      });
      if (count === 0) return false;

      const after = (await this.delegate(tx, entity).findUnique({ where: { id } })) as TextRow;
      if (!this.hasAnyTranslation(entity, after, lang)) {
        await tx.translationAudit.deleteMany({ where: { entity, entityId: id, lang } });
      }
      return true;
    });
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
  findMany(args: { where?: unknown; orderBy?: unknown; take?: number }): Promise<unknown[]>;
  update(args: { where: { id: string }; data: Record<string, unknown> }): Promise<unknown>;
  updateMany(args: {
    where: Record<string, unknown>;
    data: Record<string, unknown>;
  }): Promise<{ count: number }>;
  count(): Promise<number>;
}

/**
 * Russian characters per provider call. The self-hosted translator works one
 * text after another on one CPU, twice over (through English), within a 120 s
 * timeout; this keeps a call of long descriptions well inside it.
 */
const MAX_CHARS_PER_CALL = 2000;

/** Consecutive groups whose total size stays within `max`; an item over it goes alone. */
function chunkByLength<T>(items: T[], size: (item: T) => number, max: number): T[][] {
  const chunks: T[][] = [];
  let current: T[] = [];
  let total = 0;
  for (const item of items) {
    if (current.length > 0 && total + size(item) > max) {
      chunks.push(current);
      current = [];
      total = 0;
    }
    current.push(item);
    total += size(item);
  }
  if (current.length > 0) chunks.push(current);
  return chunks;
}

/** Names get the word-level checks; descriptions are running text. */
function kindOf(field: string): TextKind {
  return field === 'name' ? 'name' : 'text';
}

const LOG_CLIP = 80;

/** A source or translation shortened for a log line: descriptions run long. */
function clip(text: string): string {
  const flat = text.replace(/\s+/g, ' ');
  return flat.length > LOG_CLIP ? `${flat.slice(0, LOG_CLIP - 1)}…` : flat;
}
