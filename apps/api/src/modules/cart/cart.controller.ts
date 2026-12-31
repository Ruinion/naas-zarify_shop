import { Body, Controller, Delete, Get, Param, Patch, Post, UseInterceptors } from '@nestjs/common';
import { ApiBearerAuth, ApiHeader, ApiOperation, ApiTags } from '@nestjs/swagger';
import type { ContentLang } from '@zarify/shared-types';
import { CartService } from './cart.service';
import { AddToCartDto, UpdateCartItemDto } from './dto/cart.dto';
import { ACCEPT_LANGUAGE, Lang, VaryLanguageInterceptor } from '../../common/i18n/lang.decorator';
import { CurrentUser, JwtUser } from '../auth/decorators/current-user.decorator';

@ApiTags('cart')
@ApiBearerAuth()
@ApiHeader(ACCEPT_LANGUAGE)
@Controller('cart')
@UseInterceptors(VaryLanguageInterceptor)
export class CartController {
  constructor(private readonly cartService: CartService) {}

  // Every response embeds the product card, so the cart is language-dependent
  // even though it is authenticated. It reads the request, not User.language:
  // the shopper's app is the only thing that knows which language is on screen.

  @Get()
  @ApiOperation({ summary: 'Get current cart with calculated prices' })
  async getCart(@CurrentUser() user: JwtUser, @Lang() lang: ContentLang) {
    return this.cartService.getCart(user.sub, lang);
  }

  @Post()
  @ApiOperation({ summary: 'Add item to cart (sums if already exists)' })
  async addItem(
    @CurrentUser() user: JwtUser,
    @Body() dto: AddToCartDto,
    @Lang() lang: ContentLang,
  ) {
    return this.cartService.addItem(user.sub, dto, lang);
  }

  @Patch(':itemId')
  @ApiOperation({ summary: 'Update cart item quantity' })
  async updateItem(
    @CurrentUser() user: JwtUser,
    @Param('itemId') itemId: string,
    @Body() dto: UpdateCartItemDto,
    @Lang() lang: ContentLang,
  ) {
    return this.cartService.updateItem(user.sub, itemId, dto, lang);
  }

  @Delete(':itemId')
  @ApiOperation({ summary: 'Remove item from cart' })
  async removeItem(
    @CurrentUser() user: JwtUser,
    @Param('itemId') itemId: string,
    @Lang() lang: ContentLang,
  ) {
    return this.cartService.removeItem(user.sub, itemId, lang);
  }

  @Delete()
  @ApiOperation({ summary: 'Clear entire cart' })
  async clearCart(@CurrentUser() user: JwtUser) {
    return this.cartService.clearCart(user.sub);
  }
}
