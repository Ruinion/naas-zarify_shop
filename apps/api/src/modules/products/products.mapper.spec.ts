import { Prisma } from '@prisma/client';
import type { Characteristic, CharacteristicValue } from '@prisma/client';
import { characteristicNameText, characteristicValueText } from '@zarify/shared-types';
import type { ContentLang } from '@zarify/shared-types';
import { toProductDetail } from './products.mapper';

type DetailRow = Parameters<typeof toProductDetail>[0];

const at = new Date('2026-10-18T00:00:00Z');

const material: Characteristic = {
  id: 'ch-material', name: 'Material', nameRu: 'Материал', nameTr: 'Malzeme', nameFa: 'جنس', nameEs: 'Material',
  unit: null, type: 'STATIC', sortOrder: 0, createdAt: at, updatedAt: at,
};
const viscose: CharacteristicValue = {
  id: 'cv-viscose', characteristicId: 'ch-material',
  value: 'Viscose', valueRu: 'Вискоза', valueTr: 'Viskon', valueFa: 'ویسکوز', valueEs: 'Viscosa',
  sortOrder: 0, createdAt: at,
};
// Translated into Russian only, like the sizes and numbers the backfill skips.
const width: Characteristic = {
  id: 'ch-width', name: 'Width', nameRu: 'Ширина', nameTr: null, nameFa: null, nameEs: null,
  unit: 'cm', type: 'STATIC', sortOrder: 1, createdAt: at, updatedAt: at,
};
const width140: CharacteristicValue = {
  id: 'cv-140', characteristicId: 'ch-width',
  value: '140', valueRu: '140', valueTr: null, valueFa: null, valueEs: null,
  sortOrder: 0, createdAt: at,
};

function productRow(): DetailRow {
  const assignment = (id: string, sortOrder: number, characteristic: Characteristic, value: CharacteristicValue) => ({
    id, productId: 'p1', characteristicId: characteristic.id, characteristicValueId: value.id, sortOrder,
    characteristic, characteristicValue: value,
  });
  return {
    id: 'p1', subSubcategoryId: 'ss1',
    name: 'Платье', nameEn: 'Dress', nameTr: null, nameFa: null, nameEs: null,
    description: null, descriptionEn: null, descriptionTr: null, descriptionFa: null, descriptionEs: null,
    sku: 'SKU-1',
    keywords: [], keywordsEn: [], keywordsTr: [], keywordsFa: [], keywordsEs: [],
    minOrderQty: 12, basePrice: new Prisma.Decimal(100), stock: 0, weightKg: null, volumeM3: null,
    isActive: true, status: 'ACTIVE', createdAt: at, updatedAt: at,
    ratingBase: new Prisma.Decimal('4.80'), ratingSum: 0, ratingCount: 0,
    media: [], priceTiers: [], subSubcategory: null, _count: { variants: 0 },
    // Stored out of order: the mapper sorts by sortOrder.
    characteristics: [assignment('pc2', 1, width, width140), assignment('pc1', 0, material, viscose)],
    variantAxes: [],
    variants: [],
  } as unknown as DetailRow;
}

describe('product detail characteristics', () => {
  test('go out in every language, beside the English and Russian old apps read', () => {
    const { characteristics } = toProductDetail(productRow(), 'ru');

    expect(characteristics).toEqual([
      {
        id: 'pc1',
        characteristicId: 'ch-material',
        characteristicName: 'Material',
        characteristicNameRu: 'Материал',
        characteristicNameTr: 'Malzeme',
        characteristicNameFa: 'جنس',
        characteristicNameEs: 'Material',
        unit: null,
        valueId: 'cv-viscose',
        value: 'Viscose',
        valueRu: 'Вискоза',
        valueTr: 'Viskon',
        valueFa: 'ویسکوز',
        valueEs: 'Viscosa',
        sortOrder: 0,
      },
      {
        id: 'pc2',
        characteristicId: 'ch-width',
        characteristicName: 'Width',
        characteristicNameRu: 'Ширина',
        characteristicNameTr: null,
        characteristicNameFa: null,
        characteristicNameEs: null,
        unit: 'cm',
        valueId: 'cv-140',
        value: '140',
        valueRu: '140',
        valueTr: null,
        valueFa: null,
        valueEs: null,
        sortOrder: 1,
      },
    ]);
  });

  test('are the same whatever language the request asked for', () => {
    const russian = toProductDetail(productRow(), 'ru').characteristics;

    for (const lang of ['en', 'tr', 'fa', 'es'] as const) {
      expect(toProductDetail(productRow(), lang).characteristics).toEqual(russian);
    }
  });

  // Turkish tries the Russian before the English, like the storefront filters.
  test.each<[ContentLang, string[]]>([
    ['ru', ['Материал: Вискоза', 'Ширина: 140']],
    ['tr', ['Malzeme: Viskon', 'Ширина: 140']],
    ['fa', ['جنس: ویسکوز', 'Width: 140']],
    ['es', ['Material: Viscosa', 'Width: 140']],
    ['en', ['Material: Viscose', 'Width: 140']],
  ])('read in %s, show its own text or the English base', (lang, rows) => {
    const { characteristics } = toProductDetail(productRow(), lang);

    expect(characteristics.map((c) => `${characteristicNameText(c, lang)}: ${characteristicValueText(c, lang)}`)).toEqual(
      rows,
    );
  });
});
