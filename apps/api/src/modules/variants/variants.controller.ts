import {
  Body, Controller, Delete, Get, Param, Patch, Post,
} from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { Role } from '@prisma/client';
import { VariantsService } from './variants.service';
import { GenerateVariantsDto, UpdateVariantDto } from './dto/variant.dto';
import { Roles } from '../auth/decorators/roles.decorator';
import { Public } from '../auth/decorators/public.decorator';

@ApiTags('variants')
@Controller('products/:productId/variants')
export class VariantsController {
  constructor(private readonly variants: VariantsService) {}

  @Get()
  @Public()
  @ApiOperation({ summary: 'List variants and axes for a product' })
  async list(@Param('productId') productId: string) {
    return this.variants.listForProduct(productId);
  }

  @Post('generate')
  @Roles(Role.MANAGER, Role.OWNER)
  @ApiBearerAuth()
  @ApiOperation({
    summary: 'Set variant axes and auto-generate variants (cartesian product of axis values)',
  })
  async generate(
    @Param('productId') productId: string,
    @Body() dto: GenerateVariantsDto,
  ) {
    return this.variants.generate(productId, dto);
  }

  @Patch(':variantId')
  @Roles(Role.MANAGER, Role.OWNER)
  @ApiBearerAuth()
  @ApiOperation({ summary: 'Update a single variant (sku, price override, status, sort)' })
  async update(
    @Param('productId') productId: string,
    @Param('variantId') variantId: string,
    @Body() dto: UpdateVariantDto,
  ) {
    return this.variants.update(productId, variantId, dto);
  }

  @Delete(':variantId')
  @Roles(Role.MANAGER, Role.OWNER)
  @ApiBearerAuth()
  @ApiOperation({ summary: 'Delete a single variant' })
  async remove(
    @Param('productId') productId: string,
    @Param('variantId') variantId: string,
  ) {
    return this.variants.remove(productId, variantId);
  }
}
