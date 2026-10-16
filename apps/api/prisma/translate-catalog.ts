/**
 * One-off bulk translation of the catalogue, Russian → en/tr/fa.
 *
 * The admin's "translate all missing" button does the same work, but the first
 * pass over a few hundred products is not something to run in a browser tab
 * that can be closed halfway. This walks the same service in pages, prints
 * progress and is safe to re-run: it only ever fills rows that have no
 * translation, and never touches one a person has written.
 *
 *   TRANSLATE_PROVIDER=yandex TRANSLATE_API_KEY=… YANDEX_FOLDER_ID=… \
 *     npx ts-node prisma/translate-catalog.ts --dry-run
 *   … npx ts-node prisma/translate-catalog.ts --lang fa --entity product
 *
 * Flags: --dry-run, --lang <en|tr|fa> (default: all), --entity <name>
 *        (default: all), --page <1-200> (default: 50).
 */
import { NestFactory } from '@nestjs/core';
import { AppModule } from '../src/app.module';
import { TranslationsService } from '../src/modules/translations/translations.service';
import { TARGET_LANGS, type TargetLang } from '../src/modules/translations/dto/translation.dto';
import {
  TRANSLATABLE_ENTITIES,
  isTranslatableEntity,
  type TranslatableEntity,
} from '../src/modules/translations/translations.entities';

interface Options {
  dryRun: boolean;
  langs: TargetLang[];
  entities: TranslatableEntity[];
  page: number;
}

function parseArgs(argv: string[]): Options {
  const value = (flag: string): string | undefined => {
    const i = argv.indexOf(flag);
    return i === -1 ? undefined : argv[i + 1];
  };

  let langs: TargetLang[] = [...TARGET_LANGS];
  const lang = value('--lang');
  if (lang !== undefined) {
    if (!(TARGET_LANGS as readonly string[]).includes(lang)) {
      throw new Error(`--lang must be one of: ${TARGET_LANGS.join(', ')}`);
    }
    langs = [lang as TargetLang];
  }

  let entities: TranslatableEntity[] = [...TRANSLATABLE_ENTITIES];
  const entity = value('--entity');
  if (entity !== undefined) {
    if (!isTranslatableEntity(entity)) {
      throw new Error(`--entity must be one of: ${TRANSLATABLE_ENTITIES.join(', ')}`);
    }
    entities = [entity];
  }

  const page = Number(value('--page') ?? 50);
  if (!Number.isInteger(page) || page < 1 || page > 200) {
    throw new Error('--page must be an integer between 1 and 200');
  }

  return { dryRun: argv.includes('--dry-run'), langs, entities, page };
}

async function main() {
  const options = parseArgs(process.argv.slice(2));
  const app = await NestFactory.createApplicationContext(AppModule, { logger: ['warn', 'error'] });
  const translations = app.get(TranslationsService);

  const status = translations.providerStatus();
  if (!status.configured && !options.dryRun) {
    console.error(
      'No translation provider configured. Set TRANSLATE_PROVIDER (with TRANSLATE_API_KEY or LIBRETRANSLATE_URL),\n' +
        'or pass --dry-run to see what would be translated.',
    );
    await app.close();
    process.exitCode = 1;
    return;
  }
  console.log(`Provider: ${status.provider ?? 'none'}${options.dryRun ? ' (dry run)' : ''}\n`);

  let grandTotal = 0;
  for (const entity of options.entities) {
    for (const lang of options.langs) {
      let pageNumber = 0;
      // Each pass re-queries for rows that are still untranslated, so the page
      // window advances by itself; without a cap a provider that silently
      // returns blanks would loop forever.
      for (;;) {
        pageNumber += 1;
        const result = await translations.batch({
          entity,
          targetLang: lang,
          limit: options.page,
          dryRun: options.dryRun,
        });

        console.log(
          `${entity}/${lang} page ${pageNumber}: ${result.candidates} candidate(s), ` +
            `${result.translated} translated`,
        );
        grandTotal += result.translated;

        if (options.dryRun || result.translated === 0) break;
      }
    }
  }

  console.log(`\nDone — ${grandTotal} row(s) written.`);
  await app.close();
}

main().catch((err) => {
  console.error(err instanceof Error ? err.message : err);
  process.exitCode = 1;
});
