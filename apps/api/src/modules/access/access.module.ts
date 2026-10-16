import { Module } from '@nestjs/common';
import { StaffScopeService } from './staff-scope.service';

/** Regional access for staff: which countries' orders, buyers and chats a manager sees. */
@Module({
  providers: [StaffScopeService],
  exports: [StaffScopeService],
})
export class AccessModule {}
