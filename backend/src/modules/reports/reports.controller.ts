import { Controller, Get, Query, UseGuards } from '@nestjs/common';
import { Type } from 'class-transformer';
import { IsDate } from 'class-validator';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { CurrentUser } from '../../common/auth/current-user.decorator.js';
import { SupabaseAuthGuard } from '../../common/auth/supabase-auth.guard.js';
import type { AuthenticatedUser } from '../../common/auth/authenticated-user.js';
import { ScopeQueryDto } from '../../common/access/scope-query.dto.js';
import { ReportsService } from './reports.service.js';
class MonthQuery extends ScopeQueryDto {
  @Type(() => Date) @IsDate() month!: Date;
}
@ApiTags('reports')
@ApiBearerAuth()
@UseGuards(SupabaseAuthGuard)
@Controller('reports')
export class ReportsController {
  constructor(private readonly service: ReportsService) {}
  @Get('monthly') monthly(
    @CurrentUser() user: AuthenticatedUser,
    @Query() query: MonthQuery,
  ) {
    return this.service.monthly(user.id, query.month, query.scope ?? 'mine');
  }
}
