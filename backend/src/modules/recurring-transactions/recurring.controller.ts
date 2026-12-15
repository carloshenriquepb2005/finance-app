import { Body, Controller, Get, Post, UseGuards } from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { CurrentUser } from '../../common/auth/current-user.decorator.js';
import { SupabaseAuthGuard } from '../../common/auth/supabase-auth.guard.js';
import type { AuthenticatedUser } from '../../common/auth/authenticated-user.js';
import { CreateRecurringDto } from './recurring.dto.js';
import { RecurringService } from './recurring.service.js';
@ApiTags('recurring-transactions')
@ApiBearerAuth()
@UseGuards(SupabaseAuthGuard)
@Controller('recurring-transactions')
export class RecurringController {
  constructor(private readonly service: RecurringService) {}
  @Get() list(@CurrentUser() user: AuthenticatedUser) {
    return this.service.list(user.id);
  }
  @Post() create(
    @CurrentUser() user: AuthenticatedUser,
    @Body() dto: CreateRecurringDto,
  ) {
    return this.service.create(user.id, dto);
  }
}
