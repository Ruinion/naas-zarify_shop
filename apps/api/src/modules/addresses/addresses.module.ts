import { Module } from '@nestjs/common';
import { AddressesController } from './addresses.controller';
import { AddressesService } from './addresses.service';
import { AddressSuggestService } from './address-suggest.service';
import { RegistryModule } from '../registry/registry.module';

@Module({
  // RegistryModule owns the DaData client (company lookup + address suggestions).
  imports: [RegistryModule],
  controllers: [AddressesController],
  providers: [AddressesService, AddressSuggestService],
})
export class AddressesModule {}
