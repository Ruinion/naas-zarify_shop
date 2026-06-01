import { Body, Controller, Get, Patch, Post, Query } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiQuery, ApiTags } from '@nestjs/swagger';
import { Currency, Role } from '@prisma/client';
import { IsEnum, IsNumber, Min } from 'class-validator';
import { ApiProperty } from '@nestjs/swagger';
import { CurrencyService } from './currency.service';
import { Roles } from '../auth/decorators/roles.decorator';
import { Public } from '../auth/decorators/public.decorator';

class UpdateRateDto {
  @ApiProperty({ enum: Currency }) @IsEnum(Currency) from: Currency;
  @ApiProperty({ enum: Currency }) @IsEnum(Currency) to: Currency;
  @ApiProperty({ example: 92.5 }) @IsNumber() @Min(0) rate: number;
}

@ApiTags('currency')
@Controller('currency')
export class CurrencyController {
  constructor(private readonly currencyService: CurrencyService) {}

  @Get('rates')
  @Public()
  @ApiOperation({ summary: 'Get all currency rates' })
  async getAllRates() {
    return this.currencyService.getAllRates();
  }

  @Get('cbr')
  @Public()
  @ApiOperation({ summary: 'Full CBR currency list (rate to RUB + derived rate to CNY)' })
  async getCbrRates() {
    return this.currencyService.getCbrRates();
  }

  @Get('rate')
  @Public()
  @ApiOperation({ summary: 'Get rate for a pair' })
  @ApiQuery({ name: 'from', enum: Currency })
  @ApiQuery({ name: 'to', enum: Currency })
  async getRate(@Query('from') from: Currency, @Query('to') to: Currency) {
    return this.currencyService.getRate(from, to);
  }

  @Get('convert')
  @Public()
  @ApiOperation({ summary: 'Convert an amount' })
  @ApiQuery({ name: 'amount', type: Number })
  @ApiQuery({ name: 'from', enum: Currency })
  @ApiQuery({ name: 'to', enum: Currency })
  async convert(
    @Query('amount') amount: number,
    @Query('from') from: Currency,
    @Query('to') to: Currency,
  ) {
    return this.currencyService.convertPrice(+amount, from, to);
  }

  @Patch('rates')
  @Roles(Role.MANAGER, Role.OWNER)
  @ApiBearerAuth()
  @ApiOperation({ summary: 'Update currency rate (manager only)' })
  async updateRate(@Body() dto: UpdateRateDto) {
    return this.currencyService.updateRate(dto.from, dto.to, dto.rate);
  }

  @Post('refresh')
  @Roles(Role.MANAGER, Role.OWNER)
  @ApiBearerAuth()
  @ApiOperation({ summary: 'Trigger rate refresh (mock in dev)' })
  async refresh() {
    return this.currencyService.refreshRates();
  }
}
