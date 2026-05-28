import { Controller, Get, Param, Query } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiQuery, ApiTags } from '@nestjs/swagger';
import { ChatService } from './chat.service';
import { CurrentUser, JwtUser } from '../auth/decorators/current-user.decorator';

@ApiTags('chat')
@ApiBearerAuth()
@Controller('chat')
export class ChatController {
  constructor(private readonly chatService: ChatService) {}

  @Get('threads')
  @ApiOperation({ summary: 'List chat threads with unread counts' })
  async getThreads(@CurrentUser() user: JwtUser) {
    return this.chatService.getThreads(user.sub, user.role);
  }

  @Get('messages/:partnerId')
  @ApiOperation({ summary: 'Get message history with a user' })
  @ApiQuery({ name: 'limit', required: false, type: Number })
  async getMessages(
    @CurrentUser() user: JwtUser,
    @Param('partnerId') partnerId: string,
    @Query('limit') limit?: number,
  ) {
    return this.chatService.getMessages(user.sub, partnerId, limit ?? 50);
  }
}
