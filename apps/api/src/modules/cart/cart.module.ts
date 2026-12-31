import { Module } from '@nestjs/common';
import { CurrencyModule } from '../currency/currency.module';
import { CartController } from './cart.controller';
import { CartService } from './cart.service';

@Module({
  imports: [CurrencyModule],
  controllers: [CartController],
  providers: [CartService],
  exports: [CartService],
})
export class CartModule {}
