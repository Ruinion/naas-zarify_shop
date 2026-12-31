import { Body, Controller, Get, Header, Param, Post, Query, Res } from '@nestjs/common';
import { ApiExcludeController } from '@nestjs/swagger';
import type { Response } from 'express';
import { Public } from '../../auth/decorators/public.decorator';
import { TestCheckoutService } from '../providers/test/test-checkout.service';
import { renderTestCheckoutPage } from '../providers/test/test-checkout.page';
import { CompleteTestCheckoutDto } from '../dto/payments.dto';

const PAGE_CSP =
  "default-src 'none'; style-src 'unsafe-inline'; base-uri 'none'; frame-ancestors 'none'";

/**
 * The TEST provider's hosted page. Public because the buyer's browser opens it
 * without our bearer token; every request is authorised by the HMAC in `sig`,
 * and the routes 404 wherever the test provider is switched off.
 */
@Public()
@ApiExcludeController()
@Controller('payments/test-checkout')
export class TestCheckoutController {
  constructor(private readonly checkout: TestCheckoutService) {}

  @Get(':paymentId')
  @Header('Content-Type', 'text/html; charset=utf-8')
  @Header('Cache-Control', 'no-store')
  @Header('Content-Security-Policy', PAGE_CSP)
  // The signed link must not leak to other sites through the Referer header.
  @Header('Referrer-Policy', 'no-referrer')
  @Header('X-Content-Type-Options', 'nosniff')
  async page(@Param('paymentId') paymentId: string, @Query('sig') sig?: string): Promise<string> {
    const view = await this.checkout.view(paymentId, sig);
    return renderTestCheckoutPage(view, paymentId, sig as string);
  }

  @Post(':paymentId/complete')
  async complete(
    @Param('paymentId') paymentId: string,
    @Body() dto: CompleteTestCheckoutDto,
    @Res() res: Response,
  ): Promise<void> {
    const back = await this.checkout.complete(paymentId, dto.sig, dto.outcome);
    if (back) {
      res.redirect(303, back);
      return;
    }
    res
      .status(200)
      .type('html')
      .set('Content-Security-Policy', PAGE_CSP)
      .send('<!doctype html><meta charset="utf-8"><p>Готово / Done. Вернитесь в приложение.</p>');
  }
}
