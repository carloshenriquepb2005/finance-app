import { Module } from '@nestjs/common';
import { SupabaseAuthGuard } from '../../common/auth/supabase-auth.guard.js';
import { ProfilesController } from './profiles.controller.js';
import { ProfilesService } from './profiles.service.js';
@Module({
  controllers: [ProfilesController],
  providers: [ProfilesService, SupabaseAuthGuard],
})
export class ProfilesModule {}
