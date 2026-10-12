import { Module } from '@nestjs/common';
import { DeliveryController, WarehousesController } from './delivery.controller';
import { DeliveryService } from './delivery.service';
import { WarehousesService } from './warehouses.service';

@Module({
  controllers: [DeliveryController, WarehousesController],
  providers: [DeliveryService, WarehousesService],
  exports: [DeliveryService, WarehousesService],
})
export class DeliveryModule {}
