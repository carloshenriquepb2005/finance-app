import { Module } from '@nestjs/common';
import { SupabaseAuthGuard } from '../../common/auth/supabase-auth.guard.js';
import { FamiliesController } from './families.controller.js';
import { FamiliesService } from './families.service.js';

@Module({
  controllers: [FamiliesController],
  providers: [FamiliesService, SupabaseAuthGuard],
})
export class FamiliesModule {}
