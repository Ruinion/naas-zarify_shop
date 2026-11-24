import {
  BadRequestException,
  ConflictException,
  Inject,
  Injectable,
  Logger,
  NotFoundException,
} from '@nestjs/common';
import { Prisma, RegistrationStatus, Role } from '@prisma/client';
import { randomBytes } from 'crypto';
import { hash } from 'bcrypt';
import type { CreatedStaffMember, StaffMember } from '@zarify/shared-types';
import { PrismaService } from '../prisma/prisma.service';
import { CHAT_SESSIONS, type ChatSessions } from '../chat/chat-sessions';
import { CreateStaffDto, UpdateStaffCountriesDto } from './dto/users.dto';

const BCRYPT_ROUNDS = 12;

const STAFF_SELECT = {
  id: true,
  email: true,
  role: true,
  fullName: true,
  phone: true,
  managedCountries: true,
  isBlocked: true,
  createdAt: true,
} as const;

type StaffRow = Prisma.UserGetPayload<{ select: typeof STAFF_SELECT }>;

function toStaffMember(row: StaffRow): StaffMember {
  return {
    id: row.id,
    email: row.email,
    role: row.role as StaffMember['role'],
    fullName: row.fullName,
    phone: row.phone,
    managedCountries: row.managedCountries as StaffMember['managedCountries'],
    isBlocked: row.isBlocked,
    createdAt: row.createdAt.toISOString(),
  };
}

/**
 * The owner's team: manager accounts and the countries each one works with.
 * Owner-only (enforced on the controller). Blocking and password resets of
 * managers reuse UsersService, which already restricts them to the owner.
 */
@Injectable()
export class StaffService {
  private readonly logger = new Logger(StaffService.name);

  constructor(
    private readonly prisma: PrismaService,
    @Inject(CHAT_SESSIONS) private readonly sessions: ChatSessions,
  ) {}

  async list(): Promise<StaffMember[]> {
    const rows = await this.prisma.user.findMany({
      where: { role: { in: [Role.MANAGER, Role.OWNER] } },
      select: STAFF_SELECT,
      orderBy: [{ role: 'desc' }, { createdAt: 'asc' }],
    });
    return rows.map(toStaffMember);
  }

  /** A new manager with a one-time password the owner hands over. */
  async create(actorId: string, dto: CreateStaffDto): Promise<CreatedStaffMember> {
    const email = dto.email.trim().toLowerCase();
    const phone = dto.phone?.trim() || null;

    if (await this.prisma.user.findUnique({ where: { email }, select: { id: true } })) {
      throw new ConflictException('This email is already registered');
    }
    if (phone && (await this.prisma.user.findUnique({ where: { phone }, select: { id: true } }))) {
      throw new ConflictException('This phone number is already registered');
    }

    const temporaryPassword = randomBytes(6).toString('hex');
    try {
      const row = await this.prisma.user.create({
        data: {
          email,
          phone,
          fullName: dto.fullName?.trim() || null,
          password: await hash(temporaryPassword, BCRYPT_ROUNDS),
          role: Role.MANAGER,
          managedCountries: dto.countries,
          // Staff must sign in immediately; buyer approval gate does not apply.
          registrationStatus: RegistrationStatus.APPROVED,
        },
        select: STAFF_SELECT,
      });
      this.logger.log(`Owner ${actorId} added manager ${row.id} (${email}) for [${dto.countries.join(', ')}]`);
      return { member: toStaffMember(row), temporaryPassword };
    } catch (err) {
      // Two owners adding the same person at once: the unique index decides.
      if (err instanceof Prisma.PrismaClientKnownRequestError && err.code === 'P2002') {
        throw new ConflictException('This email or phone number is already registered');
      }
      throw err;
    }
  }

  /** Replaces the countries a manager works with; applies on their next request. */
  async setCountries(actorId: string, userId: string, dto: UpdateStaffCountriesDto): Promise<StaffMember> {
    const user = await this.prisma.user.findUnique({
      where: { id: userId },
      select: { role: true, managedCountries: true },
    });
    if (!user) throw new NotFoundException('User not found');
    if (user.role !== Role.MANAGER) {
      throw new BadRequestException('Only managers have countries; the owner sees every country');
    }
    const row = await this.prisma.user.update({
      where: { id: userId },
      data: { managedCountries: dto.countries },
      select: STAFF_SELECT,
    });
    // Their open chat sockets hear the new countries (and stop hearing the old) now.
    this.sessions.applyCountries(userId, dto.countries);
    this.logger.log(
      `Owner ${actorId} set manager ${userId} countries [${(user.managedCountries ?? []).join(', ')}] → [${dto.countries.join(', ')}]`,
    );
    return toStaffMember(row);
  }
}
