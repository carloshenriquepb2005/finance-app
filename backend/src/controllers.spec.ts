import {
  ServiceUnavailableException,
  UnauthorizedException,
} from '@nestjs/common';
import { AccountsController } from './modules/accounts/accounts.controller.js';
import { BudgetsController } from './modules/budgets/budgets.controller.js';
import { CategoriesController } from './modules/categories/categories.controller.js';
import { CreditCardsController } from './modules/credit-cards/credit-cards.controller.js';
import { DashboardController } from './modules/dashboard/dashboard.controller.js';
import { ExportsController } from './modules/exports/exports.controller.js';
import { GoalsController } from './modules/goals/goals.controller.js';
import { HealthController } from './modules/health/health.controller.js';
import { NotificationsController } from './modules/notifications/notifications.controller.js';
import { ProfilesController } from './modules/profiles/profiles.controller.js';
import { RecurringController } from './modules/recurring-transactions/recurring.controller.js';
import { ReportsController } from './modules/reports/reports.controller.js';
import { SubscriptionsController } from './modules/subscriptions/subscriptions.controller.js';
import { TransactionsController } from './modules/transactions/transactions.controller.js';
import { TransfersController } from './modules/transactions/transfers.controller.js';

const user = { id: 'user-1', email: 'test@example.com' };
const dto = {};

describe('controllers', () => {
  it('forwards authenticated ownership in every financial controller', () => {
    const cases: Array<{
      run: (service: Record<string, jest.Mock>) => unknown;
      method: string;
      args: unknown[];
    }> = [
      {
        run: (s) => new AccountsController(s as never).list(user),
        method: 'list',
        args: [user.id],
      },
      {
        run: (s) =>
          new BudgetsController(s as never).create(user, dto as never),
        method: 'create',
        args: [user.id, dto],
      },
      {
        run: (s) => new CategoriesController(s as never).list(user),
        method: 'list',
        args: [user.id],
      },
      {
        run: (s) => new CreditCardsController(s as never).list(user),
        method: 'list',
        args: [user.id],
      },
      {
        run: (s) => new DashboardController(s as never).summary(user),
        method: 'summary',
        args: [user.id],
      },
      {
        run: (s) => new GoalsController(s as never).list(user),
        method: 'list',
        args: [user.id],
      },
      {
        run: (s) => new NotificationsController(s as never).preferences(user),
        method: 'preferences',
        args: [user.id],
      },
      {
        run: (s) => new ProfilesController(s as never).get(user),
        method: 'get',
        args: [user.id],
      },
      {
        run: (s) => new RecurringController(s as never).list(user),
        method: 'list',
        args: [user.id],
      },
      {
        run: (s) =>
          new ReportsController(s as never).monthly(user, {
            month: new Date(0),
          }),
        method: 'monthly',
        args: [user.id, new Date(0)],
      },
      {
        run: (s) => new TransactionsController(s as never).list(user, dto),
        method: 'list',
        args: [user.id, dto],
      },
      {
        run: (s) =>
          new TransfersController(s as never).create(user, dto as never),
        method: 'create',
        args: [user.id, dto],
      },
    ];
    for (const item of cases) {
      const method = jest.fn().mockReturnValue('result');
      const service = { [item.method]: method };
      expect(item.run(service)).toBe('result');
      expect(method).toHaveBeenCalledWith(...item.args);
    }
  });

  it('streams exports with safe response metadata', async () => {
    const service = { csv: jest.fn().mockResolvedValue('csv'), pdf: jest.fn() };
    const response = { setHeader: jest.fn(), send: jest.fn() };
    await new ExportsController(service as never).csv(user, response as never);
    expect(service.csv).toHaveBeenCalledWith(user.id);
    expect(response.setHeader).toHaveBeenCalledWith(
      'Content-Type',
      'text/csv; charset=utf-8',
    );
    expect(response.send).toHaveBeenCalledWith('csv');
  });

  it('reports database health and failure', async () => {
    const healthy = new HealthController({
      $queryRaw: jest.fn().mockResolvedValue([1]),
    } as never);
    await expect(healthy.check()).resolves.toMatchObject({
      status: 'ok',
      database: 'up',
    });
    const unhealthy = new HealthController({
      $queryRaw: jest.fn().mockRejectedValue(new Error()),
    } as never);
    await expect(unhealthy.check()).rejects.toBeInstanceOf(
      ServiceUnavailableException,
    );
  });

  it('verifies the RTDN channel before processing a notification', async () => {
    const service = {
      processRtdn: jest.fn().mockResolvedValue({ accepted: true }),
    };
    const config = { get: jest.fn().mockReturnValue('secret') };
    const controller = new SubscriptionsController(
      service as never,
      config as never,
    );
    expect(() =>
      controller.rtdn('wrong', { message: { data: '' } } as never),
    ).toThrow(UnauthorizedException);
    const data = Buffer.from(
      JSON.stringify({ subscriptionNotification: { purchaseToken: 'token' } }),
    ).toString('base64');
    await expect(
      controller.rtdn('secret', { message: { data } } as never),
    ).resolves.toEqual({ accepted: true });
    expect(service.processRtdn).toHaveBeenCalledWith('token');
  });
});
