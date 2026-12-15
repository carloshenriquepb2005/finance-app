import { Controller, Get, Query, Res, UseGuards } from '@nestjs/common';
import { ScopeQueryDto } from '../../common/access/scope-query.dto.js';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import type { Response } from 'express';
import { CurrentUser } from '../../common/auth/current-user.decorator.js';
import { SupabaseAuthGuard } from '../../common/auth/supabase-auth.guard.js';
import type { AuthenticatedUser } from '../../common/auth/authenticated-user.js';
import { ExportsService } from './exports.service.js';
@ApiTags('exports')
@ApiBearerAuth()
@UseGuards(SupabaseAuthGuard)
@Controller('exports')
export class ExportsController {
  constructor(private readonly service: ExportsService) {}
  @Get('transactions.csv') async csv(
    @CurrentUser() user: AuthenticatedUser,
    @Res() response: Response,
    @Query() query: ScopeQueryDto = {},
  ) {
    const content = await this.service.csv(user.id, query.scope ?? 'mine');
    response.setHeader('Content-Type', 'text/csv; charset=utf-8');
    response.setHeader(
      'Content-Disposition',
      'attachment; filename="finora-transactions.csv"',
    );
    response.send(content);
  }
  @Get('monthly-report.pdf') async pdf(
    @CurrentUser() user: AuthenticatedUser,
    @Res() response: Response,
  ) {
    const content = await this.service.pdf(user.id);
    response.setHeader('Content-Type', 'application/pdf');
    response.setHeader(
      'Content-Disposition',
      'attachment; filename="finora-report.pdf"',
    );
    response.send(content);
  }
}
