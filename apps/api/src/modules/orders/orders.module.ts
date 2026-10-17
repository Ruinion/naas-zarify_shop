import { Module } from '@nestjs/common';
import { OrdersController } from './orders.controller';
import { OrdersService } from './orders.service';
import { CartModule } from '../cart/cart.module';
import { DeliveryModule } from '../delivery/delivery.module';
import { NotificationsModule } from '../notifications/notifications.module';
import { PaymentsModule } from '../payments/payments.module';
import { RatingsModule } from '../ratings/ratings.module';
import { AccessModule } from '../access/access.module';
import { CurrencyModule } from '../currency/currency.module';

@Module({
  imports: [
    CartModule,
    DeliveryModule,
    NotificationsModule,
    PaymentsModule,
    RatingsModule,
    AccessModule,
    CurrencyModule,
  ],
  controllers: [OrdersController],
  providers: [OrdersService],
})
export class OrdersModule {}
