import { Global, Module } from '@nestjs/common';
import { ProductCascadeService } from './cascade/product-cascade.service';

/**
 * Global module for cross-cutting, infrastructure-adjacent providers that are
 * shared by multiple feature modules. PrismaModule is already @Global, so
 * ProductCascadeService can inject PrismaService here without extra imports.
 */
@Global()
@Module({
  providers: [ProductCascadeService],
  exports: [ProductCascadeService],
})
export class CommonModule {}
