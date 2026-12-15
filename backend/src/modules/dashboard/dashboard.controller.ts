import { Controller, Get, Query, UseGuards } from '@nestjs/common';
import { ScopeQueryDto } from '../../common/access/scope-query.dto.js';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { CurrentUser } from '../../common/auth/current-user.decorator.js';
import { SupabaseAuthGuard } from '../../common/auth/supabase-auth.guard.js';
import type { AuthenticatedUser } from '../../common/auth/authenticated-user.js';
import { DashboardService } from './dashboard.service.js';

@ApiTags('dashboard')
@ApiBearerAuth()
@UseGuards(SupabaseAuthGuard)
@Controller('dashboard')
export class DashboardController {
  constructor(private readonly service: DashboardService) {}
  @Get('summary')
  @ApiOperation({ summary: 'Load the complete home summary in one request' })
  summary(
    @CurrentUser() user: AuthenticatedUser,
    @Query() query: ScopeQueryDto = {},
  ) {
    return this.service.summary(user.id, query.scope ?? 'mine');
  }
}
