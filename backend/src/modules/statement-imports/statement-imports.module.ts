import { Module } from '@nestjs/common';
import { SupabaseAuthGuard } from '../../common/auth/supabase-auth.guard.js';
import { AiModule } from '../ai/ai.module.js';
import { CreditCardsModule } from '../credit-cards/credit-cards.module.js';
import { TransactionsModule } from '../transactions/transactions.module.js';
import { StatementImportsController } from './statement-imports.controller.js';
import { StatementImportsService } from './statement-imports.service.js';

@Module({
  imports: [AiModule, CreditCardsModule, TransactionsModule],
  controllers: [StatementImportsController],
  providers: [StatementImportsService, SupabaseAuthGuard],
})
export class StatementImportsModule {}
