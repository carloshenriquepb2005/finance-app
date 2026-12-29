/* eslint-disable @typescript-eslint/no-unsafe-assignment, @typescript-eslint/no-unsafe-member-access */
import {
  BadRequestException,
  HttpException,
  UnauthorizedException,
} from '@nestjs/common';
import { ApiExceptionFilter } from './common/filters/api-exception.filter.js';
import { SupabaseAuthGuard } from './common/auth/supabase-auth.guard.js';
import { validateEnvironment } from './config/environment.js';
import { AccountsService } from './modules/accounts/accounts.service.js';
import { CategoriesService } from './modules/categories/categories.service.js';
import { CreditCardsService } from './modules/credit-cards/credit-cards.service.js';
import { GoalsService } from './modules/goals/goals.service.js';
import { NotificationsService } from './modules/notifications/notifications.service.js';
import { ProfilesService } from './modules/profiles/profiles.service.js';
import { RecurringService } from './modules/recurring-transactions/recurring.service.js';
import { TransactionsService } from './modules/transactions/transactions.service.js';
import { TransfersService } from './modules/transactions/transfers.service.js';

describe('user-scoped services', () => {
  it('scopes all list/read operations to the authenticated user', async () => {
    const userId = 'user-1';
    const prisma = {
      account: { findMany: jest.fn().mockResolvedValue([]) },
      category: { findMany: jest.fn().mockResolvedValue([]) },
      creditCard: { findMany: jest.fn().mockResolvedValue([]) },
      financialGoal: { findMany: jest.fn().mockResolvedValue([]) },
      recurringTransaction: { findMany: jest.fn().mockResolvedValue([]) },
      transaction: { findMany: jest.fn().mockResolvedValue([]) },
      profile: { findUnique: jest.fn().mockResolvedValue({ id: userId }) },
    };
    await new AccountsService(prisma as never).list(userId);
    await new CategoriesService(prisma as never).list(userId);
    await new CreditCardsService(prisma as never).list(userId);
    await new GoalsService(prisma as never).list(userId);
    await new RecurringService(prisma as never).list(userId);
    await new TransactionsService(
      prisma as never,
      {} as never,
      {} as never,
    ).list(userId, {});
    await new ProfilesService(prisma as never, {} as never).get(userId);
    expect(prisma.account.findMany).toHaveBeenCalledWith(
      expect.objectContaining({
        where: {
          AND: [{ OR: [{ userId: { in: [userId] } }, { id: { in: [] } }] }],
          active: true,
        },
      }),
    );
    expect(prisma.category.findMany).toHaveBeenCalledWith(
      expect.objectContaining({
        where: expect.objectContaining({
          OR: expect.arrayContaining([{ userId }]),
        }),
      }),
    );
    expect(prisma.creditCard.findMany).toHaveBeenCalledWith(
      expect.objectContaining({
        where: {
          AND: [{ OR: [{ userId: { in: [userId] } }, { id: { in: [] } }] }],
          active: true,
        },
      }),
    );
    expect(prisma.financialGoal.findMany).toHaveBeenCalledWith(
      expect.objectContaining({ where: expect.objectContaining({ userId }) }),
    );
    expect(prisma.recurringTransaction.findMany).toHaveBeenCalledWith(
      expect.objectContaining({ where: { userId } }),
    );
    expect(prisma.transaction.findMany).toHaveBeenCalledWith(
      expect.objectContaining({
        where: expect.objectContaining({
          AND: [{ OR: [{ userId: { in: [userId] } }] }],
        }),
      }),
    );
    expect(prisma.profile.findUnique).toHaveBeenCalledWith(
      expect.objectContaining({ where: { id: userId } }),
    );
  });

  it('hashes device tokens and never queries by plaintext token', async () => {
    const prisma = {
      deviceToken: { updateMany: jest.fn().mockResolvedValue({ count: 1 }) },
    };
    const service = new NotificationsService(prisma as never, {} as never);
    await expect(
      service.unregisterDevice('user-1', {
        token: 'ExponentPushToken[secret]',
        platform: 'android',
      }),
    ).resolves.toEqual({ success: true });
    const where = prisma.deviceToken.updateMany.mock.calls[0]?.[0]
      .where as Record<string, string>;
    expect(where.userId).toBe('user-1');
    expect(where.tokenHash).toMatch(/^[a-f0-9]{64}$/);
    expect(JSON.stringify(where)).not.toContain('ExponentPushToken');
  });

  it('rejects transfers between the same owned account before writing', async () => {
    const service = new TransfersService({} as never);
    await expect(
      service.create('user-1', {
        sourceAccountId: 'same',
        destinationAccountId: 'same',
      } as never),
    ).rejects.toBeInstanceOf(BadRequestException);
  });
});

describe('infrastructure classes', () => {
  it('validates required environment variables and applies defaults', () => {
    const result = validateEnvironment({
      SUPABASE_URL: 'https://project.supabase.co',
      SUPABASE_PUBLISHABLE_KEY: 'x'.repeat(20),
      DATABASE_URL: 'postgresql://local/test',
    });
    expect(result.PORT).toBe(3000);
    expect(() => validateEnvironment({})).toThrow(
      'Invalid environment configuration',
    );
  });

  it('rejects requests without a bearer token without a network call', async () => {
    const guard = new SupabaseAuthGuard({
      getOrThrow: jest.fn().mockReturnValue('https://project.supabase.co'),
    } as never);
    const request = { headers: {} };
    const context = { switchToHttp: () => ({ getRequest: () => request }) };
    await expect(guard.canActivate(context as never)).rejects.toBeInstanceOf(
      UnauthorizedException,
    );
  });

  it('normalizes HTTP errors without logging request data', () => {
    const status = jest.fn().mockReturnThis();
    const json = jest.fn();
    const host = {
      switchToHttp: () => ({
        getRequest: () => ({ originalUrl: '/v1/test' }),
        getResponse: () => ({ status, json }),
      }),
    };
    new ApiExceptionFilter().catch(
      new HttpException('inválido', 400),
      host as never,
    );
    expect(status).toHaveBeenCalledWith(400);
    expect(json).toHaveBeenCalledWith(
      expect.objectContaining({ statusCode: 400, path: '/v1/test' }),
    );
  });
});
