import { Module } from '@nestjs/common';
import { ChatModule } from '../chat/chat.module';
import { ProfileController } from './profile.controller';
import { ProfileService } from './profile.service';
import { AccountDeletionService } from './account-deletion.service';

@Module({
  // ChatModule: a deleted account's open chat sockets close at once.
  imports: [ChatModule],
  controllers: [ProfileController],
  providers: [ProfileService, AccountDeletionService],
  // AuthModule: an applicant without a session cancels the registration there.
  exports: [AccountDeletionService],
})
export class ProfileModule {}
