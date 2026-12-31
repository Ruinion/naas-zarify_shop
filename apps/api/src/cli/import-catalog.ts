/**
 * Loads the owner's catalog spreadsheet into the category tree.
 *
 *   node dist/cli/import-catalog.js [--dry-run] [--photos-only] [--file <csv>] [--no-photos]
 *   npx ts-node src/cli/import-catalog.ts --dry-run          (from apps/api)
 *
 * Production runs it from deploy.sh (`docker compose run --rm catalog`), asked
 * for with the "catalog_import" input of the Deploy production workflow.
 * Matching is by spreadsheet code, so re-running it only applies what changed
 * — but the sheet wins over admin-panel edits of coded nodes; see
 * common/catalog/catalog-import.ts for the rules. Photos are taken from the
 * bucket's catalog/ folder by the file names in the sheet; --photos-only
 * attaches them without touching anything else.
 *
 * Env: DATABASE_URL; S3_ENDPOINT, S3_BUCKET, S3_REGION, S3_ACCESS_KEY,
 * S3_SECRET_KEY for photos (without them the tree is imported without photos),
 * S3_PUBLIC_URL and S3_FORCE_PATH_STYLE as the API reads them.
 */
import { readFileSync } from 'fs';
import * as path from 'path';
import { PrismaClient } from '@prisma/client';
import { buildCatalogTree, countCatalogTree, parseCatalogCsv } from '../common/catalog/catalog-csv';
import {
  NO_PHOTOS,
  importCatalog,
  summarizeCatalogImport,
  type CatalogPhotos,
} from '../common/catalog/catalog-import';
import { loadCatalogPhotos } from '../common/catalog/catalog-photos';
import { prismaCatalogRepository } from '../common/catalog/catalog-prisma.repository';

/** Relative to apps/api, the working directory both locally and in the image. */
const DEFAULT_CATALOG_CSV = 'prisma/catalog/catalog-b2b-v2.csv';

/** A first import writes a few hundred rows; Prisma's 5 s default is too tight. */
const TRANSACTION_TIMEOUT_MS = 120_000;

interface Options {
  dryRun: boolean;
  photosOnly: boolean;
  file: string;
  photos: boolean;
}

function parseArgs(argv: string[]): Options {
  const known = new Set(['--dry-run', '--photos-only', '--file', '--no-photos']);
  argv.forEach((arg, i) => {
    if (arg.startsWith('--') && !known.has(arg)) throw new Error(`Unknown option ${arg}`);
    if (!arg.startsWith('--') && argv[i - 1] !== '--file') throw new Error(`Unexpected argument ${arg}`);
  });
  const at = argv.indexOf('--file');
  if (at !== -1 && !argv[at + 1]) throw new Error('--file needs a path');
  const options = {
    dryRun: argv.includes('--dry-run'),
    photosOnly: argv.includes('--photos-only'),
    file: path.resolve(at === -1 ? DEFAULT_CATALOG_CSV : argv[at + 1]),
    photos: !argv.includes('--no-photos'),
  };
  if (options.photosOnly && !options.photos) throw new Error('--photos-only and --no-photos leave nothing to do');
  return options;
}

async function photoSource(enabled: boolean): Promise<CatalogPhotos> {
  if (!enabled) return NO_PHOTOS;
  const env = process.env;
  if (!env.S3_ENDPOINT || !env.S3_BUCKET || !env.S3_ACCESS_KEY || !env.S3_SECRET_KEY) {
    console.log('photos: S3 is not configured here; importing without photos');
    return NO_PHOTOS;
  }
  try {
    return await loadCatalogPhotos({
      endpoint: env.S3_ENDPOINT,
      bucket: env.S3_BUCKET,
      region: env.S3_REGION ?? 'us-east-1',
      accessKeyId: env.S3_ACCESS_KEY,
      secretAccessKey: env.S3_SECRET_KEY,
      publicUrl: env.S3_PUBLIC_URL,
      pathStyle: env.S3_FORCE_PATH_STYLE,
    });
  } catch (err) {
    // Photos are an extra: a bucket hiccup must not block the tree itself.
    console.warn(`photos: could not list the bucket (${err instanceof Error ? err.message : err}); importing without photos`);
    return NO_PHOTOS;
  }
}

async function main(): Promise<void> {
  const options = parseArgs(process.argv.slice(2));
  const tree = buildCatalogTree(parseCatalogCsv(readFileSync(options.file, 'utf8')));
  const counts = countCatalogTree(tree);
  const mode = [options.photosOnly && 'photos only', options.dryRun && 'dry run'].filter(Boolean).join(', ');
  console.log(
    `${path.basename(options.file)}: ${counts.categories} categories, ` +
      `${counts.subcategories} subcategories, ${counts.leaves} types${mode ? ` (${mode})` : ''}`,
  );

  const photos = await photoSource(options.photos);
  const prisma = new PrismaClient();
  try {
    const { dryRun, photosOnly } = options;
    const report = dryRun
      ? await importCatalog(tree, prismaCatalogRepository(prisma), { dryRun, photosOnly, photos })
      : await prisma.$transaction(
          (tx) => importCatalog(tree, prismaCatalogRepository(tx), { dryRun, photosOnly, photos }),
          { timeout: TRANSACTION_TIMEOUT_MS },
        );

    for (const line of report.changes) console.log(`  ${line}`);
    for (const line of summarizeCatalogImport(report)) console.log(line);
    for (const line of report.warnings) console.warn(`warning: ${line}`);

    const uncoded = await prisma.category.count({ where: { code: null } });
    if (uncoded > 0) {
      console.log(`note: ${uncoded} top-level categor${uncoded === 1 ? 'y was' : 'ies were'} made in the admin panel; left as they are`);
    }
  } finally {
    await prisma.$disconnect();
  }
}

main().catch((err) => {
  // A CatalogCsvError message already lists every problem in the sheet.
  console.error(err instanceof Error ? err.message : err);
  process.exitCode = 1;
});
