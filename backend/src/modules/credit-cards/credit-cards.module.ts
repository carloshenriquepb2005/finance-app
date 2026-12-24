import { Module } from '@nestjs/common';
import { SupabaseAuthGuard } from '../../common/auth/supabase-auth.guard.js';
import { CreditCardsController } from './credit-cards.controller.js';
import { CreditCardsService } from './credit-cards.service.js';

@Module({
  controllers: [CreditCardsController],
  providers: [CreditCardsService, SupabaseAuthGuard],
  exports: [CreditCardsService],
})
export class CreditCardsModule {}
