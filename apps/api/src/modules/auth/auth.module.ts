import { Module } from '@nestjs/common';
import { APP_GUARD } from '@nestjs/core';
import { AuthController } from './auth.controller';
import { AuthService } from './auth.service';
import { ShopPhotosOrphanCleanupService } from './shop-photos-orphan-cleanup.service';
import { JwtAuthGuard } from './guards/jwt-auth.guard';
import { RolesGuard } from './guards/roles.guard';
import { RegistryModule } from '../registry/registry.module';
import { ProfileModule } from '../profile/profile.module';

@Module({
  // Business sign-up re-checks the tax number in the state register.
  // ProfileModule: cancelling a registration erases the account.
  imports: [RegistryModule, ProfileModule],
  controllers: [AuthController],
  providers: [
    AuthService,
    ShopPhotosOrphanCleanupService,
    // Apply JWT guard globally — use @Public() to opt out
    { provide: APP_GUARD, useClass: JwtAuthGuard },
    // Apply Roles guard globally — use @Roles() to restrict
    { provide: APP_GUARD, useClass: RolesGuard },
  ],
  exports: [AuthService],
})
export class AuthModule {}
