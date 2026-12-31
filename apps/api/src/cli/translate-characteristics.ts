/**
 * Machine-fills the missing English, Turkish, Persian and Spanish names of
 * characteristics and their values from the Russian ones, including English
 * names that are only a copy of the Russian (what the API stores when a
 * manager saves with English empty). Never touches a name someone wrote.
 *
 *   node dist/cli/translate-characteristics.js [--dry-run]
 *   npx ts-node src/cli/translate-characteristics.ts --dry-run   (from apps/api)
 *
 * Production runs it from deploy.sh (`docker compose run --rm
 * translate-characteristics`), asked for with the "translate_characteristics"
 * input of the Deploy production workflow. Safe to re-run.
 *
 * Env: DATABASE_URL; TRANSLATE_PROVIDER and its settings (see
 * modules/translations/providers/translation.provider.ts).
 */
import { PrismaClient } from '@prisma/client';
import { TARGET_LANGS } from '../modules/translations/dto/translation.dto';
import { TranslationProvider } from '../modules/translations/providers/translation.provider';
import {
  fillCharacteristicTranslations,
  type KindReport,
} from '../modules/characteristics/characteristic-translation';
import { prismaCharacteristicTranslationStore } from '../modules/characteristics/characteristic-translation.prisma';

function parseArgs(argv: string[]): { dryRun: boolean } {
  for (const arg of argv) {
    if (arg !== '--dry-run') throw new Error(`Unknown argument ${arg}`);
  }
  return { dryRun: argv.includes('--dry-run') };
}

function summary(label: string, r: KindReport, dryRun: boolean): string {
  const planned = TARGET_LANGS.map((lang) => `${lang} ${r.planned[lang]}`).join(', ');
  if (dryRun) return `${label}: ${r.rows} rows; would translate ${planned}`;
  return (
    `${label}: ${r.rows} rows; planned ${planned}; written ${r.written}` +
    `, not translated ${r.untranslated}, edited meanwhile ${r.changedMeanwhile}`
  );
}

async function main(): Promise<void> {
  const { dryRun } = parseArgs(process.argv.slice(2));
  const translator = new TranslationProvider();
  const status = translator.describe();
  if (!status.configured && !dryRun) {
    throw new Error('No translation provider configured (TRANSLATE_PROVIDER); pass --dry-run to only list the gaps');
  }
  console.log(`Provider: ${status.provider ?? 'none'}${dryRun ? ' (dry run)' : ''}`);

  const prisma = new PrismaClient();
  try {
    const report = await fillCharacteristicTranslations(
      prismaCharacteristicTranslationStore(prisma),
      translator,
      { dryRun, log: (line) => console.log(line) },
    );
    console.log(summary('characteristics', report.characteristic, dryRun));
    console.log(summary('values', report.value, dryRun));
  } finally {
    await prisma.$disconnect();
  }
}

main().catch((err) => {
  console.error(err instanceof Error ? err.message : err);
  process.exitCode = 1;
});
