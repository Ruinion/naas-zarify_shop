import {
  Body, Controller, Delete, Get, HttpCode, HttpStatus, Patch, Post, UploadedFile, UseInterceptors,
} from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import { ApiBearerAuth, ApiConsumes, ApiOperation, ApiResponse, ApiTags } from '@nestjs/swagger';
import { BANNER_IMAGE_MAX_BYTES } from '@zarify/shared-types';
import { ProfileService } from './profile.service';
import { AccountDeletionService } from './account-deletion.service';
import { UpdateProfileDto } from './dto/update-profile.dto';
import { UpdateSettingsDto } from './dto/update-settings.dto';
import { DeleteAccountDto } from './dto/delete-account.dto';
import { CurrentUser, JwtUser } from '../auth/decorators/current-user.decorator';

@ApiTags('profile')
@ApiBearerAuth()
@Controller('profile')
export class ProfileController {
  constructor(
    private readonly profileService: ProfileService,
    private readonly accountDeletion: AccountDeletionService,
  ) {}

  @Post('delete-account')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Delete my account (buyer); the current password confirms it' })
  @ApiResponse({ status: 200, description: 'Account deleted; every session ended' })
  @ApiResponse({ status: 400, description: 'WRONG_PASSWORD' })
  @ApiResponse({ status: 403, description: 'STAFF_ACCOUNT' })
  @ApiResponse({ status: 409, description: 'ACTIVE_ORDERS (body.orders lists them)' })
  @ApiResponse({ status: 429, description: 'Too many attempts' })
  async deleteAccount(@CurrentUser() user: JwtUser, @Body() dto: DeleteAccountDto) {
    return this.accountDeletion.deleteOwnAccount(user.sub, dto.password);
  }

  @Get()
  @ApiOperation({ summary: 'Get current user profile' })
  @ApiResponse({ status: 200, description: 'Profile data returned' })
  async getProfile(@CurrentUser() user: JwtUser) {
    return this.profileService.getProfile(user.sub);
  }

  @Patch()
  @ApiOperation({ summary: 'Update profile (name, phone, email, legal data)' })
  @ApiResponse({ status: 200, description: 'Profile updated' })
  async updateProfile(
    @CurrentUser() user: JwtUser,
    @Body() dto: UpdateProfileDto,
  ) {
    return this.profileService.updateProfile(user.sub, dto);
  }

  @Patch('settings')
  @ApiOperation({ summary: 'Update settings (language, currency)' })
  @ApiResponse({ status: 200, description: 'Settings updated' })
  async updateSettings(
    @CurrentUser() user: JwtUser,
    @Body() dto: UpdateSettingsDto,
  ) {
    return this.profileService.updateSettings(user.sub, dto);
  }

  @Post('avatar')
  @ApiConsumes('multipart/form-data')
  @UseInterceptors(FileInterceptor('image', { limits: { fileSize: BANNER_IMAGE_MAX_BYTES } }))
  @ApiOperation({ summary: 'Upload or replace my profile picture (any role)' })
  @ApiResponse({ status: 200, description: 'Avatar updated' })
  async setAvatar(
    @CurrentUser() user: JwtUser,
    @UploadedFile() image?: Express.Multer.File,
  ) {
    return this.profileService.setAvatar(user.sub, image);
  }

  @Delete('avatar')
  @ApiOperation({ summary: 'Remove my profile picture (any role)' })
  @ApiResponse({ status: 200, description: 'Avatar removed' })
  async removeAvatar(@CurrentUser() user: JwtUser) {
    return this.profileService.removeAvatar(user.sub);
  }
}
