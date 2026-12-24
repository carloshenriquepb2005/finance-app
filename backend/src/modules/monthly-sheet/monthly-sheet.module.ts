import { Module } from '@nestjs/common';
import { SupabaseAuthGuard } from '../../common/auth/supabase-auth.guard.js';
import { MonthlySheetController } from './monthly-sheet.controller.js';
import { MonthlySheetService } from './monthly-sheet.service.js';

@Module({
  controllers: [MonthlySheetController],
  providers: [MonthlySheetService, SupabaseAuthGuard],
})
export class MonthlySheetModule {}
