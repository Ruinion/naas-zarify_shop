import { NestFactory } from '@nestjs/core';
import { ValidationPipe } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import type { NestExpressApplication } from '@nestjs/platform-express';
import { DocumentBuilder, SwaggerModule } from '@nestjs/swagger';
import { Logger } from 'nestjs-pino';
import { AppModule } from './app.module';
import { allowedOrigins } from './config/cors';
import { CorsIoAdapter } from './common/cors-io.adapter';

async function bootstrap() {
  const app = await NestFactory.create<NestExpressApplication>(AppModule, { bufferLogs: true });
  const configService = app.get(ConfigService);
  const nodeEnv = configService.get<string>('NODE_ENV', 'development');

  // ─── Pino logger ───
  app.useLogger(app.get(Logger));

  // ─── Behind the reverse proxy (Caddy) ───
  // req.ip must be the client's address, not the proxy's: rate limits and the
  // payment webhook IP check depend on it.
  app.set('trust proxy', 1);

  // ─── Global validation pipe ───
  app.useGlobalPipes(
    new ValidationPipe({
      whitelist: true,
      forbidNonWhitelisted: true,
      transform: true,
      transformOptions: { enableImplicitConversion: true },
    }),
  );

  // ─── CORS (HTTP + chat socket) ───
  // CORS_ORIGINS in production (validated at boot); the local dev servers otherwise.
  const origins = allowedOrigins({ CORS_ORIGINS: configService.get<string>('CORS_ORIGINS'), NODE_ENV: nodeEnv });
  app.enableCors({ origin: origins, credentials: true });
  app.useWebSocketAdapter(new CorsIoAdapter(app, origins));

  // ─── Swagger (OpenAPI 3.1): development only unless SWAGGER_ENABLED=true ───
  const swaggerFlag = configService.get<string>('SWAGGER_ENABLED');
  if (swaggerFlag === 'true' || (swaggerFlag === undefined && nodeEnv === 'development')) {
    setupSwagger(app);
  }

  // Docker stops containers with SIGTERM: close connections and Prisma cleanly.
  app.enableShutdownHooks();

  // ─── Start ───
  const port = configService.get<number>('PORT', 3000);
  await app.listen(port);
}

function setupSwagger(app: NestExpressApplication) {
  const config = new DocumentBuilder()
    .setTitle('Zarify Shop API')
    .setDescription('Wholesale B2B Online Store — REST API')
    .setVersion('0.1.0')
    .addBearerAuth()
    .addTag('health', 'Health checks')
    .addTag('auth', 'Authentication & authorization')
    .addTag('profile', 'User profile management')
    .addTag('catalog', 'Categories & subcategories')
    .addTag('products', 'Product management')
    .addTag('cart', 'Shopping cart')
    .addTag('orders', 'Order management')
    .addTag('delivery', 'Delivery tariffs')
    .addTag('chat', 'Buyer-manager chat')
    .addTag('notifications', 'Push & in-app notifications')
    .addTag('dashboard', 'Owner analytics dashboard')
    .build();

  const document = SwaggerModule.createDocument(app, config);
  SwaggerModule.setup('docs', app, document);
}

bootstrap();
