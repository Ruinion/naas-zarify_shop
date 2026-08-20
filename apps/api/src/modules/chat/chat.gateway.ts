import {
  WebSocketGateway,
  WebSocketServer,
  SubscribeMessage,
  OnGatewayConnection,
  OnGatewayDisconnect,
  ConnectedSocket,
  MessageBody,
} from '@nestjs/websockets';
import { Logger } from '@nestjs/common';
import { Server, Socket } from 'socket.io';
import { ConfigService } from '@nestjs/config';
import * as jwt from 'jsonwebtoken';
import { ChatService } from './chat.service';

interface AuthenticatedSocket extends Socket {
  userId?: string;
  userRole?: string;
}

@WebSocketGateway({
  cors: {
    origin: [
      'http://localhost:3001',
      'http://127.0.0.1:3001',
      'http://localhost:3002',
      'http://127.0.0.1:3002',
      'http://localhost:19006',
    ],
    credentials: true,
  },
  namespace: '/chat',
})
export class ChatGateway implements OnGatewayConnection, OnGatewayDisconnect {
  @WebSocketServer()
  server: Server;

  private readonly logger = new Logger(ChatGateway.name);

  constructor(
    private readonly chatService: ChatService,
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
      const payload = jwt.verify(token, secret) as any;

      client.userId = payload.sub;
      client.userRole = payload.role;

      // Join personal room
      client.join(`user:${payload.sub}`);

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

  // ─── Send message ───

  @SubscribeMessage('send_message')
  async handleMessage(
    @ConnectedSocket() client: AuthenticatedSocket,
    @MessageBody() data: { receiverId: string; text: string },
  ) {
    if (!client.userId) return;

    const message = await this.chatService.sendMessage(
      client.userId,
      data.receiverId,
      data.text,
    );

    // Emit to receiver's room
    this.server.to(`user:${data.receiverId}`).emit('new_message', message);

    // Confirm to sender
    return message;
  }

  // ─── Mark messages as read ───

  @SubscribeMessage('mark_read')
  async handleMarkRead(
    @ConnectedSocket() client: AuthenticatedSocket,
    @MessageBody() data: { partnerId: string },
  ) {
    if (!client.userId) return;

    await this.chatService.getMessages(client.userId, data.partnerId);

    // Notify partner that messages were read
    this.server.to(`user:${data.partnerId}`).emit('messages_read', {
      readBy: client.userId,
    });
  }

  // ─── Typing indicator ───

  @SubscribeMessage('typing')
  handleTyping(
    @ConnectedSocket() client: AuthenticatedSocket,
    @MessageBody() data: { receiverId: string; isTyping: boolean },
  ) {
    if (!client.userId) return;

    this.server.to(`user:${data.receiverId}`).emit('typing', {
      userId: client.userId,
      isTyping: data.isTyping,
    });
  }
}
