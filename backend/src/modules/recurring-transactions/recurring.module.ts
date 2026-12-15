import { Module } from '@nestjs/common';
import { SupabaseAuthGuard } from '../../common/auth/supabase-auth.guard.js';
import { RecurringController } from './recurring.controller.js';
import { RecurringService } from './recurring.service.js';
@Module({
  controllers: [RecurringController],
  providers: [RecurringService, SupabaseAuthGuard],
})
export class RecurringModule {}
