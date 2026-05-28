import { Body, Controller, Delete, Get, Param, Patch, Post } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiResponse, ApiTags } from '@nestjs/swagger';
import { AddressesService } from './addresses.service';
import { CreateAddressDto } from './dto/create-address.dto';
import { UpdateAddressDto } from './dto/update-address.dto';
import { CurrentUser, JwtUser } from '../auth/decorators/current-user.decorator';

@ApiTags('profile')
@ApiBearerAuth()
@Controller('addresses')
export class AddressesController {
  constructor(private readonly addressesService: AddressesService) {}

  @Get()
  @ApiOperation({ summary: 'List all addresses for current user' })
  @ApiResponse({ status: 200, description: 'Array of addresses (primary first)' })
  async findAll(@CurrentUser() user: JwtUser) {
    return this.addressesService.findAll(user.sub);
  }

  @Get(':id')
  @ApiOperation({ summary: 'Get a specific address' })
  @ApiResponse({ status: 200, description: 'Address details' })
  @ApiResponse({ status: 404, description: 'Not found' })
  async findOne(@CurrentUser() user: JwtUser, @Param('id') id: string) {
    return this.addressesService.findOne(user.sub, id);
  }

  @Post()
  @ApiOperation({ summary: 'Create a new address (max 10)' })
  @ApiResponse({ status: 201, description: 'Address created' })
  @ApiResponse({ status: 400, description: 'Limit reached or validation error' })
  async create(@CurrentUser() user: JwtUser, @Body() dto: CreateAddressDto) {
    return this.addressesService.create(user.sub, dto);
  }

  @Patch(':id')
  @ApiOperation({ summary: 'Update an address' })
  @ApiResponse({ status: 200, description: 'Address updated' })
  async update(
    @CurrentUser() user: JwtUser,
    @Param('id') id: string,
    @Body() dto: UpdateAddressDto,
  ) {
    return this.addressesService.update(user.sub, id, dto);
  }

  @Delete(':id')
  @ApiOperation({ summary: 'Delete an address' })
  @ApiResponse({ status: 200, description: 'Address deleted' })
  async remove(@CurrentUser() user: JwtUser, @Param('id') id: string) {
    return this.addressesService.remove(user.sub, id);
  }
}
