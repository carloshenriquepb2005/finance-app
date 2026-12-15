import { Module } from '@nestjs/common';
import { SupabaseAuthGuard } from '../../common/auth/supabase-auth.guard.js';
import { TransactionsController } from './transactions.controller.js';
import { TransactionsService } from './transactions.service.js';
import { TransfersController } from './transfers.controller.js';
import { TransfersService } from './transfers.service.js';

@Module({
  controllers: [TransactionsController, TransfersController],
  providers: [TransactionsService, TransfersService, SupabaseAuthGuard],
  exports: [TransactionsService],
})
export class TransactionsModule {}
