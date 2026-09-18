import { Test, TestingModule } from '@nestjs/testing';
import { ServiceUnavailableException } from '@nestjs/common';
import { TranslationsService } from './translations.service';
import { TranslationProvider } from './providers/translation.provider';
import { PrismaService } from '../prisma/prisma.service';

/**
 * The write path is where a translation feature goes wrong: a blank that reads
 * as "translated", a machine pass that flattens a manager's work, a stale
 * banner that never clears. These pin those rules.
 */
describe('TranslationsService', () => {
  let service: TranslationsService;
  let product: {
    findUnique: jest.Mock;
    findMany: jest.Mock;
    update: jest.Mock;
    count: jest.Mock;
  };
  let audit: {
    findMany: jest.Mock;
    upsert: jest.Mock;
    deleteMany: jest.Mock;
    count: jest.Mock;
  };
  let translate: jest.Mock;

  /** A product row as Prisma would return it. */
  const row = (over: Record<string, unknown> = {}) => ({
    id: 'p1',
    name: 'Гвозди строительные',
    nameEn: null,
    nameTr: null,
    nameFa: null,
    description: null,
    descriptionEn: null,
    descriptionTr: null,
    descriptionFa: null,
    keywords: ['гвозди'],
    keywordsEn: [],
    keywordsTr: [],
    keywordsFa: [],
    ...over,
  });

  /** The `data` object of the nth product.update call. */
  const updateData = (n = 0) => product.update.mock.calls[n][0].data as Record<string, unknown>;

  beforeEach(async () => {
    product = {
      findUnique: jest.fn().mockResolvedValue(row()),
      findMany: jest.fn().mockResolvedValue([]),
      update: jest.fn().mockResolvedValue(row()),
      count: jest.fn().mockResolvedValue(0),
    };
    audit = {
      findMany: jest.fn().mockResolvedValue([]),
      upsert: jest.fn().mockResolvedValue({}),
      deleteMany: jest.fn().mockResolvedValue({ count: 0 }),
      count: jest.fn().mockResolvedValue(0),
    };
    translate = jest.fn();

    const prisma = {
      product,
      translationAudit: audit,
      // The service's transactions only need the same delegates back.
      $transaction: (fn: (tx: unknown) => Promise<unknown>) =>
        fn({ product, translationAudit: audit }),
    };

    const module: TestingModule = await Test.createTestingModule({
      providers: [
        TranslationsService,
        { provide: PrismaService, useValue: prisma },
        {
          provide: TranslationProvider,
          useValue: {
            translate,
            isConfigured: () => true,
            describe: () => ({ configured: true, provider: 'yandex' }),
          },
        },
      ],
    }).compile();

    service = module.get(TranslationsService);
  });

  describe('update', () => {
    test('writes the column for the language it was given', async () => {
      product.findUnique.mockResolvedValue(row({ nameFa: 'میخ ساختمانی' }));

      await service.update('product', 'p1', { fa: { name: 'میخ ساختمانی' } }, 'm@zarify');

      expect(updateData()).toEqual({ nameFa: 'میخ ساختمانی' });
    });

    test('leaves a language alone when the payload omits it', async () => {
      product.findUnique.mockResolvedValue(row({ nameFa: 'میخ' }));

      await service.update('product', 'p1', { fa: { name: 'میخ' } }, 'm@zarify');

      expect(updateData()).not.toHaveProperty('nameEn');
      expect(updateData()).not.toHaveProperty('nameTr');
    });

    test('leaves a field alone when the payload omits it', async () => {
      product.findUnique.mockResolvedValue(row({ nameFa: 'میخ' }));

      await service.update('product', 'p1', { fa: { name: 'میخ' } }, 'm@zarify');

      expect(updateData()).not.toHaveProperty('descriptionFa');
      expect(updateData()).not.toHaveProperty('keywordsFa');
    });

    test('clears the column when the field is present but blank', async () => {
      // This is how a manager un-translates. It must reach the DB as NULL, not
      // as '' — a blank would count as translated and trip the CHECK.
      await service.update('product', 'p1', { fa: { name: '   ' } }, 'm@zarify');

      expect(updateData()).toEqual({ nameFa: null });
    });

    test('records a manager edit as HUMAN and reviewed', async () => {
      product.findUnique.mockResolvedValue(row({ nameFa: 'میخ' }));

      await service.update('product', 'p1', { fa: { name: 'میخ' } }, 'm@zarify');

      const args = audit.upsert.mock.calls[0][0];
      expect(args.create).toMatchObject({ origin: 'HUMAN', reviewedBy: 'm@zarify' });
      expect(args.create.reviewedAt).toBeInstanceOf(Date);
      expect(args.update).toMatchObject({ origin: 'HUMAN' });
    });

    test('drops the audit row when a language is cleared completely', async () => {
      // Otherwise the entity reads as "reviewed" with nothing in it, and the
      // coverage report counts a translation that is not there.
      product.findUnique.mockResolvedValue(row());

      await service.update('product', 'p1', { fa: { name: '' } }, 'm@zarify');

      expect(audit.upsert).not.toHaveBeenCalled();
      expect(audit.deleteMany).toHaveBeenCalledWith({
        where: { entity: 'product', entityId: 'p1', lang: 'fa' },
      });
    });

    test('keeps the audit row when only one of several fields is cleared', async () => {
      product.findUnique.mockResolvedValue(row({ nameFa: 'میخ', descriptionFa: null }));

      await service.update('product', 'p1', { fa: { description: '' } }, 'm@zarify');

      expect(audit.upsert).toHaveBeenCalled();
      expect(audit.deleteMany).not.toHaveBeenCalled();
    });

    test('trims and drops empty keywords', async () => {
      product.findUnique.mockResolvedValue(row({ keywordsFa: ['میخ'] }));

      await service.update('product', 'p1', { fa: { keywords: [' میخ ', '', '  '] } }, 'm@zarify');

      expect(updateData()).toEqual({ keywordsFa: ['میخ'] });
    });

    test('writes several languages in one call', async () => {
      product.findUnique.mockResolvedValue(row({ nameEn: 'Nails', nameFa: 'میخ' }));

      await service.update(
        'product',
        'p1',
        { en: { name: 'Nails' }, fa: { name: 'میخ' } },
        'm@zarify',
      );

      expect(updateData()).toEqual({ nameEn: 'Nails', nameFa: 'میخ' });
      expect(audit.upsert).toHaveBeenCalledTimes(2);
    });
  });

  describe('findOne', () => {
    test('reports a translation as stale once the Russian source moves', async () => {
      product.findUnique.mockResolvedValue(row({ nameFa: 'میخ' }));
      audit.findMany.mockResolvedValue([
        { lang: 'fa', origin: 'HUMAN', sourceHash: 'stale-hash', reviewedAt: new Date() },
      ]);

      const view = await service.findOne('product', 'p1');

      expect(view.translations.fa.stale).toBe(true);
      expect(view.translations.fa.name).toBe('میخ');
    });

    test('is not stale when the hash still matches the current source', async () => {
      product.findUnique.mockResolvedValue(row({ nameFa: 'میخ' }));
      const first = await service.findOne('product', 'p1');
      expect(first.translations.fa.stale).toBe(false);

      // Re-read with the audit row the service itself would have written.
      await service.update('product', 'p1', { fa: { name: 'میخ' } }, 'm@zarify');
      audit.findMany.mockResolvedValue([
        {
          lang: 'fa',
          origin: 'HUMAN',
          sourceHash: audit.upsert.mock.calls[0][0].create.sourceHash,
          reviewedAt: new Date(),
        },
      ]);

      expect((await service.findOne('product', 'p1')).translations.fa.stale).toBe(false);
    });

    test('exposes the Russian source so the drawer can show it read-only', async () => {
      const view = await service.findOne('product', 'p1');

      expect(view.source).toEqual({
        name: 'Гвозди строительные',
        description: null,
        keywords: ['гвозди'],
      });
    });

    test('reports an untranslated language as empty and unreviewed', async () => {
      const view = await service.findOne('product', 'p1');

      expect(view.translations.tr).toMatchObject({
        name: null,
        origin: null,
        reviewedAt: null,
        stale: false,
      });
    });
  });

  describe('batch', () => {
    test('never overwrites a translation a person wrote', async () => {
      audit.findMany.mockResolvedValue([{ entityId: 'human-reviewed' }]);

      await service.batch({ entity: 'product', targetLang: 'fa', dryRun: true });

      expect(product.findMany.mock.calls[0][0].where).toEqual({
        nameFa: null,
        id: { notIn: ['human-reviewed'] },
      });
    });

    test('only considers rows with no translation at all', async () => {
      await service.batch({ entity: 'product', targetLang: 'tr', dryRun: true });

      expect(product.findMany.mock.calls[0][0].where).toMatchObject({ nameTr: null });
    });

    test('a dry run calls no provider and writes nothing', async () => {
      product.findMany.mockResolvedValue([row(), row({ id: 'p2' })]);

      const result = await service.batch({ entity: 'product', targetLang: 'fa', dryRun: true });

      expect(result).toMatchObject({ candidates: 2, translated: 0, dryRun: true });
      expect(translate).not.toHaveBeenCalled();
      expect(product.update).not.toHaveBeenCalled();
    });

    test('translates a whole page per field, not per row', async () => {
      product.findMany.mockResolvedValue([row(), row({ id: 'p2', name: 'Ведро' })]);
      translate.mockResolvedValue(['میخ', 'سطل']);

      await service.batch({ entity: 'product', targetLang: 'fa' });

      // name and description are two fields → two calls for two rows.
      expect(translate).toHaveBeenCalledTimes(2);
      expect(translate.mock.calls[0][0]).toEqual(['Гвозди строительные', 'Ведро']);
    });

    test('marks what it wrote as MACHINE and unreviewed', async () => {
      product.findMany.mockResolvedValue([row()]);
      translate.mockResolvedValue(['میخ']);

      await service.batch({ entity: 'product', targetLang: 'fa' });

      expect(audit.upsert.mock.calls[0][0].create).toMatchObject({
        origin: 'MACHINE',
        reviewedAt: null,
      });
    });

    test('skips a row the provider returned nothing for', async () => {
      product.findMany.mockResolvedValue([row()]);
      translate.mockResolvedValue(['   ']);

      const result = await service.batch({ entity: 'product', targetLang: 'fa' });

      expect(result.translated).toBe(0);
      expect(product.update).not.toHaveBeenCalled();
    });

    test('propagates an unconfigured provider instead of writing the source', async () => {
      // Falling back to the Russian text would put Cyrillic in a Persian column
      // and mark it translated — worse than no translation.
      product.findMany.mockResolvedValue([row()]);
      translate.mockRejectedValue(new ServiceUnavailableException('not configured'));

      await expect(service.batch({ entity: 'product', targetLang: 'fa' })).rejects.toThrow(
        ServiceUnavailableException,
      );
      expect(product.update).not.toHaveBeenCalled();
    });
  });

  describe('export / import round trip', () => {
    test('exports untouched rows too, which are the ones worth paying for', async () => {
      product.findMany.mockResolvedValue([row(), row({ id: 'p2', name: 'Ведро' })]);

      const result = await service.exportRows('product', 'fa');

      expect(result.rows).toHaveLength(2);
      expect(result.rows[0]).toMatchObject({
        id: 'p1',
        source_name: 'Гвозди строительные',
        name: '',
        origin: '',
      });
    });

    test('carries the id so the round trip does not match on source text', async () => {
      // A translator may tidy the Russian in passing; the id is the only stable
      // handle back to the row.
      product.findMany.mockResolvedValue([row()]);

      expect((await service.exportRows('product', 'fa')).rows[0].id).toBe('p1');
    });

    test('flattens keyword arrays into one cell and back', async () => {
      product.findMany.mockResolvedValue([row({ keywordsFa: ['میخ', 'اتصال'] })]);

      expect((await service.exportRows('product', 'fa')).rows[0]).toMatchObject({
        source_keywords: 'гвозди',
        keywords: 'میخ; اتصال',
      });
    });

    test('applies an imported row and marks it IMPORT, unreviewed', async () => {
      product.findMany.mockResolvedValue([row()]);
      product.findUnique.mockResolvedValue(row({ nameFa: 'میخ' }));

      const result = await service.importRows(
        'product',
        'fa',
        [{ id: 'p1', name: 'میخ' }],
        'ops@zarify',
      );

      expect(result).toEqual({ applied: 1, skipped: [] });
      expect(updateData()).toEqual({ nameFa: 'میخ' });
      expect(audit.upsert.mock.calls[0][0].create).toMatchObject({
        origin: 'IMPORT',
        reviewedAt: null,
        reviewedBy: 'ops@zarify',
      });
    });

    test('reports rows whose id no longer exists instead of dropping them', async () => {
      // A translator working from a stale export would otherwise see a clean
      // success while nothing changed.
      product.findMany.mockResolvedValue([row()]);

      const result = await service.importRows(
        'product',
        'fa',
        [{ id: 'p1', name: 'میخ' }, { id: 'deleted', name: 'سطل' }],
        'ops@zarify',
      );

      expect(result.applied).toBe(1);
      expect(result.skipped).toEqual(['deleted']);
    });

    test('an imported blank clears the translation, like any other write', async () => {
      product.findMany.mockResolvedValue([row()]);
      product.findUnique.mockResolvedValue(row());

      await service.importRows('product', 'fa', [{ id: 'p1', name: '' }], 'ops@zarify');

      expect(updateData()).toEqual({ nameFa: null });
      expect(audit.deleteMany).toHaveBeenCalled();
    });
  });

  describe('approve', () => {
    test('re-hashes the source so the stale banner clears', async () => {
      product.findUnique.mockResolvedValue(row({ nameFa: 'میخ' }));

      await service.approve('product', 'p1', 'fa', 'm@zarify');

      const args = audit.upsert.mock.calls[0][0];
      expect(args.update.sourceHash).toEqual(args.create.sourceHash);
      expect(args.update.reviewedAt).toBeInstanceOf(Date);
      expect(product.update).not.toHaveBeenCalled();
    });
  });
});
