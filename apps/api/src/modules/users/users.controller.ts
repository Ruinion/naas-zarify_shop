import { Body, Controller, Get, Param, Patch, Post } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { Role } from '@prisma/client';
import { UsersService } from './users.service';
import { SetBlockedDto } from './dto/users.dto';
import { Roles } from '../auth/decorators/roles.decorator';

@ApiTags('users')
@ApiBearerAuth()
@Controller('users')
@Roles(Role.MANAGER, Role.OWNER)
export class UsersController {
  constructor(private readonly usersService: UsersService) {}

  @Get('buyers')
  @ApiOperation({ summary: 'List all buyers (manager+)' })
  findBuyers() {
    return this.usersService.findBuyers();
  }

  @Get(':id/detail')
  @ApiOperation({ summary: 'Full user profile + addresses (manager+)' })
  getUserDetail(@Param('id') id: string) {
    return this.usersService.getUserDetail(id);
  }

  @Get(':id/cart')
  @ApiOperation({ summary: "User's current cart items (manager+)" })
  getUserCart(@Param('id') id: string) {
    return this.usersService.getUserCart(id);
  }

  @Get(':id/orders')
  @ApiOperation({ summary: "User's order history (manager+)" })
  getUserOrders(@Param('id') id: string) {
    return this.usersService.getUserOrders(id);
  }

  @Patch(':id/block')
  @ApiOperation({ summary: 'Block or unblock a user (manager+)' })
  setBlocked(@Param('id') id: string, @Body() dto: SetBlockedDto) {
    return this.usersService.setBlocked(id, dto);
  }

  @Post(':id/reset-password')
  @ApiOperation({ summary: 'Reset user password to a temporary one (manager+)' })
  resetPassword(@Param('id') id: string) {
    return this.usersService.resetPassword(id);
  }

  @Patch('addresses/:addressId/coordinates')
  @ApiOperation({ summary: 'Set lat/lng on an address (manager+)' })
  setAddressCoordinates(
    @Param('addressId') addressId: string,
    @Body() body: { latitude: number | null; longitude: number | null },
  ) {
    return this.usersService.setAddressCoordinates(addressId, body.latitude, body.longitude);
  }
}
