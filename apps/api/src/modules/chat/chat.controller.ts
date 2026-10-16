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
  @ApiOperation({
    summary: 'Conversations: a buyer has one with the shop; staff see the buyers of their countries',
  })
  async getThreads(@CurrentUser() user: JwtUser) {
    return this.chatService.threads(user);
  }

  @Get('messages/:partnerId')
  @ApiOperation({ summary: "A conversation's messages (staff: the buyer's id; a buyer: any id, e.g. 'support')" })
  @ApiQuery({ name: 'limit', required: false, type: Number })
  async getMessages(
    @CurrentUser() user: JwtUser,
    @Param('partnerId') partnerId: string,
    @Query('limit') limit?: number,
  ) {
    return this.chatService.history(user, partnerId, limit);
  }
}
