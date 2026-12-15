import { Module } from '@nestjs/common';
import { SupabaseAuthGuard } from '../../common/auth/supabase-auth.guard.js';
import { BudgetsController } from './budgets.controller.js';
import { BudgetsService } from './budgets.service.js';
@Module({
  controllers: [BudgetsController],
  providers: [BudgetsService, SupabaseAuthGuard],
})
export class BudgetsModule {}
