import { BadRequestException, ConflictException, NotFoundException } from '@nestjs/common';
import { compare } from 'bcrypt';
import { StaffService } from './staff.service';
import type { PrismaService } from '../prisma/prisma.service';
import type { ChatSessions } from '../chat/chat-sessions';

type Row = Record<string, unknown> & { id: string; email: string; role: string; phone: string | null };

describe('StaffService — the owner manages managers and their countries', () => {
  let rows: Row[];
  let prisma: { user: Record<string, jest.Mock> };
  let sessions: { endSessions: jest.Mock; applyCountries: jest.Mock };
  let service: StaffService;

  const row = (overrides: Partial<Row>): Row => ({
    id: `u${rows.length + 1}`,
    email: `${rows.length + 1}@x`,
    role: 'BUYER',
    fullName: null,
    phone: null,
    managedCountries: [],
    isBlocked: false,
    createdAt: new Date('2026-10-01T00:00:00Z'),
    password: 'hash',
    ...overrides,
  });

  beforeEach(() => {
    rows = [];
    prisma = {
      user: {
        findUnique: jest.fn(async ({ where }) =>
          rows.find((r) => (where.id ? r.id === where.id : where.email ? r.email === where.email : r.phone === where.phone)) ?? null,
        ),
        findMany: jest.fn(async () => rows.filter((r) => r.role !== 'BUYER')),
        create: jest.fn(async ({ data }) => {
          const created = row(data);
          rows = [...rows, created];
          return created;
        }),
        update: jest.fn(async ({ where, data }) => {
          rows = rows.map((r) => (r.id === where.id ? { ...r, ...data } : r));
          return rows.find((r) => r.id === where.id);
        }),
      },
    };
    sessions = { endSessions: jest.fn(), applyCountries: jest.fn() };
    service = new StaffService(prisma as unknown as PrismaService, sessions as unknown as ChatSessions);
  });

  test('a new manager gets the chosen countries and a one-time password that signs in', async () => {
    const created = await service.create('owner', { email: ' New.Manager@X.com ', countries: ['BY', 'TR'] as never });

    expect(created.member).toEqual(
      expect.objectContaining({ email: 'new.manager@x.com', role: 'MANAGER', managedCountries: ['BY', 'TR'] }),
    );
    expect(created.temporaryPassword).toMatch(/^[0-9a-f]{12}$/);
    const stored = rows.find((r) => r.email === 'new.manager@x.com');
    await expect(compare(created.temporaryPassword, String(stored?.password))).resolves.toBe(true);
  });

  test('an email that is already registered is a conflict', async () => {
    rows = [row({ email: 'taken@x' })];

    await expect(service.create('owner', { email: 'TAKEN@x', countries: [] })).rejects.toBeInstanceOf(ConflictException);
    expect(prisma.user.create).not.toHaveBeenCalled();
  });

  test('a phone that is already registered is a conflict', async () => {
    rows = [row({ phone: '+79990000000' })];

    await expect(
      service.create('owner', { email: 'a@x', phone: '+79990000000', countries: [] }),
    ).rejects.toBeInstanceOf(ConflictException);
  });

  test("the owner replaces a manager's countries", async () => {
    rows = [row({ id: 'm', role: 'MANAGER', managedCountries: ['RU'] })];

    const member = await service.setCountries('owner', 'm', { countries: ['BY'] as never });

    expect(member.managedCountries).toEqual(['BY']);
    // Their open chat sockets move to the new country's room at once.
    expect(sessions.applyCountries).toHaveBeenCalledWith('m', ['BY']);
  });

  test.each(['BUYER', 'OWNER'])('a %s has no countries to set', async (role) => {
    rows = [row({ id: 'x', role })];

    await expect(service.setCountries('owner', 'x', { countries: ['RU'] as never })).rejects.toBeInstanceOf(
      BadRequestException,
    );
    expect(prisma.user.update).not.toHaveBeenCalled();
  });

  test('an unknown account is not found', async () => {
    await expect(service.setCountries('owner', 'ghost', { countries: [] })).rejects.toBeInstanceOf(NotFoundException);
  });

  test('the team list shows staff with their countries', async () => {
    rows = [row({ role: 'BUYER' }), row({ role: 'MANAGER', managedCountries: ['RU'] }), row({ role: 'OWNER' })];

    const team = await service.list();

    expect(team.map((m) => m.role)).toEqual(['MANAGER', 'OWNER']);
    expect(team[0].managedCountries).toEqual(['RU']);
    expect(typeof team[0].createdAt).toBe('string');
  });
});
