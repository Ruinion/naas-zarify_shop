import {
  WebSocketGateway,
  WebSocketServer,
  SubscribeMessage,
  OnGatewayConnection,
  OnGatewayDisconnect,
  ConnectedSocket,
  MessageBody,
} from '@nestjs/websockets';
import { HttpException, Logger } from '@nestjs/common';
import { Country, Role } from '@prisma/client';
import { Server, Socket } from 'socket.io';
import { ConfigService } from '@nestjs/config';
import * as jwt from 'jsonwebtoken';
import { SUPPORT_THREAD_ID } from '@zarify/shared-types';
import { ChatService, type Conversation } from './chat.service';
import type { ChatSessions } from './chat-sessions';
import { StaffScopeService } from '../access/staff-scope.service';

interface AuthenticatedSocket extends Socket {
  userId?: string;
  userRole?: string;
  /** A buyer's region at connect time (typing indicators only). */
  region?: Country | null;
}

interface SendPayload {
  /** The buyer (staff) or anything (a buyer: ignored, they have one conversation). */
  partnerId?: string;
  /** Pre-regional clients name the other person here. */
  receiverId?: string;
  text?: string;
}

const isStaffRole = (role?: string) => role === Role.MANAGER || role === Role.OWNER;

/** Every owner listens here; buyers without a region reach only this room. */
const OWNERS_ROOM = 'staff:all';
const regionRoom = (country: Country) => `staff:${country}`;
const userRoom = (id: string) => `user:${id}`;

/** Who hears about a buyer's conversation: the buyer and the region's staff. */
function staffRooms(region: Country | null): string[] {
  return region ? [OWNERS_ROOM, regionRoom(region)] : [OWNERS_ROOM];
}

function errorOf(err: unknown): { error: string } {
  if (err instanceof HttpException) return { error: err.message };
  return { error: 'Message could not be sent' };
}

/** Every staff room, for moving a manager between countries. */
const ALL_STAFF_ROOMS = [OWNERS_ROOM, ...Object.values(Country).map(regionRoom)];

/**
 * Real-time side of regional chats (ChatService has the rules). Staff join a
 * room per country they work with. When the owner changes a manager's
 * countries or blocks an account, ChatSessions applies it to the open sockets
 * at once (this process's sockets: the API runs as one instance), and every
 * request is checked against the database anyway.
 */
// Allowed browser origins come from CorsIoAdapter (CORS_ORIGINS), see main.ts.
@WebSocketGateway({ namespace: '/chat' })
export class ChatGateway implements OnGatewayConnection, OnGatewayDisconnect, ChatSessions {
  @WebSocketServer()
  server: Server;

  private readonly logger = new Logger(ChatGateway.name);

  constructor(
    private readonly chatService: ChatService,
    private readonly scope: StaffScopeService,
    private readonly config: ConfigService,
  ) {}

  // ─── Connection auth via JWT ───

  async handleConnection(client: AuthenticatedSocket) {
    try {
      const token =
        client.handshake.auth?.token ||
        client.handshake.headers?.authorization?.replace('Bearer ', '');

      if (!token) {
        client.disconnect();
        return;
      }

      const secret = this.config.get<string>('JWT_ACCESS_SECRET')!;
      const payload = jwt.verify(token, secret) as { sub: string; role: string };

      // A blocked account keeps a valid access token for a few minutes.
      if (!(await this.chatService.isActive(payload.sub))) {
        client.disconnect();
        return;
      }

      client.userId = payload.sub;
      client.userRole = payload.role;
      await client.join(userRoom(payload.sub));
      await client.join(await this.roomsFor(client));

      this.logger.log(`Client connected: ${payload.sub} (${payload.role})`);
    } catch {
      client.disconnect();
    }
  }

  handleDisconnect(client: AuthenticatedSocket) {
    if (client.userId) {
      this.logger.log(`Client disconnected: ${client.userId}`);
    }
  }

  // ─── ChatSessions: account changes reach open sockets ───

  endSessions(userId: string): void {
    this.server?.in(userRoom(userId)).disconnectSockets(true);
  }

  applyCountries(userId: string, countries: Country[]): void {
    if (!this.server) return;
    const sockets = this.server.in(userRoom(userId));
    sockets.socketsLeave(ALL_STAFF_ROOMS);
    if (countries.length > 0) sockets.socketsJoin(countries.map(regionRoom));
  }

  /** The country rooms of a staff member; a buyer's region is remembered instead. */
  private async roomsFor(client: AuthenticatedSocket): Promise<string[]> {
    const actor = { sub: client.userId!, role: client.userRole! };
    if (!isStaffRole(actor.role)) {
      client.region = await this.scope.buyerRegion(actor.sub);
      return [];
    }
    const scope = await this.scope.scopeOf(actor);
    return scope.kind === 'all' ? [OWNERS_ROOM] : scope.countries.map(regionRoom);
  }

  private actor(client: AuthenticatedSocket) {
    return { sub: client.userId!, role: client.userRole! };
  }

  // ─── Send message ───

  @SubscribeMessage('send_message')
  async handleMessage(@ConnectedSocket() client: AuthenticatedSocket, @MessageBody() data: SendPayload) {
    if (!client.userId) return;
    try {
      const sent = await this.chatService.send(
        this.actor(client),
        data?.partnerId ?? data?.receiverId,
        data?.text,
      );
      // The sender's other tabs and devices hear it too; this socket gets the ack.
      client
        .to([userRoom(sent.buyerId), ...staffRooms(sent.region)])
        .emit('new_message', sent.message);
      return sent.message;
    } catch (err) {
      return errorOf(err);
    }
  }

  // ─── Mark messages as read ───

  @SubscribeMessage('mark_read')
  async handleMarkRead(@ConnectedSocket() client: AuthenticatedSocket, @MessageBody() data: { partnerId?: string }) {
    if (!client.userId) return;
    try {
      const conversation = await this.chatService.markRead(this.actor(client), data?.partnerId ?? '');
      this.emitRead(client, conversation);
    } catch (err) {
      return errorOf(err);
    }
  }

  private emitRead(client: AuthenticatedSocket, conversation: Conversation) {
    const toStaff = !isStaffRole(client.userRole);
    const rooms = toStaff ? staffRooms(conversation.region) : [userRoom(conversation.buyerId)];
    this.server.to(rooms).emit('messages_read', {
      readBy: toStaff ? client.userId : SUPPORT_THREAD_ID,
      buyerId: conversation.buyerId,
    });
  }

  // ─── Typing indicator ───

  @SubscribeMessage('typing')
  async handleTyping(
    @ConnectedSocket() client: AuthenticatedSocket,
    @MessageBody() data: { partnerId?: string; receiverId?: string; isTyping?: boolean },
  ) {
    if (!client.userId) return;
    const isTyping = data?.isTyping === true;

    if (!isStaffRole(client.userRole)) {
      client.to(staffRooms(client.region ?? null)).emit('typing', {
        userId: client.userId,
        buyerId: client.userId,
        isTyping,
      });
      return;
    }
    try {
      const { buyerId } = await this.chatService.conversationFor(
        this.actor(client),
        data?.partnerId ?? data?.receiverId,
      );
      // The buyer sees "the shop is typing": their thread's partner id.
      this.server.to(userRoom(buyerId)).emit('typing', { userId: SUPPORT_THREAD_ID, buyerId, isTyping });
    } catch (err) {
      return errorOf(err);
    }
  }
}
