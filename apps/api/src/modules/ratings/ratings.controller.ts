import { Body, Controller, Param, ParseUUIDPipe, Put } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiResponse, ApiTags } from '@nestjs/swagger';
import type { ProductRatingResult } from '@zarify/shared-types';
import { CurrentUser, JwtUser } from '../auth/decorators/current-user.decorator';
import { RateProductDto } from './dto/rate-product.dto';
import { RatingsService } from './ratings.service';

@ApiTags('products')
@ApiBearerAuth()
@Controller('products')
export class RatingsController {
  constructor(private readonly ratings: RatingsService) {}

  @Put(':id/rating')
  @ApiOperation({ summary: "Rate a product 1–5 (buyer, after an order with it was delivered); repeat to change it" })
  @ApiResponse({ status: 200, description: "The product's new score, buyer-rating count and the caller's rating" })
  @ApiResponse({ status: 403, description: 'No delivered order of the caller contains the product (code RATING_NOT_ALLOWED)' })
  @ApiResponse({ status: 404, description: 'Product not found' })
  async rate(
    @CurrentUser() user: JwtUser,
    @Param('id', new ParseUUIDPipe()) productId: string,
    @Body() dto: RateProductDto,
  ): Promise<ProductRatingResult> {
    return this.ratings.rate(user.sub, productId, dto.value);
  }
}
