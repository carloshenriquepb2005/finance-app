import { Controller, Get, Query, UseGuards } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { CurrentUser } from '../../common/auth/current-user.decorator.js';
import { SupabaseAuthGuard } from '../../common/auth/supabase-auth.guard.js';
import type { AuthenticatedUser } from '../../common/auth/authenticated-user.js';
import { MonthlySheetQueryDto } from './monthly-sheet.dto.js';
import { MonthlySheetService } from './monthly-sheet.service.js';

@ApiTags('monthly-sheet')
@ApiBearerAuth()
@UseGuards(SupabaseAuthGuard)
@Controller('monthly-sheet')
export class MonthlySheetController {
  constructor(private readonly service: MonthlySheetService) {}
  @Get()
  @ApiOperation({
    summary:
      'Everything of one month grouped for the spreadsheet view, with totals',
  })
  get(
    @CurrentUser() user: AuthenticatedUser,
    @Query() query: MonthlySheetQueryDto,
  ) {
    return this.service.get(user.id, query.month, query.scope ?? 'mine');
  }
}
