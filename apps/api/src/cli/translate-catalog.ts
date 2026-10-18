/**
 * Machine-fills the missing English, Turkish, Persian and Spanish names of
 * the catalog — categories, subcategories, sub-subcategories and products —
 * from the Russian ones, along with the descriptions of products whose name
 * is still untranslated.
 *
 * It walks TranslationsService.batch page by page, so the rules are the
 * admin's bulk translation's: only empty columns, never a language a person
 * wrote or imported, and never output that is plainly not a translation
 * (common/i18n/translation-quality) — such a cell stays empty for a person.
 * English runs before Turkish, so a Turkish answer that is only the row's new
 * English passed through is caught. Safe to re-run.
 *
 * Before filling, each entity and language is re-checked
 * (TranslationsService.recheck): machine output nobody has reviewed that
 * fails the checks as they are now is cleared, so a rule added after a fill
 * also reaches what that fill wrote.
 *
 *   node dist/cli/translate-catalog.js [--dry-run] [--lang en|tr|fa|es] [--entity <name>] [--page <1-200>]
 *   npx ts-node src/cli/translate-catalog.ts --dry-run   (from apps/api)
 *
 * Production runs it from deploy.sh (`docker compose run --rm
 * translate-catalog`), asked for with the "translate_catalog" input of the
 * Deploy production workflow.
 *
 * Env: DATABASE_URL; TRANSLATE_PROVIDER and its settings (see
 * modules/translations/providers/translation.provider.ts).
 */
import { Logger } from '@nestjs/common';
import type { TranslationRejection } from '../common/i18n/translation-quality';
import { PrismaService } from '../modules/prisma/prisma.service';
import { TARGET_LANGS, type TargetLang } from '../modules/translations/dto/translation.dto';
import { TranslationProvider } from '../modules/translations/providers/translation.provider';
import {
  TRANSLATABLE_ENTITIES,
  isTranslatableEntity,
  type TranslatableEntity,
} from '../modules/translations/translations.entities';
import { TranslationsService, type BatchResult } from '../modules/translations/translations.service';

/** Rows per page; the service splits long descriptions into smaller provider calls. */
const DEFAULT_PAGE = 25;

interface Options {
  dryRun: boolean;
  langs: TargetLang[];
  entities: TranslatableEntity[];
  page: number;
}

interface Tally {
  /** Machine cells cleared by the re-check, and why. */
  cleared: number;
  clearedReasons: Partial<Record<TranslationRejection, number>>;
  candidates: number;
  rows: number;
  written: number;
  rejected: number;
  changedMeanwhile: number;
  reasons: Partial<Record<TranslationRejection, number>>;
}

const EMPTY_TALLY: Tally = {
  cleared: 0,
  clearedReasons: {},
  candidates: 0,
  rows: 0,
  written: 0,
  rejected: 0,
  changedMeanwhile: 0,
  reasons: {},
};

function parseArgs(argv: string[]): Options {
  const options: Options = {
    dryRun: false,
    langs: [...TARGET_LANGS],
    entities: [...TRANSLATABLE_ENTITIES],
    page: DEFAULT_PAGE,
  };
  for (let i = 0; i < argv.length; i += 1) {
    const arg = argv[i];
    if (arg === '--dry-run') {
      options.dryRun = true;
    } else if (arg === '--lang') {
      const lang = argv[++i];
      if (!(TARGET_LANGS as readonly string[]).includes(lang)) {
        throw new Error(`--lang must be one of: ${TARGET_LANGS.join(', ')}`);
      }
      options.langs = [lang as TargetLang];
    } else if (arg === '--entity') {
      const entity = argv[++i] ?? '';
      if (!isTranslatableEntity(entity)) {
        throw new Error(`--entity must be one of: ${TRANSLATABLE_ENTITIES.join(', ')}`);
      }
      options.entities = [entity];
    } else if (arg === '--page') {
      const page = Number(argv[++i]);
      if (!Number.isInteger(page) || page < 1 || page > 200) {
        throw new Error('--page must be an integer between 1 and 200');
      }
      options.page = page;
    } else {
      throw new Error(`Unknown argument ${arg}`);
    }
  }
  return options;
}

function addReasons(
  a: Tally['reasons'],
  b: Tally['reasons'],
): Tally['reasons'] {
  const sum = { ...a };
  for (const [reason, n] of Object.entries(b) as [TranslationRejection, number][]) {
    sum[reason] = (sum[reason] ?? 0) + n;
  }
  return sum;
}

function addPage(tally: Tally, page: BatchResult): Tally {
  return {
    ...tally,
    candidates: tally.candidates + page.candidates,
    rows: tally.rows + page.translated,
    written: tally.written + page.cells.written,
    rejected: tally.rejected + page.cells.rejected,
    changedMeanwhile: tally.changedMeanwhile + page.cells.changedMeanwhile,
    reasons: addReasons(tally.reasons, page.rejected),
  };
}

function addTally(a: Tally, b: Tally): Tally {
  return {
    cleared: a.cleared + b.cleared,
    clearedReasons: addReasons(a.clearedReasons, b.clearedReasons),
    candidates: a.candidates + b.candidates,
    rows: a.rows + b.rows,
    written: a.written + b.written,
    rejected: a.rejected + b.rejected,
    changedMeanwhile: a.changedMeanwhile + b.changedMeanwhile,
    reasons: addReasons(a.reasons, b.reasons),
  };
}

function listReasons(reasons: Tally['reasons']): string {
  const list = Object.entries(reasons)
    .map(([reason, n]) => `${reason} ${n}`)
    .join(', ');
  return list ? ` (${list})` : '';
}

function summary(label: string, t: Tally, dryRun: boolean): string {
  const cleared = `${t.cleared} machine cell(s)${listReasons(t.clearedReasons)}`;
  if (dryRun) {
    return `${label}: would clear ${cleared}; ${t.candidates} row(s) with no translated name`;
  }
  return (
    `${label}: cleared ${cleared}; ${t.candidates} row(s); written ${t.written} cell(s)` +
    ` in ${t.rows} row(s), left empty ${t.rejected}${listReasons(t.reasons)}` +
    `, a person got there first ${t.changedMeanwhile}`
  );
}

/** Every page of one entity and language; rows left empty are not fetched twice. */
async function translateAll(
  translations: TranslationsService,
  entity: TranslatableEntity,
  lang: TargetLang,
  options: Options,
): Promise<Tally> {
  let tally = EMPTY_TALLY;
  let afterId: string | undefined;
  for (;;) {
    const page = await translations.batch(
      { entity, targetLang: lang, limit: options.page, dryRun: options.dryRun, afterId },
      { log: (line) => console.log(line) },
    );
    tally = addPage(tally, page);
    if (page.lastId === null || page.candidates < options.page) return tally;
    afterId = page.lastId;
  }
}

async function main(): Promise<void> {
  const options = parseArgs(process.argv.slice(2));
  // The service's own per-page log lines repeat the summaries below.
  Logger.overrideLogger(['warn', 'error']);

  const provider = new TranslationProvider();
  const status = provider.describe();
  if (!status.configured && !options.dryRun) {
    throw new Error(
      'No translation provider configured (TRANSLATE_PROVIDER); pass --dry-run to only count the gaps',
    );
  }
  console.log(`Provider: ${status.provider ?? 'none'}${options.dryRun ? ' (dry run)' : ''}`);

  const prisma = new PrismaService();
  const translations = new TranslationsService(prisma, provider);
  const totals = new Map<TargetLang, Tally>();
  try {
    for (const entity of options.entities) {
      for (const lang of options.langs) {
        const recheck = await translations.recheck(entity, lang, {
          dryRun: options.dryRun,
          log: (line) => console.log(line),
        });
        const fill = await translateAll(translations, entity, lang, options);
        const tally = { ...fill, cleared: recheck.cleared, clearedReasons: recheck.rejected };
        console.log(summary(`${entity}/${lang}`, tally, options.dryRun));
        totals.set(lang, addTally(totals.get(lang) ?? EMPTY_TALLY, tally));
      }
    }
    console.log('\nPer language:');
    for (const [lang, tally] of totals) console.log(summary(`  ${lang}`, tally, options.dryRun));
  } finally {
    await prisma.$disconnect();
  }
}

main().catch((err) => {
  console.error(err instanceof Error ? err.message : err);
  process.exitCode = 1;
});
