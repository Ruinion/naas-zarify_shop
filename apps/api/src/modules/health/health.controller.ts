import { Controller, Get } from '@nestjs/common';
import { ApiOperation, ApiResponse, ApiTags } from '@nestjs/swagger';
import { Public } from '../auth/decorators/public.decorator';

@ApiTags('health')
@Controller('health')
export class HealthController {
  @Get()
  @Public()
  @ApiOperation({ summary: 'Health check' })
  @ApiResponse({ status: 200, description: 'Service is healthy' })
  check() {
    return {
      status: 'ok',
      service: 'zarify-api',
      version: '0.1.0',
      // The commit that is running (deploy/prod/compose.yml); null outside production.
      release: process.env.RELEASE || null,
      timestamp: new Date().toISOString(),
    };
  }
}
