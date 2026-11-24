import { Body, Controller, Get, Param, Patch, Post, Query } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiQuery, ApiTags } from '@nestjs/swagger';
import { Role } from '@prisma/client';
import { UsersService } from './users.service';
import { StaffService } from './staff.service';
import {
  CreateStaffDto,
  ReviewRegistrationDto,
  SetBlockedDto,
  SetCoordinatesDto,
  UpdateStaffCountriesDto,
} from './dto/users.dto';
import { Roles } from '../auth/decorators/roles.decorator';
import { CurrentUser, JwtUser } from '../auth/decorators/current-user.decorator';

/**
 * Buyers for staff (a manager sees the buyers of their countries) and the
 * owner's team. Method-level @Roles overrides the class-level one.
 */
@ApiTags('users')
@ApiBearerAuth()
@Controller('users')
@Roles(Role.MANAGER, Role.OWNER)
export class UsersController {
  constructor(
    private readonly usersService: UsersService,
    private readonly staffService: StaffService,
  ) {}

  @Get('buyers')
  @ApiOperation({ summary: 'Buyers of the caller’s countries (owner: all)' })
  findBuyers(@CurrentUser() user: JwtUser) {
    return this.usersService.findBuyers(user);
  }

  @Get('registrations')
  @ApiOperation({ summary: 'Buyer registrations in scope (default: PENDING)' })
  @ApiQuery({ name: 'status', required: false, description: 'PENDING | APPROVED | REJECTED | RESUBMIT_REQUIRED | ALL' })
  listRegistrations(@CurrentUser() user: JwtUser, @Query('status') status?: string) {
    return this.usersService.findRegistrations(user, status);
  }

  @Patch(':id/registration')
  @ApiOperation({ summary: 'Approve, reject, or request resubmit for a buyer registration' })
  reviewRegistration(
    @CurrentUser() user: JwtUser,
    @Param('id') id: string,
    @Body() dto: ReviewRegistrationDto,
  ) {
    return this.usersService.reviewRegistration(user, id, dto);
  }

  @Get('staff')
  @Roles(Role.OWNER)
  @ApiOperation({ summary: 'Managers and owners with their countries (owner)' })
  listStaff() {
    return this.staffService.list();
  }

  @Post('staff')
  @Roles(Role.OWNER)
  @ApiOperation({ summary: 'Add a manager; answers with a one-time password (owner)' })
  createStaff(@CurrentUser() user: JwtUser, @Body() dto: CreateStaffDto) {
    return this.staffService.create(user.sub, dto);
  }

  @Patch(':id/countries')
  @Roles(Role.OWNER)
  @ApiOperation({ summary: 'Set the countries a manager works with (owner)' })
  setCountries(@CurrentUser() user: JwtUser, @Param('id') id: string, @Body() dto: UpdateStaffCountriesDto) {
    return this.staffService.setCountries(user.sub, id, dto);
  }

  @Get(':id/detail')
  @ApiOperation({ summary: 'Full user profile + addresses (manager: own countries)' })
  getUserDetail(@CurrentUser() user: JwtUser, @Param('id') id: string) {
    return this.usersService.getUserDetail(user, id);
  }

  @Get(':id/cart')
  @ApiOperation({ summary: "User's current cart items (manager: own countries)" })
  getUserCart(@CurrentUser() user: JwtUser, @Param('id') id: string) {
    return this.usersService.getUserCart(user, id);
  }

  @Get(':id/orders')
  @ApiOperation({ summary: "User's order history (manager: orders of own countries)" })
  getUserOrders(@CurrentUser() user: JwtUser, @Param('id') id: string) {
    return this.usersService.getUserOrders(user, id);
  }

  @Patch(':id/block')
  @ApiOperation({ summary: 'Block or unblock a buyer (manager+) or a manager (owner)' })
  setBlocked(@CurrentUser() user: JwtUser, @Param('id') id: string, @Body() dto: SetBlockedDto) {
    return this.usersService.setBlocked(user, id, dto);
  }

  @Post(':id/reset-password')
  @ApiOperation({ summary: 'Reset the password of a buyer (manager+) or a manager (owner)' })
  resetPassword(@CurrentUser() user: JwtUser, @Param('id') id: string) {
    return this.usersService.resetPassword(user, id);
  }

  @Patch('addresses/:addressId/coordinates')
  @ApiOperation({ summary: "Set lat/lng on an address (manager: the buyer's country)" })
  setAddressCoordinates(
    @CurrentUser() user: JwtUser,
    @Param('addressId') addressId: string,
    @Body() body: SetCoordinatesDto,
  ) {
    return this.usersService.setAddressCoordinates(user, addressId, body.latitude, body.longitude);
  }
}
