import {
  ConflictException,
  Injectable,
  NotFoundException,
  ServiceUnavailableException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { PrismaService } from '../../database/prisma.service.js';
import type { UpdateProfileDto } from './profiles.dto.js';
@Injectable()
export class ProfilesService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly config: ConfigService,
  ) {}
  async get(userId: string) {
    const profile = await this.prisma.profile.findUnique({
      where: { id: userId },
      include: { settings: true, notificationPreferences: true },
    });
    if (!profile) throw new NotFoundException('Perfil não encontrado.');
    return profile;
  }
  async update(userId: string, dto: UpdateProfileDto) {
    const { theme, ...profile } = dto;
    return this.prisma.$transaction(async (tx) => {
      await tx.profile.update({ where: { id: userId }, data: profile });
      if (theme)
        await tx.userSetting.upsert({
          where: { userId },
          create: { userId, theme },
          update: { theme },
        });
      return tx.profile.findUniqueOrThrow({
        where: { id: userId },
        include: { settings: true },
      });
    });
  }
  async deleteAccount(userId: string) {
    const membership = await this.prisma.familyMember.findUnique({
      where: { userId },
      select: {
        role: true,
        family: { select: { members: { select: { role: true } } } },
      },
    });
    if (
      membership?.role === 'ADMIN' &&
      membership.family.members.length > 1 &&
      membership.family.members.filter((m) => m.role === 'ADMIN').length === 1
    )
      throw new ConflictException(
        'Você é o único admin da sua família. Promova outra pessoa antes de excluir a conta.',
      );
    const url = this.config.getOrThrow<string>('SUPABASE_URL');
    const serviceKey = this.config.get<string>('SUPABASE_SERVICE_ROLE_KEY');
    if (!serviceKey)
      throw new ServiceUnavailableException(
        'Exclusão de conta ainda não foi configurada no servidor.',
      );
    // Rows that block the profile cascade (RESTRICT) go first, all in one
    // transaction, before the identity is removed.
    await this.prisma.$transaction(async (tx) => {
      await tx.transaction.deleteMany({ where: { userId } });
      await tx.budget.deleteMany({ where: { userId } });
      await tx.recurringTransaction.deleteMany({ where: { userId } });
      await tx.profile.deleteMany({ where: { id: userId } });
    });
    const response = await fetch(
      `${url.replace(/\/$/, '')}/auth/v1/admin/users/${encodeURIComponent(userId)}`,
      {
        method: 'DELETE',
        headers: { apikey: serviceKey, Authorization: `Bearer ${serviceKey}` },
      },
    );
    if (!response.ok && response.status !== 404)
      throw new ServiceUnavailableException(
        'Não foi possível excluir a identidade da conta. Tente novamente.',
      );
    return { success: true };
  }
}
