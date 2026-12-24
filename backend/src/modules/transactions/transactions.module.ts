import { Module } from '@nestjs/common';
import { SupabaseAuthGuard } from '../../common/auth/supabase-auth.guard.js';
import { CreditCardsModule } from '../credit-cards/credit-cards.module.js';
import { BatchController } from './batch.controller.js';
import { BatchService } from './batch.service.js';
import { TransactionsController } from './transactions.controller.js';
import { TransactionsService } from './transactions.service.js';
import { TransfersController } from './transfers.controller.js';
import { TransfersService } from './transfers.service.js';

@Module({
  imports: [CreditCardsModule],
  controllers: [TransactionsController, TransfersController, BatchController],
  providers: [
    TransactionsService,
    TransfersService,
    BatchService,
    SupabaseAuthGuard,
  ],
  exports: [TransactionsService, TransfersService],
})
export class TransactionsModule {}
