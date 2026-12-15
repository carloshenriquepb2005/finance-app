import { Module } from '@nestjs/common';
import { SupabaseAuthGuard } from '../../common/auth/supabase-auth.guard.js';
import { GoalsController } from './goals.controller.js';
import { GoalsService } from './goals.service.js';
@Module({
  controllers: [GoalsController],
  providers: [GoalsService, SupabaseAuthGuard],
})
export class GoalsModule {}
