import type { Country } from '@prisma/client';

/**
 * What account management needs from live chat connections, so a change the
 * owner makes applies to open sockets at once (not on the next reconnect).
 * Implemented by ChatGateway; provided under CHAT_SESSIONS.
 */
export interface ChatSessions {
  /** Closes every open chat socket of the account (blocked, or its password reset). */
  endSessions(userId: string): void;
  /** Moves a manager's open sockets to the rooms of their new countries. */
  applyCountries(userId: string, countries: Country[]): void;
}

export const CHAT_SESSIONS = Symbol('CHAT_SESSIONS');
