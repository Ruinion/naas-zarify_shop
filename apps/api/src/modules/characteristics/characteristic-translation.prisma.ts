import type { Prisma, PrismaClient } from '@prisma/client';
import type { TargetLang } from '../translations/dto/translation.dto';
import type {
  CharacteristicKind,
  CharacteristicTranslationStore,
  TranslatableRow,
} from './characteristic-translation';

const CHARACTERISTIC_COLUMN: Record<TargetLang, 'name' | 'nameTr' | 'nameFa' | 'nameEs'> = {
  en: 'name',
  tr: 'nameTr',
  fa: 'nameFa',
  es: 'nameEs',
};

const VALUE_COLUMN: Record<TargetLang, 'value' | 'valueTr' | 'valueFa' | 'valueEs'> = {
  en: 'value',
  tr: 'valueTr',
  fa: 'valueFa',
  es: 'valueEs',
};

export function prismaCharacteristicTranslationStore(
  prisma: PrismaClient,
): CharacteristicTranslationStore {
  return {
    async list(kind: CharacteristicKind): Promise<TranslatableRow[]> {
      if (kind === 'characteristic') {
        const rows = await prisma.characteristic.findMany({
          select: { id: true, name: true, nameRu: true, nameTr: true, nameFa: true, nameEs: true },
          orderBy: { sortOrder: 'asc' },
        });
        return rows.map((r) => ({
          id: r.id,
          en: r.name,
          ru: r.nameRu,
          tr: r.nameTr,
          fa: r.nameFa,
          es: r.nameEs,
        }));
      }
      const rows = await prisma.characteristicValue.findMany({
        select: { id: true, value: true, valueRu: true, valueTr: true, valueFa: true, valueEs: true },
        orderBy: [{ characteristicId: 'asc' }, { sortOrder: 'asc' }],
      });
      return rows.map((r) => ({
        id: r.id,
        en: r.value,
        ru: r.valueRu,
        tr: r.valueTr,
        fa: r.valueFa,
        es: r.valueEs,
      }));
    },

    async write(kind, id, lang, expected, text): Promise<boolean> {
      // updateMany so the current value can be part of the condition: a row a
      // manager edited after it was read matches nothing and is left alone.
      if (kind === 'characteristic') {
        const column = CHARACTERISTIC_COLUMN[lang];
        const { count } = await prisma.characteristic.updateMany({
          where: { id, [column]: expected } as Prisma.CharacteristicWhereInput,
          data: { [column]: text },
        });
        return count === 1;
      }
      const column = VALUE_COLUMN[lang];
      const { count } = await prisma.characteristicValue.updateMany({
        where: { id, [column]: expected } as Prisma.CharacteristicValueWhereInput,
        data: { [column]: text },
      });
      return count === 1;
    },
  };
}
