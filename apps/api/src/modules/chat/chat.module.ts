import { Module } from '@nestjs/common';
import { ChatController } from './chat.controller';
import { ChatService } from './chat.service';
import { ChatGateway } from './chat.gateway';
import { NotificationsModule } from '../notifications/notifications.module';
import { AccessModule } from '../access/access.module';
import { CHAT_SESSIONS } from './chat-sessions';

@Module({
  imports: [NotificationsModule, AccessModule],
  controllers: [ChatController],
  providers: [ChatService, ChatGateway, { provide: CHAT_SESSIONS, useExisting: ChatGateway }],
  exports: [CHAT_SESSIONS],
})
export class ChatModule {}
