import { Module } from '@nestjs/common';
import { SubSubcategoriesController } from './sub-subcategories.controller';
import { SubSubcategoriesService } from './sub-subcategories.service';

@Module({
  controllers: [SubSubcategoriesController],
  providers: [SubSubcategoriesService],
  exports: [SubSubcategoriesService],
})
export class SubSubcategoriesModule {}
