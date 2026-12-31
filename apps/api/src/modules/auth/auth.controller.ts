import {
  Body,
  Controller,
  Get,
  HttpCode,
  HttpStatus,
  Post,
  Query,
  Req,
  UploadedFiles,
  UseInterceptors,
} from '@nestjs/common';
import { FilesInterceptor } from '@nestjs/platform-express';
import { ApiBearerAuth, ApiConsumes, ApiOperation, ApiResponse, ApiTags } from '@nestjs/swagger';
import type { Request } from 'express';
import { SHOP_PHOTOS_MAX } from '@zarify/shared-types';
import { AccountDeletionService } from '../profile/account-deletion.service';
import { AuthService } from './auth.service';
import {
  RegisterDto,
  ResubmitRegistrationDto,
  CancelRegistrationDto,
  LoginDto,
  RefreshTokenDto,
  ChangePasswordDto,
  EmailOnlyDto,
  TokenDto,
  ResetPasswordDto,
} from './dto';
import { Public } from './decorators/public.decorator';
import { CurrentUser, JwtUser } from './decorators/current-user.decorator';

@ApiTags('auth')
@Controller('auth')
export class AuthController {
  constructor(
    private readonly authService: AuthService,
    private readonly accountDeletion: AccountDeletionService,
  ) {}

  @Post('register')
  @Public()
  @HttpCode(HttpStatus.CREATED)
  @ApiOperation({ summary: 'Register a personal or company buyer (PENDING approval; no tokens)' })
  @ApiResponse({ status: 201, description: 'Account created, awaiting approval' })
  @ApiResponse({ status: 409, description: 'Email or phone already registered' })
  @ApiResponse({ status: 429, description: 'Too many sign-up attempts from this address' })
  async register(@Body() dto: RegisterDto, @Req() req: Request) {
    return this.authService.register(dto, req.ip);
  }

  @Post('register/photos')
  @Public()
  @ApiConsumes('multipart/form-data')
  @ApiOperation({ summary: 'Upload shop photos before register (mobile camera; 1–5 images)' })
  @UseInterceptors(
    FilesInterceptor('files', SHOP_PHOTOS_MAX, { limits: { fileSize: 8 * 1024 * 1024 } }),
  )
  async uploadRegisterPhotos(@UploadedFiles() files: Express.Multer.File[]) {
    return this.authService.uploadRegisterPhotos(files ?? []);
  }

  @Get('registration-meta')
  @Public()
  @ApiOperation({ summary: 'Whether the country has a local manager (for “no local office” copy)' })
  registrationMeta(@Query('country') country: string) {
    return this.authService.registrationMeta(country);
  }

  @Post('resubmit')
  @Public()
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Resubmit shop photos after REQUEST_RESUBMIT (email + password; no tokens)' })
  async resubmit(@Body() dto: ResubmitRegistrationDto) {
    return this.authService.resubmit(dto);
  }

  @Post('cancel-registration')
  @Public()
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Cancel my registration before it is approved (email + password); erases the account' })
  @ApiResponse({ status: 200, description: 'Registration cancelled, the account and its photos deleted' })
  @ApiResponse({ status: 400, description: 'CANCEL_NOT_ALLOWED: already approved' })
  @ApiResponse({ status: 401, description: 'Invalid credentials' })
  @ApiResponse({ status: 409, description: 'ACTIVE_ORDERS (body.orders lists them)' })
  @ApiResponse({ status: 429, description: 'Too many attempts (shared with login)' })
  async cancelRegistration(@Body() dto: CancelRegistrationDto) {
    return this.accountDeletion.cancelRegistration(dto.email, dto.password);
  }

  @Post('login')
  @Public()
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Login with email and password (buyers must be APPROVED)' })
  @ApiResponse({ status: 200, description: 'Tokens returned' })
  @ApiResponse({ status: 401, description: 'Invalid credentials' })
  @ApiResponse({ status: 403, description: 'Blocked or registration not approved' })
  @ApiResponse({ status: 429, description: 'Too many login attempts' })
  async login(@Body() dto: LoginDto) {
    return this.authService.login(dto);
  }

  @Post('refresh')
  @Public()
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Refresh access token using refresh token' })
  @ApiResponse({ status: 401, description: 'Invalid or expired refresh token' })
  async refresh(@Body() dto: RefreshTokenDto) {
    return this.authService.refreshTokens(dto.refreshToken);
  }

  @Post('logout')
  @HttpCode(HttpStatus.OK)
  @ApiBearerAuth()
  @ApiOperation({ summary: 'Logout (revoke refresh tokens)' })
  @ApiResponse({ status: 200, description: 'Logged out successfully' })
  async logout(
    @CurrentUser() user: JwtUser,
    @Body() dto: RefreshTokenDto,
  ) {
    await this.authService.logout(user.sub, dto.refreshToken);
    return { message: 'Logged out successfully' };
  }

  @Post('change-password')
  @HttpCode(HttpStatus.OK)
  @ApiBearerAuth()
  @ApiOperation({ summary: 'Change password (requires current password)' })
  @ApiResponse({ status: 200, description: 'Password changed, all sessions revoked' })
  @ApiResponse({ status: 400, description: 'Validation error or incorrect current password' })
  async changePassword(
    @CurrentUser() user: JwtUser,
    @Body() dto: ChangePasswordDto,
  ) {
    await this.authService.changePassword(user.sub, dto);
    return { message: 'Password changed successfully. Please login again.' };
  }

  @Post('forgot-password')
  @Public()
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Request a password-reset email (always ok; mail may be stubbed)' })
  async forgotPassword(@Body() dto: EmailOnlyDto) {
    return this.authService.requestPasswordReset(dto.email);
  }

  @Post('reset-password')
  @Public()
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Set a new password with the token from the reset email' })
  async resetPassword(@Body() dto: ResetPasswordDto) {
    return this.authService.resetPassword(dto);
  }

  @Post('request-email-verification')
  @HttpCode(HttpStatus.OK)
  @ApiBearerAuth()
  @ApiOperation({ summary: 'Resend soft email-verification link (login is never blocked)' })
  async requestEmailVerification(@CurrentUser() user: JwtUser) {
    return this.authService.requestEmailVerification(user.sub);
  }

  @Post('verify-email')
  @Public()
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Confirm email with the token from the verification link' })
  async verifyEmail(@Body() dto: TokenDto) {
    return this.authService.confirmEmailVerification(dto.token);
  }
}
