import { Module } from '@nestjs/common';
import { RegistryController } from './registry.controller';
import { CompanyLookupService } from './company-lookup.service';
import { DadataClient } from './providers/dadata.client';
import { ByMnsClient } from './providers/by-mns.client';

/** State company registers (Russia, Belarus) for business sign-up. */
@Module({
  controllers: [RegistryController],
  providers: [CompanyLookupService, DadataClient, ByMnsClient],
  // Auth re-checks the tax number itself when a business account is created;
  // the addresses module reuses the DaData client for address suggestions.
  exports: [CompanyLookupService, DadataClient],
})
export class RegistryModule {}
