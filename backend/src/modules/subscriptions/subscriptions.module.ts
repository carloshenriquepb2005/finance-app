import { Module } from '@nestjs/common';
import { SupabaseAuthGuard } from '../../common/auth/supabase-auth.guard.js';
import { GooglePlaySubscriptionService } from './google-play-subscription.service.js';
import { SubscriptionsController } from './subscriptions.controller.js';

@Module({
  controllers: [SubscriptionsController],
  providers: [GooglePlaySubscriptionService, SupabaseAuthGuard],
})
export class SubscriptionsModule {}
