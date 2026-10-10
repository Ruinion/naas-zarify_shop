import { Controller, Get, HttpException, HttpStatus, Query, Req } from '@nestjs/common';
import { ApiOperation, ApiResponse, ApiTags } from '@nestjs/swagger';
import { ApiProperty } from '@nestjs/swagger';
import { IsIn, Matches } from 'class-validator';
import type { Request } from 'express';
import { SIGNUP_COUNTRIES, type CompanyLookupResponse, type SignupCountry } from '@zarify/shared-types';
import { Public } from '../auth/decorators/public.decorator';
import { rateLimitClientKey } from '../../common/http/client-key';
import { RedisService } from '../redis/redis.service';
import { CompanyLookupService } from './company-lookup.service';

/** Lookups per IP and window: generous for a person, tight for a scraper. */
export const LOOKUP_RATE_LIMIT = { maxAttempts: 20, windowSeconds: 10 * 60 };

export class CompanyLookupQueryDto {
  @ApiProperty({ enum: SIGNUP_COUNTRIES, example: 'RU' })
  @IsIn(SIGNUP_COUNTRIES as unknown as string[])
  country: SignupCountry;

  @ApiProperty({ example: '7707083893', description: 'ИНН (Russia, 10/12 digits) or УНП (Belarus, 9 digits)' })
  @Matches(/^\d{9,12}$/, { message: 'taxId must be 9–12 digits' })
  taxId: string;
}

@ApiTags('registry')
@Controller('registry')
export class RegistryController {
  constructor(
    private readonly lookup: CompanyLookupService,
    private readonly redis: RedisService,
  ) {}

  /** Sign-up step for businesses: fills the company data from the state register. */
  @Get('company')
  @Public()
  @ApiOperation({ summary: 'Find a company or ИП by ИНН (Russia) / УНП (Belarus)' })
  @ApiResponse({ status: 200, description: '{ status: FOUND | NOT_FOUND | UNAVAILABLE, company? }' })
  @ApiResponse({ status: 400, description: 'Malformed tax number' })
  @ApiResponse({ status: 429, description: 'Too many lookups from this address' })
  async company(@Query() query: CompanyLookupQueryDto, @Req() req: Request): Promise<CompanyLookupResponse> {
    const limit = await this.redis.checkRateLimit(
      `rate:registry:${rateLimitClientKey(req.ip)}`,
      LOOKUP_RATE_LIMIT.maxAttempts,
      LOOKUP_RATE_LIMIT.windowSeconds,
    );
    if (!limit.allowed) {
      throw new HttpException(
        { statusCode: HttpStatus.TOO_MANY_REQUESTS, message: 'Too many lookups, try again later', retryAfter: limit.retryAfter },
        HttpStatus.TOO_MANY_REQUESTS,
      );
    }
    return this.lookup.lookup(query.country, query.taxId);
  }
}
