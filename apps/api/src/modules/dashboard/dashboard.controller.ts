import { Controller, Get, Query } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiQuery, ApiTags } from '@nestjs/swagger';
import { Role } from '@prisma/client';
import { DashboardService } from './dashboard.service';
import { Roles } from '../auth/decorators/roles.decorator';

@ApiTags('dashboard')
@ApiBearerAuth()
@Roles(Role.OWNER, Role.MANAGER)
@Controller('dashboard')
export class DashboardController {
  constructor(private readonly dashboardService: DashboardService) {}

  @Get()
  @ApiOperation({ summary: 'Get business metrics for period (owner/manager)' })
  @ApiQuery({ name: 'period', enum: ['day', 'week', 'month'], required: false })
  async getMetrics(@Query('period') period?: 'day' | 'week' | 'month') {
    return this.dashboardService.getMetrics(period ?? 'week');
  }
}
