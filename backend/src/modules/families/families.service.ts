import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  GoneException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { createHash, randomBytes } from 'node:crypto';
import type { Prisma } from '../../generated/prisma/client.js';
import { FamilyRole } from '../../generated/prisma/enums.js';
import { PrismaService } from '../../database/prisma.service.js';
import type { SetSharesDto } from './families.dto.js';

const INVITE_TTL_MS = 7 * 24 * 60 * 60 * 1000;
const hash = (token: string) =>
  createHash('sha256').update(token).digest('hex');
const invalidInvite = () =>
  new GoneException('Este convite não é válido, já foi usado ou expirou.');

type MemberClient = Pick<Prisma.TransactionClient, 'familyMember'>;

@Injectable()
export class FamiliesService {
  constructor(private readonly prisma: PrismaService) {}

  async mine(userId: string) {
    const me = await this.prisma.familyMember.findUnique({
      where: { userId },
      include: {
        family: {
          include: {
            members: {
              orderBy: { createdAt: 'asc' },
              include: { user: { select: { name: true } } },
            },
          },
        },
      },
    });
    if (!me) return { family: null };
    return {
      family: {
        id: me.family.id,
        name: me.family.name,
        role: me.role,
        memberId: me.id,
        members: me.family.members.map((member) => ({
          id: member.id,
          userId: member.userId,
          name: member.user.name,
          role: member.role,
        })),
      },
    };
  }

  async create(userId: string, name: string) {
    await this.assertNoFamily(this.prisma, userId);
    await this.prisma.family.create({
      data: { name, members: { create: { userId, role: FamilyRole.ADMIN } } },
    });
    return this.mine(userId);
  }

  async rename(userId: string, name: string) {
    const me = await this.requireAdmin(this.prisma, userId);
    await this.prisma.family.update({
      where: { id: me.familyId },
      data: { name },
    });
    return this.mine(userId);
  }

  async createInvite(userId: string) {
    const me = await this.requireAdmin(this.prisma, userId);
    const token = randomBytes(18).toString('base64url');
    const invite = await this.prisma.familyInvite.create({
      data: {
        familyId: me.familyId,
        tokenHash: hash(token),
        expiresAt: new Date(Date.now() + INVITE_TTL_MS),
      },
    });
    // The clear-text token is returned once and never stored.
    return { id: invite.id, token, expiresAt: invite.expiresAt };
  }

  async listInvites(userId: string) {
    const me = await this.requireAdmin(this.prisma, userId);
    return this.prisma.familyInvite.findMany({
      where: {
        familyId: me.familyId,
        usedAt: null,
        revokedAt: null,
        expiresAt: { gt: new Date() },
      },
      select: { id: true, expiresAt: true, createdAt: true },
      orderBy: { createdAt: 'desc' },
    });
  }

  async revokeInvite(userId: string, id: string) {
    const me = await this.requireAdmin(this.prisma, userId);
    const result = await this.prisma.familyInvite.updateMany({
      where: { id, familyId: me.familyId, usedAt: null, revokedAt: null },
      data: { revokedAt: new Date() },
    });
    if (!result.count) throw new NotFoundException('Convite não encontrado.');
    return { success: true };
  }

  async previewInvite(token: string) {
    const invite = await this.prisma.familyInvite.findFirst({
      where: {
        tokenHash: hash(token),
        usedAt: null,
        revokedAt: null,
        expiresAt: { gt: new Date() },
      },
      select: { expiresAt: true, family: { select: { name: true } } },
    });
    if (!invite) throw invalidInvite();
    return { familyName: invite.family.name, expiresAt: invite.expiresAt };
  }

  async acceptInvite(userId: string, token: string) {
    await this.prisma.$transaction(async (tx) => {
      await this.assertNoFamily(tx, userId);
      const tokenHash = hash(token);
      const claimed = await tx.familyInvite.updateMany({
        where: {
          tokenHash,
          usedAt: null,
          revokedAt: null,
          expiresAt: { gt: new Date() },
        },
        data: { usedAt: new Date() },
      });
      if (claimed.count !== 1) throw invalidInvite();
      const invite = await tx.familyInvite.findUniqueOrThrow({
        where: { tokenHash },
      });
      await tx.familyMember.create({
        data: { userId, familyId: invite.familyId },
      });
    });
    return this.mine(userId);
  }

  async updateMember(userId: string, memberId: string, role: FamilyRole) {
    await this.prisma.$transaction(async (tx) => {
      const me = await this.lockAsAdmin(tx, userId);
      const target = await tx.familyMember.findFirst({
        where: { id: memberId, familyId: me.familyId },
      });
      if (!target) throw new NotFoundException('Membro não encontrado.');
      if (target.role === FamilyRole.ADMIN && role === FamilyRole.MEMBER)
        await this.assertAnotherAdmin(tx, me.familyId);
      await tx.familyMember.update({
        where: { id: target.id },
        data: { role },
      });
    });
    return this.mine(userId);
  }

  async removeMember(userId: string, memberId: string) {
    await this.prisma.$transaction(async (tx) => {
      const me = await this.lockAsAdmin(tx, userId);
      if (me.id === memberId)
        throw new BadRequestException('Para sair, use a opção de sair.');
      const target = await tx.familyMember.findFirst({
        where: { id: memberId, familyId: me.familyId },
      });
      if (!target) throw new NotFoundException('Membro não encontrado.');
      await this.detach(tx, target);
    });
    return this.mine(userId);
  }

  async leave(userId: string) {
    await this.prisma.$transaction(async (tx) => {
      const found = await this.requireMember(tx, userId);
      await this.lock(tx, found.familyId);
      const me = await this.requireMember(tx, userId);
      const members = await tx.familyMember.count({
        where: { familyId: me.familyId },
      });
      if (members === 1) {
        await tx.family.delete({ where: { id: me.familyId } });
        return;
      }
      if (me.role === FamilyRole.ADMIN)
        await this.assertAnotherAdmin(tx, me.familyId);
      await this.detach(tx, me);
    });
    return { family: null };
  }

  listShares(userId: string) {
    return this.prisma.resourceShare.findMany({
      where: { OR: [{ account: { userId } }, { creditCard: { userId } }] },
      select: { memberId: true, accountId: true, creditCardId: true },
    });
  }

  async setShares(userId: string, dto: SetSharesDto) {
    if (Boolean(dto.accountId) === Boolean(dto.creditCardId))
      throw new BadRequestException('Informe uma conta ou um cartão.');
    await this.prisma.$transaction(async (tx) => {
      const found = await this.requireMember(tx, userId);
      await this.lock(tx, found.familyId);
      const me = await this.requireMember(tx, userId);
      const owned = dto.accountId
        ? await tx.account.findFirst({
            where: { id: dto.accountId, userId },
            select: { id: true },
          })
        : await tx.creditCard.findFirst({
            where: { id: dto.creditCardId, userId },
            select: { id: true },
          });
      if (!owned)
        throw new NotFoundException('Conta ou cartão não encontrado.');
      const valid = await tx.familyMember.count({
        where: {
          id: { in: dto.memberIds },
          familyId: me.familyId,
          userId: { not: userId },
        },
      });
      if (valid !== dto.memberIds.length)
        throw new BadRequestException('Escolha apenas membros da sua família.');
      const target = dto.accountId
        ? { accountId: dto.accountId }
        : { creditCardId: dto.creditCardId };
      await tx.resourceShare.deleteMany({ where: target });
      await tx.resourceShare.createMany({
        data: dto.memberIds.map((memberId) => ({ memberId, ...target })),
      });
    });
    return this.listShares(userId);
  }

  private async detach(
    tx: Prisma.TransactionClient,
    member: { id: string; userId: string },
  ) {
    await tx.resourceShare.deleteMany({
      where: {
        OR: [
          { account: { userId: member.userId } },
          { creditCard: { userId: member.userId } },
        ],
      },
    });
    await tx.familyMember.delete({ where: { id: member.id } });
  }

  /** Row lock on the family, so role and membership checks cannot interleave. */
  private async lock(tx: Prisma.TransactionClient, familyId: string) {
    await tx.family.update({
      where: { id: familyId },
      data: { updatedAt: new Date() },
    });
  }

  private async lockAsAdmin(tx: Prisma.TransactionClient, userId: string) {
    const found = await this.requireAdmin(tx, userId);
    await this.lock(tx, found.familyId);
    return this.requireAdmin(tx, userId);
  }

  private async requireMember(db: MemberClient, userId: string) {
    const me = await db.familyMember.findUnique({ where: { userId } });
    if (!me) throw new NotFoundException('Você não está em uma família.');
    return me;
  }

  private async requireAdmin(db: MemberClient, userId: string) {
    const me = await this.requireMember(db, userId);
    if (me.role !== FamilyRole.ADMIN)
      throw new ForbiddenException(
        'Apenas admins da família podem fazer isso.',
      );
    return me;
  }

  private async assertAnotherAdmin(
    tx: Prisma.TransactionClient,
    familyId: string,
  ) {
    const admins = await tx.familyMember.count({
      where: { familyId, role: FamilyRole.ADMIN },
    });
    if (admins < 2)
      throw new ConflictException(
        'A família precisa de pelo menos um admin. Promova outra pessoa antes.',
      );
  }

  private async assertNoFamily(db: MemberClient, userId: string) {
    const existing = await db.familyMember.findUnique({
      where: { userId },
      select: { id: true },
    });
    if (existing)
      throw new ConflictException(
        'Você já participa de uma família. Saia dela antes de entrar em outra.',
      );
  }
}
