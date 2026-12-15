import {
  Body,
  Controller,
  Headers,
  Post,
  UnauthorizedException,
  UseGuards,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { CurrentUser } from '../../common/auth/current-user.decorator.js';
import { SupabaseAuthGuard } from '../../common/auth/supabase-auth.guard.js';
import type { AuthenticatedUser } from '../../common/auth/authenticated-user.js';
import { GooglePlaySubscriptionService } from './google-play-subscription.service.js';
import { RtdnEnvelopeDto } from './dto/rtdn.dto.js';
import { VerifySubscriptionDto } from './dto/verify-subscription.dto.js';

@ApiTags('subscriptions')
@Controller('subscriptions/google-play')
export class SubscriptionsController {
  constructor(
    private readonly service: GooglePlaySubscriptionService,
    private readonly config: ConfigService,
  ) {}

  @Post('verify')
  @ApiBearerAuth()
  @UseGuards(SupabaseAuthGuard)
  @ApiOperation({
    summary: 'Verify a Play purchase server-side and grant entitlement',
  })
  verify(
    @CurrentUser() user: AuthenticatedUser,
    @Body() dto: VerifySubscriptionDto,
  ) {
    return this.service.verifyAndPersist(
      user.id,
      dto.productId,
      dto.purchaseToken,
    );
  }

  @Post('rtdn')
  @ApiOperation({
    summary: 'Receive idempotent Google Play RTDN Pub/Sub pushes',
  })
  rtdn(
    @Headers('x-goog-channel-token') channelToken: string | undefined,
    @Body() envelope: RtdnEnvelopeDto,
  ) {
    const expected = this.config.get<string>(
      'GOOGLE_PLAY_RTDN_VERIFICATION_TOKEN',
    );
    if (!expected || channelToken !== expected)
      throw new UnauthorizedException('Origem RTDN não reconhecida.');
    let payload: { subscriptionNotification?: { purchaseToken?: string } };
    try {
      payload = JSON.parse(
        Buffer.from(envelope.message.data, 'base64').toString('utf8'),
      ) as typeof payload;
    } catch {
      throw new UnauthorizedException('Mensagem RTDN inválida.');
    }
    const token = payload.subscriptionNotification?.purchaseToken;
    if (!token) return { accepted: true, linked: false };
    return this.service.processRtdn(token);
  }
}
