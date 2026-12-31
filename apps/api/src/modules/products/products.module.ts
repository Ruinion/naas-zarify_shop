import { Module } from '@nestjs/common';
import { MulterModule } from '@nestjs/platform-express';
import { ProductsController } from './products.controller';
import { ProductsService } from './products.service';
import { DeliveryModule } from '../delivery/delivery.module';

@Module({
  imports: [
    DeliveryModule,
    MulterModule.register({
      limits: { fileSize: 100 * 1024 * 1024 }, // 100 MB max
    }),
  ],
  controllers: [ProductsController],
  providers: [ProductsService],
  exports: [ProductsService],
})
export class ProductsModule {}
