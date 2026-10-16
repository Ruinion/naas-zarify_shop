import { BadRequestException } from '@nestjs/common';
import { CharacteristicType } from '@prisma/client';
import { CharacteristicsService } from './characteristics.service';
import type { PrismaService } from '../prisma/prisma.service';

const stored = {
  id: 'c1',
  name: 'Color',
  nameRu: 'Цвет',
  nameTr: null,
  nameFa: null,
  unit: null,
  type: CharacteristicType.STATIC,
  sortOrder: 0,
  values: [],
};

const storedValue = {
  id: 'v1',
  characteristicId: 'c1',
  value: 'Red',
  valueRu: 'Красный',
  valueTr: null,
  valueFa: null,
  sortOrder: 0,
};

function makeService() {
  const prisma = {
    characteristic: {
      findUnique: jest.fn().mockResolvedValue(stored),
      create: jest.fn().mockResolvedValue(stored),
      update: jest.fn().mockResolvedValue(stored),
    },
    characteristicValue: {
      findFirst: jest.fn().mockResolvedValue(storedValue),
      create: jest.fn().mockResolvedValue(storedValue),
      update: jest.fn().mockResolvedValue(storedValue),
    },
  };
  const service = new CharacteristicsService(prisma as unknown as PrismaService);
  return { service, prisma };
}

describe('CharacteristicsService — English falls back to Russian', () => {
  it('creates with the RU name when EN is missing', async () => {
    const { service, prisma } = makeService();

    await service.create({ nameRu: 'Черный' });

    expect(prisma.characteristic.create.mock.calls[0][0].data.name).toBe('Черный');
  });

  it('creates with the RU name when EN is blank', async () => {
    const { service, prisma } = makeService();

    await service.create({ name: '  ', nameRu: ' Черный ' });

    expect(prisma.characteristic.create.mock.calls[0][0].data.name).toBe('Черный');
  });

  it('keeps a given EN name', async () => {
    const { service, prisma } = makeService();

    await service.create({ name: 'Black', nameRu: 'Черный' });

    expect(prisma.characteristic.create.mock.calls[0][0].data.name).toBe('Black');
  });

  it('rejects a characteristic with neither EN nor RU name', async () => {
    const { service, prisma } = makeService();

    await expect(service.create({ name: '', nameRu: ' ' })).rejects.toBeInstanceOf(BadRequestException);
    expect(prisma.characteristic.create).not.toHaveBeenCalled();
  });

  it('update: blank EN takes the RU name sent with it', async () => {
    const { service, prisma } = makeService();

    await service.update('c1', { name: '', nameRu: 'Оттенок' });

    expect(prisma.characteristic.update.mock.calls[0][0].data.name).toBe('Оттенок');
  });

  it('update: blank EN alone takes the stored RU name', async () => {
    const { service, prisma } = makeService();

    await service.update('c1', { name: '' });

    expect(prisma.characteristic.update.mock.calls[0][0].data.name).toBe('Цвет');
  });

  it('update: leaves the name alone when EN is not sent', async () => {
    const { service, prisma } = makeService();

    await service.update('c1', { nameRu: 'Оттенок' });

    expect(prisma.characteristic.update.mock.calls[0][0].data).not.toHaveProperty('name');
  });

  it('creates a value with the RU text when EN is blank', async () => {
    const { service, prisma } = makeService();

    await service.createValue('c1', { value: '', valueRu: 'Черный' });

    expect(prisma.characteristicValue.create.mock.calls[0][0].data.value).toBe('Черный');
  });

  it('rejects a value with neither EN nor RU text', async () => {
    const { service, prisma } = makeService();

    await expect(service.createValue('c1', {})).rejects.toBeInstanceOf(BadRequestException);
    expect(prisma.characteristicValue.create).not.toHaveBeenCalled();
  });

  it('updateValue: blank EN takes the stored RU text', async () => {
    const { service, prisma } = makeService();

    await service.updateValue('c1', 'v1', { value: ' ' });

    expect(prisma.characteristicValue.update.mock.calls[0][0].data.value).toBe('Красный');
  });
});
