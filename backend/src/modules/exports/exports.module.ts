import { Module } from '@nestjs/common';
import { SupabaseAuthGuard } from '../../common/auth/supabase-auth.guard.js';
import { ExportsController } from './exports.controller.js';
import { ExportsService } from './exports.service.js';
@Module({
  controllers: [ExportsController],
  providers: [ExportsService, SupabaseAuthGuard],
})
export class ExportsModule {}
