import { Body, Controller, Delete, Get, HttpException, HttpStatus, Param, Patch, Post, Query } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiResponse, ApiTags } from '@nestjs/swagger';
import { AddressesService } from './addresses.service';
import { AddressSuggestService } from './address-suggest.service';
import { CreateAddressDto } from './dto/create-address.dto';
import { AddressSuggestQueryDto } from './dto/suggest-address.dto';
import { UpdateAddressDto } from './dto/update-address.dto';
import { CurrentUser, JwtUser } from '../auth/decorators/current-user.decorator';
import { RedisService } from '../redis/redis.service';

/** Suggest + resolve calls per user and minute: a typist needs ~3 a second at most. */
export const SUGGEST_RATE_LIMIT = { maxAttempts: 120, windowSeconds: 60 };

@ApiTags('profile')
@ApiBearerAuth()
@Controller('addresses')
export class AddressesController {
  constructor(
    private readonly addressesService: AddressesService,
    private readonly suggestService: AddressSuggestService,
    private readonly redis: RedisService,
  ) {}

  @Get()
  @ApiOperation({ summary: 'List all addresses for current user' })
  @ApiResponse({ status: 200, description: 'Array of addresses (primary first)' })
  async findAll(@CurrentUser() user: JwtUser) {
    return this.addressesService.findAll(user.sub);
  }

  // Declared before `:id` so Express never treats "suggest" as an address id.
  @Get('suggest')
  @ApiOperation({ summary: 'Standardised address suggestions for the address form (DaData)' })
  @ApiResponse({ status: 200, description: '{ status: OK | UNAVAILABLE, suggestions }' })
  @ApiResponse({ status: 429, description: 'Too many lookups' })
  async suggest(@CurrentUser() user: JwtUser, @Query() query: AddressSuggestQueryDto) {
    await this.assertSuggestQuota(user.sub);
    return this.suggestService.suggest(query.country, query.q);
  }

  @Get('resolve')
  @ApiOperation({ summary: 'One suggestion in full, with coordinates (pass its unrestricted value as q)' })
  @ApiResponse({ status: 200, description: '{ status: OK | UNAVAILABLE, address }' })
  @ApiResponse({ status: 429, description: 'Too many lookups' })
  async resolve(@CurrentUser() user: JwtUser, @Query() query: AddressSuggestQueryDto) {
    await this.assertSuggestQuota(user.sub);
    return this.suggestService.resolve(query.country, query.q);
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

  /** The shared DaData quota is 10,000 a day: one runaway client must not drain it. */
  private async assertSuggestQuota(userId: string): Promise<void> {
    const limit = await this.redis.checkRateLimit(
      `rate:addr-suggest:${userId}`,
      SUGGEST_RATE_LIMIT.maxAttempts,
      SUGGEST_RATE_LIMIT.windowSeconds,
    );
    if (!limit.allowed) {
      throw new HttpException(
        { statusCode: HttpStatus.TOO_MANY_REQUESTS, message: 'Too many lookups, try again later', retryAfter: limit.retryAfter },
        HttpStatus.TOO_MANY_REQUESTS,
      );
    }
  }
}
