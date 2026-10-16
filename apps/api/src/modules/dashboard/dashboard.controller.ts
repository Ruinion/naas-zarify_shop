import { Controller, Get, Query } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiQuery, ApiTags } from '@nestjs/swagger';
import { Role } from '@prisma/client';
import { DashboardService } from './dashboard.service';
import { Roles } from '../auth/decorators/roles.decorator';

/**
 * Business-wide metrics across every country: the owner's view only, since
 * managers work with their own countries (the admin panel hid it from them already).
 */
@ApiTags('dashboard')
@ApiBearerAuth()
@Roles(Role.OWNER)
@Controller('dashboard')
export class DashboardController {
  constructor(private readonly dashboardService: DashboardService) {}

  @Get()
  @ApiOperation({ summary: 'Get business metrics for period (owner)' })
  @ApiQuery({ name: 'period', enum: ['day', 'week', 'month'], required: false })
  async getMetrics(@Query('period') period?: 'day' | 'week' | 'month') {
    return this.dashboardService.getMetrics(period ?? 'week');
  }
}
