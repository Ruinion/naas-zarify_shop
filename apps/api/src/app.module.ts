import { Module } from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';
import { ScheduleModule } from '@nestjs/schedule';
import { LoggerModule } from 'nestjs-pino';
import { validate } from './config/env.validation';
import { CommonModule } from './common/common.module';
import { HealthModule } from './modules/health/health.module';
import { PrismaModule } from './modules/prisma/prisma.module';
import { RedisModule } from './modules/redis/redis.module';
import { StorageModule } from './modules/storage/storage.module';
import { MailModule } from './modules/mail/mail.module';
import { AuthModule } from './modules/auth/auth.module';
import { ProfileModule } from './modules/profile/profile.module';
import { AddressesModule } from './modules/addresses/addresses.module';
import { CategoriesModule } from './modules/categories/categories.module';
import { SubcategoriesModule } from './modules/subcategories/subcategories.module';
import { SubSubcategoriesModule } from './modules/sub-subcategories/sub-subcategories.module';
import { ProductsModule } from './modules/products/products.module';
import { CharacteristicsModule } from './modules/characteristics/characteristics.module';
import { TranslationsModule } from './modules/translations/translations.module';
import { VariantsModule } from './modules/variants/variants.module';
import { BannersModule } from './modules/banners/banners.module';
import { CartModule } from './modules/cart/cart.module';
import { DeliveryModule } from './modules/delivery/delivery.module';
import { OrdersModule } from './modules/orders/orders.module';
import { PaymentsModule } from './modules/payments/payments.module';
import { ChatModule } from './modules/chat/chat.module';
import { ContactsModule } from './modules/contacts/contacts.module';
import { NotificationsModule } from './modules/notifications/notifications.module';
import { CurrencyModule } from './modules/currency/currency.module';
import { DashboardModule } from './modules/dashboard/dashboard.module';
import { UsersModule } from './modules/users/users.module';
import { RegistryModule } from './modules/registry/registry.module';
import { RatingsModule } from './modules/ratings/ratings.module';

@Module({
  imports: [
    // ─── Configuration (.env) ───
    ConfigModule.forRoot({
      isGlobal: true,
      envFilePath: ['.env'],
      validate,
    }),

    // ─── Pino structured logging ───
    LoggerModule.forRoot({
      pinoHttp: {
        transport:
          process.env.NODE_ENV !== 'production'
            ? { target: 'pino-pretty', options: { colorize: true, singleLine: true } }
            : undefined,
        level: process.env.NODE_ENV !== 'production' ? 'debug' : 'info',
        // Bearer tokens and cookies never reach the logs.
        redact: [
          'req.headers.authorization',
          'req.headers.cookie',
          'req.query.sig',
          'res.headers["set-cookie"]',
        ],
        serializers: {
          // Test-checkout links carry an HMAC in `?sig=`: keep the path, drop the secret.
          req: (req: { url?: string }) => ({
            ...req,
            url: req.url?.replace(/([?&]sig=)[^&]*/g, '$1[redacted]'),
          }),
        },
      },
    }),

    // ─── Scheduling (cron jobs) ───
    ScheduleModule.forRoot(),

    // ─── Infrastructure (global) ───
    PrismaModule,
    RedisModule,
    StorageModule,
    MailModule,
    CommonModule,

    // ─── Feature modules ───
    HealthModule,

    // Sprint 2: Auth & Profile
    AuthModule,
    ProfileModule,
    AddressesModule,

    // Sprint 3: Catalog & Products
    CategoriesModule,
    SubcategoriesModule,
    SubSubcategoriesModule,
    ProductsModule,
    CharacteristicsModule,
    VariantsModule,
    BannersModule,
    TranslationsModule,

    // Sprint 4: Commerce & Communication
    CartModule,
    DeliveryModule,
    NotificationsModule,
    OrdersModule,
    PaymentsModule,
    ChatModule,
    ContactsModule,
    CurrencyModule,
    DashboardModule,
    UsersModule,
    RegistryModule,
    RatingsModule,
  ],
})
export class AppModule {}
