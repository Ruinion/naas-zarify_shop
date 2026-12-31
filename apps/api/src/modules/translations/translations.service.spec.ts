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
    updateMany: jest.Mock;
    count: jest.Mock;
  };
  let audit: {
    findMany: jest.Mock;
    findUnique: jest.Mock;
    updateMany: jest.Mock;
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
      updateMany: jest.fn().mockResolvedValue({ count: 1 }),
      count: jest.fn().mockResolvedValue(0),
    };
    audit = {
      findMany: jest.fn().mockResolvedValue([]),
      findUnique: jest.fn().mockResolvedValue(null),
      updateMany: jest.fn().mockResolvedValue({ count: 1 }),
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
    /** The `where` / `data` of the nth conditional product write. */
    const writeArgs = (n = 0) =>
      product.updateMany.mock.calls[n][0] as {
        where: Record<string, unknown>;
        data: Record<string, unknown>;
      };

    test('never touches a language a person wrote or imported', async () => {
      audit.findMany.mockResolvedValue([{ entityId: 'human-reviewed' }, { entityId: 'imported' }]);

      await service.batch({ entity: 'product', targetLang: 'fa', dryRun: true });

      expect(audit.findMany.mock.calls[0][0].where).toEqual({
        entity: 'product',
        lang: 'fa',
        origin: { in: ['HUMAN', 'IMPORT'] },
      });
      expect(product.findMany.mock.calls[0][0].where).toEqual({
        nameFa: null,
        id: { notIn: ['human-reviewed', 'imported'] },
      });
    });

    test('only considers rows with no translation at all', async () => {
      await service.batch({ entity: 'product', targetLang: 'tr', dryRun: true });

      expect(product.findMany.mock.calls[0][0].where).toMatchObject({ nameTr: null });
    });

    test('pages in id order after a cursor, so rows left empty are not fetched again', async () => {
      product.findMany.mockResolvedValue([row({ id: 'p6' }), row({ id: 'p9' })]);

      const result = await service.batch({
        entity: 'product',
        targetLang: 'fa',
        limit: 2,
        dryRun: true,
        afterId: 'p5',
      });

      expect(product.findMany.mock.calls[0][0]).toMatchObject({
        where: { nameFa: null, id: { gt: 'p5' } },
        orderBy: { id: 'asc' },
        take: 2,
      });
      expect(result.lastId).toBe('p9');
    });

    test('a dry run calls no provider and writes nothing', async () => {
      product.findMany.mockResolvedValue([row(), row({ id: 'p2' })]);

      const result = await service.batch({ entity: 'product', targetLang: 'fa', dryRun: true });

      expect(result).toMatchObject({ candidates: 2, translated: 0, dryRun: true });
      expect(translate).not.toHaveBeenCalled();
      expect(product.updateMany).not.toHaveBeenCalled();
    });

    test('translates a whole page per field, not per row', async () => {
      product.findMany.mockResolvedValue([
        row({ description: 'Оцинкованные' }),
        row({ id: 'p2', name: 'Ведро', description: 'Пластиковое' }),
      ]);
      translate.mockImplementation(async (texts: string[]) => texts.map(() => 'میخ'));

      await service.batch({ entity: 'product', targetLang: 'fa' });

      // name and description are two fields → two calls for two rows.
      expect(translate).toHaveBeenCalledTimes(2);
      expect(translate.mock.calls[0][0]).toEqual(['Гвозди строительные', 'Ведро']);
      expect(translate.mock.calls[1][0]).toEqual(['Оцинкованные', 'Пластиковое']);
    });

    test('does not send a field with no Russian text', async () => {
      product.findMany.mockResolvedValue([row({ description: '  ' })]);
      translate.mockResolvedValue(['میخ']);

      const result = await service.batch({ entity: 'product', targetLang: 'fa' });

      expect(translate).toHaveBeenCalledTimes(1);
      expect(writeArgs().data).toEqual({ nameFa: 'میخ' });
      expect(result.cells).toEqual({ written: 1, rejected: 0, changedMeanwhile: 0 });
    });

    test('does not send a field with no Russian in it', async () => {
      product.findMany.mockResolvedValue([row({ name: 'Nike Air Max 90' })]);

      const result = await service.batch({ entity: 'product', targetLang: 'es' });

      expect(translate).not.toHaveBeenCalled();
      expect(result.cells).toEqual({ written: 0, rejected: 0, changedMeanwhile: 0 });
    });

    test('does not fill a field that already has a translation', async () => {
      product.findMany.mockResolvedValue([
        row({ description: 'Оцинкованные', descriptionFa: 'گالوانیزه' }),
      ]);
      translate.mockResolvedValue(['میخ']);

      await service.batch({ entity: 'product', targetLang: 'fa' });

      expect(translate).toHaveBeenCalledTimes(1);
      expect(writeArgs().data).toEqual({ nameFa: 'میخ' });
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
      expect(result.rejected).toEqual({ blank: 1 });
      expect(product.updateMany).not.toHaveBeenCalled();
    });

    test('leaves a cell empty when the machine output is not a translation', async () => {
      product.findMany.mockResolvedValue([row(), row({ id: 'p2', name: 'Размер' })]);
      translate.mockResolvedValue(['Nails', 'Boyut Boyutu']);

      const result = await service.batch({ entity: 'product', targetLang: 'fa' });

      expect(product.updateMany).not.toHaveBeenCalled();
      expect(audit.upsert).not.toHaveBeenCalled();
      expect(result).toMatchObject({
        translated: 0,
        cells: { written: 0, rejected: 2, changedMeanwhile: 0 },
        rejected: { 'not-persian': 1, 'doubled-word': 1 },
      });
    });

    test("rejects Turkish that is only the row's English passed through", async () => {
      product.findMany.mockResolvedValue([
        row({ nameEn: 'Construction nails' }),
        row({ id: 'p2', name: 'Ведро', nameEn: 'Bucket' }),
      ]);
      translate.mockResolvedValue(['construction nails', 'Kova']);

      const result = await service.batch({ entity: 'product', targetLang: 'tr' });

      expect(product.updateMany).toHaveBeenCalledTimes(1);
      expect(writeArgs().where).toMatchObject({ id: 'p2' });
      expect(writeArgs().data).toEqual({ nameTr: 'Kova' });
      expect(result.rejected).toEqual({ 'english-echo': 1 });
    });

    test('writes the accepted field of a row and leaves the rejected one empty', async () => {
      product.findMany.mockResolvedValue([row({ description: 'Оцинкованные' })]);
      translate.mockResolvedValueOnce(['میخ']).mockResolvedValueOnce(['Galvanised']);

      const result = await service.batch({ entity: 'product', targetLang: 'fa' });

      expect(writeArgs().data).toEqual({ nameFa: 'میخ' });
      expect(result).toMatchObject({
        translated: 1,
        cells: { written: 1, rejected: 1, changedMeanwhile: 0 },
      });
    });

    test('never overwrites a column someone filled while it ran', async () => {
      product.findMany.mockResolvedValue([row()]);
      translate.mockResolvedValue(['میخ']);
      product.updateMany.mockResolvedValue({ count: 0 });

      const result = await service.batch({ entity: 'product', targetLang: 'fa' });

      // The write is conditional on every column it fills still being empty.
      expect(writeArgs().where).toEqual({ id: 'p1', nameFa: null });
      expect(audit.upsert).not.toHaveBeenCalled();
      expect(result).toMatchObject({
        translated: 0,
        cells: { written: 0, rejected: 0, changedMeanwhile: 1 },
      });
    });

    test('leaves a row alone when a person took the language over while it ran', async () => {
      product.findMany.mockResolvedValue([row()]);
      translate.mockResolvedValue(['میخ']);
      audit.findUnique.mockResolvedValue({ origin: 'HUMAN', sourceHash: 'h', reviewedAt: new Date() });

      const result = await service.batch({ entity: 'product', targetLang: 'fa' });

      expect(product.updateMany).not.toHaveBeenCalled();
      expect(audit.upsert).not.toHaveBeenCalled();
      expect(result.cells).toEqual({ written: 0, rejected: 0, changedMeanwhile: 1 });
    });

    test('a fill over an earlier partial one is unreviewed again and keeps its source hash', async () => {
      // An approval covered the text that was there, not the text written now;
      // and a source that moved since the earlier fill must still read as stale.
      product.findMany.mockResolvedValue([row({ descriptionFa: 'گالوانیزه' })]);
      translate.mockResolvedValue(['میخ']);
      audit.findUnique.mockResolvedValue({
        origin: 'MACHINE',
        sourceHash: 'earlier',
        reviewedAt: new Date(),
      });

      await service.batch({ entity: 'product', targetLang: 'fa' });

      expect(audit.upsert.mock.calls[0][0].update).toEqual({
        origin: 'MACHINE',
        reviewedAt: null,
        reviewedBy: null,
      });
    });

    test('splits a field across provider calls so no call carries too much text', async () => {
      // The self-hosted translator answers one text after another on one CPU;
      // a page of long descriptions in one call would outrun its timeout.
      const long = (n: number) => `${'Описание '.repeat(n)}`.trim();
      product.findMany.mockResolvedValue([
        row({ id: 'p1', description: long(100) }),
        row({ id: 'p2', description: long(100) }),
        row({ id: 'p3', description: long(100) }),
      ]);
      translate.mockImplementation(async (texts: string[]) => texts.map(() => 'توضیحات'));

      await service.batch({ entity: 'product', targetLang: 'fa' });

      const descriptionCalls = translate.mock.calls.filter(([texts]) =>
        (texts as string[]).every((t) => t.startsWith('Описание')),
      );
      expect(descriptionCalls.map(([texts]) => (texts as string[]).length)).toEqual([2, 1]);
    });

    test('logs every cell the provider answered for, with the verdict', async () => {
      product.findMany.mockResolvedValue([row(), row({ id: 'p2', name: 'Размер' })]);
      translate.mockResolvedValue(['میخ ساختمانی', 'Size']);
      const lines: string[] = [];

      await service.batch(
        { entity: 'product', targetLang: 'fa' },
        { log: (line) => lines.push(line) },
      );

      expect(lines).toEqual([
        expect.stringMatching(/p1 name: ok .*Гвозди строительные.*میخ ساختمانی/),
        expect.stringMatching(/p2 name: not-persian .*Размер.*Size/),
      ]);
    });

    test('propagates an unconfigured provider instead of writing the source', async () => {
      // Falling back to the Russian text would put Cyrillic in a Persian column
      // and mark it translated — worse than no translation.
      product.findMany.mockResolvedValue([row()]);
      translate.mockRejectedValue(new ServiceUnavailableException('not configured'));

      await expect(service.batch({ entity: 'product', targetLang: 'fa' })).rejects.toThrow(
        ServiceUnavailableException,
      );
      expect(product.updateMany).not.toHaveBeenCalled();
    });
  });

  describe('recheck', () => {
    const JUNK = 'دانلود بازی Res'; // "download the game Res" — Latin inside Persian

    beforeEach(() => {
      audit.findMany.mockResolvedValue([{ entityId: 'p1' }]);
      product.findUnique.mockResolvedValue(row());
    });

    test('reads only machine output nobody has reviewed', async () => {
      await service.recheck('product', 'fa');

      expect(audit.findMany.mock.calls[0][0].where).toEqual({
        entity: 'product',
        lang: 'fa',
        origin: 'MACHINE',
        reviewedAt: null,
      });
      expect(product.findMany.mock.calls[0][0].where).toEqual({ id: { in: ['p1'] } });
    });

    test('clears a cell that fails the checks now, on condition it still holds that text', async () => {
      product.findMany.mockResolvedValue([row({ nameFa: JUNK })]);

      const result = await service.recheck('product', 'fa');

      expect(product.updateMany).toHaveBeenCalledWith({
        where: { id: 'p1', nameFa: JUNK },
        data: { nameFa: null },
      });
      expect(result).toMatchObject({
        checked: 1,
        cleared: 1,
        rejected: { 'latin-in-persian': 1 },
      });
    });

    test('drops the audit once the language has no text left', async () => {
      product.findMany.mockResolvedValue([row({ nameFa: JUNK })]);

      await service.recheck('product', 'fa');

      expect(audit.deleteMany).toHaveBeenCalledWith({
        where: { entity: 'product', entityId: 'p1', lang: 'fa' },
      });
    });

    test('keeps the audit while another field of the language has text', async () => {
      product.findMany.mockResolvedValue([
        row({ nameFa: JUNK, description: 'Оцинкованные', descriptionFa: 'گالوانیزه' }),
      ]);
      product.findUnique.mockResolvedValue(
        row({ description: 'Оцинкованные', descriptionFa: 'گالوانیزه' }),
      );

      const result = await service.recheck('product', 'fa');

      expect(result).toMatchObject({ checked: 2, cleared: 1 });
      expect(audit.deleteMany).not.toHaveBeenCalled();
    });

    test('leaves text that passes alone', async () => {
      product.findMany.mockResolvedValue([row({ nameFa: 'میخ' })]);

      const result = await service.recheck('product', 'fa');

      expect(product.updateMany).not.toHaveBeenCalled();
      expect(result).toMatchObject({ checked: 1, cleared: 0 });
    });

    test('leaves a language someone reviewed or took over after it was read', async () => {
      // The guard is an UPDATE of the audit row: it matches only while the
      // language is still machine-written and unreviewed, and holds the row
      // until the clear commits, so an approval cannot land in between.
      product.findMany.mockResolvedValue([row({ nameFa: JUNK })]);
      audit.updateMany.mockResolvedValue({ count: 0 });

      const result = await service.recheck('product', 'fa');

      expect(audit.updateMany.mock.calls[0][0].where).toEqual({
        entity: 'product',
        entityId: 'p1',
        lang: 'fa',
        origin: 'MACHINE',
        reviewedAt: null,
      });
      expect(product.updateMany).not.toHaveBeenCalled();
      expect(result.cleared).toBe(0);
    });

    test('holds a description only to the whole-text rules', async () => {
      product.findMany.mockResolvedValue([
        row({
          name: 'Полка',
          nameEn: 'Shelf',
          nameTr: 'Raf',
          description: 'Современная металлическая полка',
          descriptionEn: 'Modern metal shelf',
          descriptionTr: 'Modern tasarımlı metal raf',
        }),
      ]);

      const result = await service.recheck('product', 'tr');

      expect(result).toMatchObject({ checked: 2, cleared: 0 });
    });

    test("checks Turkish against the row's English", async () => {
      product.findMany.mockResolvedValue([
        row({ name: 'Блузки и рубашки', nameEn: 'Blouse and shirts', nameTr: 'Blouse ve gömlekler' }),
      ]);

      const result = await service.recheck('product', 'tr');

      expect(result.rejected).toEqual({ 'english-echo': 1 });
    });

    test('a dry run counts what it would clear and writes nothing', async () => {
      product.findMany.mockResolvedValue([row({ nameFa: JUNK })]);

      const result = await service.recheck('product', 'fa', { dryRun: true });

      expect(product.updateMany).not.toHaveBeenCalled();
      expect(audit.deleteMany).not.toHaveBeenCalled();
      expect(result).toMatchObject({ checked: 1, cleared: 1, dryRun: true });
    });

    test('does nothing when no machine output is waiting for review', async () => {
      audit.findMany.mockResolvedValue([]);

      const result = await service.recheck('product', 'fa');

      expect(product.findMany).not.toHaveBeenCalled();
      expect(result).toMatchObject({ checked: 0, cleared: 0 });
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
