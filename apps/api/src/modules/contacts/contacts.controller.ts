import {
  Body, Controller, Delete, Get, Post, Put, UploadedFile, UseInterceptors,
} from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import { ApiBearerAuth, ApiConsumes, ApiOperation, ApiTags } from '@nestjs/swagger';
import { Role } from '@prisma/client';
import { BANNER_IMAGE_MAX_BYTES } from '@zarify/shared-types';
import { ContactsService } from './contacts.service';
import { UpdateContactsDto } from './dto/contacts.dto';
import { Roles } from '../auth/decorators/roles.decorator';
import { Public } from '../auth/decorators/public.decorator';

@ApiTags('contacts')
@Controller('contacts')
export class ContactsController {
  constructor(private readonly contactsService: ContactsService) {}

  @Get()
  @Public()
  @ApiOperation({ summary: 'The messengers behind the «Написать» button (empty ones are null)' })
  async get() {
    return this.contactsService.get();
  }

  @Put()
  @Roles(Role.OWNER)
  @ApiBearerAuth()
  @ApiOperation({ summary: 'Set Telegram / WhatsApp / WeChat ID; null or "" switches one off (owner only)' })
  async update(@Body() dto: UpdateContactsDto) {
    return this.contactsService.update(dto);
  }

  @Post('wechat-qr')
  @Roles(Role.OWNER)
  @ApiBearerAuth()
  @ApiConsumes('multipart/form-data')
  // Multer buffers uploads in memory, so the size limit is enforced while reading.
  @UseInterceptors(FileInterceptor('image', { limits: { fileSize: BANNER_IMAGE_MAX_BYTES } }))
  @ApiOperation({ summary: 'Upload the WeChat QR picture, replacing the old one (owner only)' })
  async setWechatQr(@UploadedFile() image?: Express.Multer.File) {
    return this.contactsService.setWechatQr(image);
  }

  @Delete('wechat-qr')
  @Roles(Role.OWNER)
  @ApiBearerAuth()
  @ApiOperation({ summary: 'Remove the WeChat QR picture (owner only)' })
  async removeWechatQr() {
    return this.contactsService.removeWechatQr();
  }
}
