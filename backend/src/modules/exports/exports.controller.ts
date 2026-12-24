import { Controller, Get, Query, Res, UseGuards } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import type { Response } from 'express';
import { CurrentUser } from '../../common/auth/current-user.decorator.js';
import { SupabaseAuthGuard } from '../../common/auth/supabase-auth.guard.js';
import type { AuthenticatedUser } from '../../common/auth/authenticated-user.js';
import { CsvQueryDto } from './dto/csv-query.dto.js';
import { ExportQueryDto } from './dto/export-query.dto.js';
import { ExportsService } from './exports.service.js';
@ApiTags('exports')
@ApiBearerAuth()
@UseGuards(SupabaseAuthGuard)
@Controller('exports')
export class ExportsController {
  constructor(private readonly service: ExportsService) {}
  @Get('transactions.csv')
  @ApiOperation({
    summary: 'CSV of the visible lines, optionally filtered by period and kind',
  })
  async csv(
    @CurrentUser() user: AuthenticatedUser,
    @Res() response: Response,
    @Query() query: CsvQueryDto = {},
  ) {
    const content = await this.service.csv(user.id, query);
    response.setHeader('Content-Type', 'text/csv; charset=utf-8');
    response.setHeader(
      'Content-Disposition',
      'attachment; filename="finora-transactions.csv"',
    );
    response.send(content);
  }
  @Get('report.pdf')
  @ApiOperation({
    summary:
      'PDF report of a period with charts: summary, cash flow, categories, payment methods and every line',
  })
  async report(
    @CurrentUser() user: AuthenticatedUser,
    @Res() response: Response,
    @Query() query: ExportQueryDto,
  ) {
    const content = await this.service.report(user.id, query);
    response.setHeader('Content-Type', 'application/pdf');
    response.setHeader(
      'Content-Disposition',
      'attachment; filename="finora-relatorio.pdf"',
    );
    response.send(content);
  }
  /** Kept for app versions released before report.pdf. */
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
