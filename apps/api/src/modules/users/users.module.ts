import { Module } from '@nestjs/common';
import { AccessModule } from '../access/access.module';
import { ChatModule } from '../chat/chat.module';
import { UsersController } from './users.controller';
import { UsersService } from './users.service';
import { StaffService } from './staff.service';

@Module({
  // ChatModule: blocks and country changes reach open chat sockets at once.
  imports: [AccessModule, ChatModule],
  controllers: [UsersController],
  providers: [UsersService, StaffService],
})
export class UsersModule {}
