import { Body, Controller, Delete, Get, Param, Patch, Post, Put, Query } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiParam, ApiQuery, ApiTags } from '@nestjs/swagger';
import { Currency, Role } from '@prisma/client';
import { IsEnum, IsNumber, IsPositive, Max, Min } from 'class-validator';
import { ApiProperty } from '@nestjs/swagger';
import { CurrencyService, MAX_MANUAL_RATE } from './currency.service';
import { Roles } from '../auth/decorators/roles.decorator';
import { Public } from '../auth/decorators/public.decorator';
import { CurrentUser, type JwtUser } from '../auth/decorators/current-user.decorator';

class UpdateRateDto {
  @ApiProperty({ enum: Currency }) @IsEnum(Currency) from: Currency;
  @ApiProperty({ enum: Currency }) @IsEnum(Currency) to: Currency;
  @ApiProperty({ example: 92.5 }) @IsNumber() @Min(0) rate: number;
}

/** PUT /currency/cbr/:code/manual: the owner's own rate, roubles per one unit. */
class ManualRateDto {
  @ApiProperty({ example: 81.25, description: 'Roubles per ONE unit of the currency' })
  @IsNumber({ allowNaN: false, allowInfinity: false, maxDecimalPlaces: 6 })
  @IsPositive()
  @Max(MAX_MANUAL_RATE)
  rateToRub: number;
}

/**
 * Exchange rates. Reading is public (every client converts prices for
 * display); changing them is the owner's: the rates apply to every country.
 */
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
  @ApiOperation({
    summary: 'Full CBR currency list (rate to RUB + derived rate to CNY), with the owner’s manual rates applied',
  })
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
  @Roles(Role.OWNER)
  @ApiBearerAuth()
  @ApiOperation({ summary: 'Update one stored pair (owner; the next sync recomputes pairs)' })
  async updateRate(@Body() dto: UpdateRateDto) {
    return this.currencyService.updateRate(dto.from, dto.to, dto.rate);
  }

  @Put('cbr/:code/manual')
  @Roles(Role.OWNER)
  @ApiBearerAuth()
  @ApiParam({ name: 'code', example: 'USD' })
  @ApiOperation({ summary: 'Set a manual rate for a currency (owner); kept by the daily sync' })
  async setManualRate(
    @CurrentUser() user: JwtUser,
    @Param('code') code: string,
    @Body() dto: ManualRateDto,
  ) {
    return this.currencyService.setManualRate(code, dto.rateToRub, user.sub);
  }

  @Delete('cbr/:code/manual')
  @Roles(Role.OWNER)
  @ApiBearerAuth()
  @ApiParam({ name: 'code', example: 'USD' })
  @ApiOperation({ summary: 'Go back to the Central Bank rate for a currency (owner)' })
  async clearManualRate(@Param('code') code: string) {
    return this.currencyService.clearManualRate(code);
  }

  @Post('refresh')
  @Roles(Role.OWNER)
  @ApiBearerAuth()
  @ApiOperation({
    summary: 'Update ALL rates from the Central Bank now (owner); replaces every manual rate',
  })
  async refresh() {
    return this.currencyService.refreshRates({ keepManual: false });
  }
}
