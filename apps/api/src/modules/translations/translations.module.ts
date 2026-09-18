import { Module } from '@nestjs/common';
import { TranslationsController } from './translations.controller';
import { TranslationsService } from './translations.service';
import { TranslationProvider } from './providers/translation.provider';

@Module({
  controllers: [TranslationsController],
  providers: [TranslationsService, TranslationProvider],
  // Exported so the catalog modules can clear an entity's audit rows on delete
  // — the sidecar is polymorphic and has no FK to cascade from.
  exports: [TranslationsService],
})
export class TranslationsModule {}
