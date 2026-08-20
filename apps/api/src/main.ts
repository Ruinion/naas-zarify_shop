import { NestFactory } from '@nestjs/core';
import { ValidationPipe } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { DocumentBuilder, SwaggerModule } from '@nestjs/swagger';
import { Logger } from 'nestjs-pino';
import { AppModule } from './app.module';

async function bootstrap() {
  const app = await NestFactory.create(AppModule, { bufferLogs: true });

  // ─── Pino logger ───
  app.useLogger(app.get(Logger));

  // ─── Global validation pipe ───
  app.useGlobalPipes(
    new ValidationPipe({
      whitelist: true,
      forbidNonWhitelisted: true,
      transform: true,
      transformOptions: { enableImplicitConversion: true },
    }),
  );

  // ─── CORS ───
  app.enableCors({
    origin: [
      'http://localhost:3001', // Admin panel (Next.js)
      'http://127.0.0.1:3001', // Admin panel (Next.js, IPv4 host)
      'http://localhost:3002', // Web buyer storefront (Next.js)
      'http://127.0.0.1:3002', // Web buyer storefront (Next.js, IPv4 host)
      'http://localhost:19006', // Expo web (legacy port)
      'http://localhost:8081', // Expo web (Metro default)
      'http://localhost:8082', // Expo web (fallback)
      'http://localhost:19000', // Expo dev tools
    ],
    credentials: true,
  });

  // ─── Swagger (OpenAPI 3.1) ───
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

  // ─── Start ───
  const configService = app.get(ConfigService);
  const port = configService.get<number>('PORT', 3000);
  await app.listen(port);
}

bootstrap();
