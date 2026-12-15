import { Injectable, ServiceUnavailableException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { createCipheriv, createHash, randomBytes } from 'node:crypto';
import { PrismaService } from '../../database/prisma.service.js';
import type {
  DeviceTokenDto,
  UpdateNotificationPreferencesDto,
} from './notifications.dto.js';

function tokenHash(value: string) {
  return createHash('sha256').update(value).digest('hex');
}

@Injectable()
export class NotificationsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly config: ConfigService,
  ) {}

  preferences(userId: string) {
    return this.prisma.notificationPreference.upsert({
      where: { userId },
      create: { userId },
      update: {},
    });
  }

  updatePreferences(userId: string, dto: UpdateNotificationPreferencesDto) {
    return this.prisma.notificationPreference.upsert({
      where: { userId },
      create: { userId, ...dto },
      update: dto,
    });
  }

  async registerDevice(userId: string, dto: DeviceTokenDto) {
    const hash = tokenHash(dto.token);
    const ciphertext = this.encrypt(dto.token);
    return this.prisma.$transaction(async (tx) => {
      const device = await tx.deviceToken.upsert({
        where: { tokenHash: hash },
        create: {
          userId,
          tokenHash: hash,
          tokenCiphertext: ciphertext,
          platform: dto.platform,
        },
        update: {
          userId,
          tokenCiphertext: ciphertext,
          platform: dto.platform,
          active: true,
        },
        select: { id: true, platform: true, active: true, updatedAt: true },
      });
      await tx.auditEvent.create({
        data: {
          userId,
          event: 'DEVICE_TOKEN_REGISTERED',
          entityType: 'DeviceToken',
          entityId: device.id,
        },
      });
      return device;
    });
  }

  async unregisterDevice(userId: string, dto: DeviceTokenDto) {
    await this.prisma.deviceToken.updateMany({
      where: { userId, tokenHash: tokenHash(dto.token) },
      data: { active: false },
    });
    return { success: true };
  }

  private encrypt(value: string) {
    const configured = this.config.get<string>('APP_ENCRYPTION_KEY');
    if (!configured)
      throw new ServiceUnavailableException(
        'Registro de notificações não configurado no servidor.',
      );
    const key = createHash('sha256').update(configured).digest();
    const iv = randomBytes(12);
    const cipher = createCipheriv('aes-256-gcm', key, iv);
    const encrypted = Buffer.concat([
      cipher.update(value, 'utf8'),
      cipher.final(),
    ]);
    return Buffer.concat([iv, cipher.getAuthTag(), encrypted]).toString(
      'base64',
    );
  }
}
