import { createCipheriv, createHash, randomBytes } from 'node:crypto';
import {
  BadGatewayException,
  Injectable,
  ServiceUnavailableException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { GoogleAuth } from 'google-auth-library';
import { Plan, SubscriptionStatus } from '../../generated/prisma/enums.js';
import { PrismaService } from '../../database/prisma.service.js';

type GoogleSubscription = {
  subscriptionState?: string;
  acknowledgementState?: string;
  startTime?: string;
  lineItems?: {
    productId?: string;
    expiryTime?: string;
    autoRenewingPlan?: { autoRenewEnabled?: boolean };
  }[];
  canceledStateContext?: unknown;
};

@Injectable()
export class GooglePlaySubscriptionService {
  private readonly packageName: string;
  private readonly credentialsBase64?: string;
  private readonly encryptionSecret?: string;

  constructor(
    private readonly config: ConfigService,
    private readonly prisma: PrismaService,
  ) {
    this.packageName = config.get<string>('GOOGLE_PLAY_PACKAGE_NAME') ?? '';
    this.credentialsBase64 = config.get<string>(
      'GOOGLE_PLAY_SERVICE_ACCOUNT_JSON_BASE64',
    );
    this.encryptionSecret = config.get<string>('APP_ENCRYPTION_KEY');
  }

  async verifyAndPersist(
    userId: string,
    productId: string,
    purchaseToken: string,
  ) {
    const remote = await this.getRemote(purchaseToken);
    const line = remote.lineItems?.find((item) => item.productId === productId);
    if (!line)
      throw new BadGatewayException(
        'A assinatura não corresponde ao produto informado.',
      );
    const status = this.mapStatus(remote.subscriptionState);
    const tokenHash = this.hash(purchaseToken);
    const now = new Date();
    const subscription = await this.prisma.$transaction(async (tx) => {
      const saved = await tx.subscription.upsert({
        where: { purchaseTokenHash: tokenHash },
        create: {
          userId,
          productId,
          purchaseTokenHash: tokenHash,
          purchaseTokenCiphertext: this.encrypt(purchaseToken),
          status,
          startedAt: remote.startTime ? new Date(remote.startTime) : null,
          expiresAt: line.expiryTime ? new Date(line.expiryTime) : null,
          autoRenewing: line.autoRenewingPlan?.autoRenewEnabled ?? false,
          cancelledAt: remote.canceledStateContext ? now : null,
          lastVerifiedAt: now,
        },
        update: {
          status,
          productId,
          expiresAt: line.expiryTime ? new Date(line.expiryTime) : null,
          autoRenewing: line.autoRenewingPlan?.autoRenewEnabled ?? false,
          cancelledAt: remote.canceledStateContext ? now : null,
          lastVerifiedAt: now,
        },
      });
      const entitled =
        status === SubscriptionStatus.ACTIVE ||
        status === SubscriptionStatus.GRACE_PERIOD;
      await tx.profile.update({
        where: { id: userId },
        data: { plan: entitled ? Plan.PREMIUM : Plan.FREE },
      });
      await tx.auditEvent.create({
        data: {
          userId,
          event: entitled ? 'SUBSCRIPTION_ACTIVATED' : 'SUBSCRIPTION_UPDATED',
          entityType: 'Subscription',
          entityId: saved.id,
          metadata: { status, productId },
        },
      });
      return saved;
    });
    if (remote.acknowledgementState === 'ACKNOWLEDGEMENT_STATE_PENDING')
      await this.acknowledge(productId, purchaseToken);
    return {
      id: subscription.id,
      status: subscription.status,
      productId: subscription.productId,
      expiresAt: subscription.expiresAt,
      autoRenewing: subscription.autoRenewing,
    };
  }

  async processRtdn(purchaseToken: string) {
    const existing = await this.prisma.subscription.findUnique({
      where: { purchaseTokenHash: this.hash(purchaseToken) },
    });
    if (!existing) return { accepted: true, linked: false };
    await this.verifyAndPersist(
      existing.userId,
      existing.productId,
      purchaseToken,
    );
    return { accepted: true, linked: true };
  }

  private async getRemote(purchaseToken: string): Promise<GoogleSubscription> {
    const auth = this.createAuth();
    try {
      const url = `https://androidpublisher.googleapis.com/androidpublisher/v3/applications/${encodeURIComponent(this.packageName)}/purchases/subscriptionsv2/tokens/${encodeURIComponent(purchaseToken)}`;
      const response = await auth.request<GoogleSubscription>({
        url,
        method: 'GET',
      });
      return response.data;
    } catch {
      throw new BadGatewayException(
        'Não foi possível confirmar a assinatura com a Google Play.',
      );
    }
  }

  private async acknowledge(productId: string, purchaseToken: string) {
    const auth = this.createAuth();
    const url = `https://androidpublisher.googleapis.com/androidpublisher/v3/applications/${encodeURIComponent(this.packageName)}/purchases/subscriptions/${encodeURIComponent(productId)}/tokens/${encodeURIComponent(purchaseToken)}:acknowledge`;
    await auth.request({ url, method: 'POST', data: {} });
  }

  private createAuth() {
    if (!this.packageName || !this.credentialsBase64)
      throw new ServiceUnavailableException(
        'Google Play Billing ainda não foi configurado no servidor.',
      );
    let credentials: object;
    try {
      credentials = JSON.parse(
        Buffer.from(this.credentialsBase64, 'base64').toString('utf8'),
      ) as object;
    } catch {
      throw new ServiceUnavailableException('Credencial Google Play inválida.');
    }
    return new GoogleAuth({
      credentials,
      scopes: ['https://www.googleapis.com/auth/androidpublisher'],
    });
  }

  private mapStatus(state?: string) {
    const values: Record<string, SubscriptionStatus> = {
      SUBSCRIPTION_STATE_ACTIVE: SubscriptionStatus.ACTIVE,
      SUBSCRIPTION_STATE_IN_GRACE_PERIOD: SubscriptionStatus.GRACE_PERIOD,
      SUBSCRIPTION_STATE_PAUSED: SubscriptionStatus.PAUSED,
      SUBSCRIPTION_STATE_CANCELED: SubscriptionStatus.CANCELLED,
      SUBSCRIPTION_STATE_EXPIRED: SubscriptionStatus.EXPIRED,
      SUBSCRIPTION_STATE_PENDING: SubscriptionStatus.PENDING,
    };
    return values[state ?? ''] ?? SubscriptionStatus.PENDING;
  }

  private hash(token: string) {
    return createHash('sha256').update(token).digest('hex');
  }
  private encrypt(value: string) {
    if (!this.encryptionSecret)
      throw new ServiceUnavailableException(
        'APP_ENCRYPTION_KEY não configurada.',
      );
    const key = createHash('sha256').update(this.encryptionSecret).digest();
    const iv = randomBytes(12);
    const cipher = createCipheriv('aes-256-gcm', key, iv);
    const encrypted = Buffer.concat([
      cipher.update(value, 'utf8'),
      cipher.final(),
    ]);
    const tag = cipher.getAuthTag();
    return Buffer.concat([iv, tag, encrypted]).toString('base64');
  }
}
