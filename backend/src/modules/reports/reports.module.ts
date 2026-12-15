import { Module } from '@nestjs/common';
import { SupabaseAuthGuard } from '../../common/auth/supabase-auth.guard.js';
import { ReportsController } from './reports.controller.js';
import { ReportsService } from './reports.service.js';
@Module({
  controllers: [ReportsController],
  providers: [ReportsService, SupabaseAuthGuard],
})
export class ReportsModule {}
