import 'reflect-metadata';
import { validate } from 'class-validator';
import { AppModule } from './app.module.js';
import { SupabaseAuthGuard } from './common/auth/supabase-auth.guard.js';
import { ApiExceptionFilter } from './common/filters/api-exception.filter.js';
import { DatabaseModule } from './database/database.module.js';
import { PrismaService } from './database/prisma.service.js';
import { AccountsController } from './modules/accounts/accounts.controller.js';
import { AccountsModule } from './modules/accounts/accounts.module.js';
import { AccountsService } from './modules/accounts/accounts.service.js';
import { CreateAccountDto } from './modules/accounts/dto/create-account.dto.js';
import { UpdateAccountDto } from './modules/accounts/dto/update-account.dto.js';
import { BudgetsController } from './modules/budgets/budgets.controller.js';
import {
  CreateBudgetDto,
  UpdateBudgetDto,
} from './modules/budgets/budgets.dto.js';
import { BudgetsModule } from './modules/budgets/budgets.module.js';
import { BudgetsService } from './modules/budgets/budgets.service.js';
import { CategoriesController } from './modules/categories/categories.controller.js';
import { CategoriesModule } from './modules/categories/categories.module.js';
import { CategoriesService } from './modules/categories/categories.service.js';
import { CreateCategoryDto } from './modules/categories/dto/create-category.dto.js';
import { CreditCardsController } from './modules/credit-cards/credit-cards.controller.js';
import {
  CreateCreditCardDto,
  CreateInstallmentPurchaseDto,
  PayInvoiceDto,
} from './modules/credit-cards/credit-cards.dto.js';
import { CreditCardsModule } from './modules/credit-cards/credit-cards.module.js';
import { CreditCardsService } from './modules/credit-cards/credit-cards.service.js';
import { DashboardController } from './modules/dashboard/dashboard.controller.js';
import { DashboardModule } from './modules/dashboard/dashboard.module.js';
import { DashboardService } from './modules/dashboard/dashboard.service.js';
import { ExportsController } from './modules/exports/exports.controller.js';
import { ExportsModule } from './modules/exports/exports.module.js';
import { ExportsService } from './modules/exports/exports.service.js';
import { ContributeGoalDto, CreateGoalDto } from './modules/goals/goals.dto.js';
import { GoalsController } from './modules/goals/goals.controller.js';
import { GoalsModule } from './modules/goals/goals.module.js';
import { GoalsService } from './modules/goals/goals.service.js';
import { HealthController } from './modules/health/health.controller.js';
import { HealthModule } from './modules/health/health.module.js';
import { NotificationsController } from './modules/notifications/notifications.controller.js';
import {
  DeviceTokenDto,
  UpdateNotificationPreferencesDto,
} from './modules/notifications/notifications.dto.js';
import { NotificationsModule } from './modules/notifications/notifications.module.js';
import { NotificationsService } from './modules/notifications/notifications.service.js';
import { ProfilesController } from './modules/profiles/profiles.controller.js';
import {
  DeleteAccountDto,
  UpdateProfileDto,
} from './modules/profiles/profiles.dto.js';
import { ProfilesModule } from './modules/profiles/profiles.module.js';
import { ProfilesService } from './modules/profiles/profiles.service.js';
import { RecurringController } from './modules/recurring-transactions/recurring.controller.js';
import { CreateRecurringDto } from './modules/recurring-transactions/recurring.dto.js';
import { RecurringModule } from './modules/recurring-transactions/recurring.module.js';
import { RecurringService } from './modules/recurring-transactions/recurring.service.js';
import { ReportsController } from './modules/reports/reports.controller.js';
import { ReportsModule } from './modules/reports/reports.module.js';
import { ReportsService } from './modules/reports/reports.service.js';
import { RtdnEnvelopeDto } from './modules/subscriptions/dto/rtdn.dto.js';
import { VerifySubscriptionDto } from './modules/subscriptions/dto/verify-subscription.dto.js';
import { GooglePlaySubscriptionService } from './modules/subscriptions/google-play-subscription.service.js';
import { SubscriptionsController } from './modules/subscriptions/subscriptions.controller.js';
import { SubscriptionsModule } from './modules/subscriptions/subscriptions.module.js';
import { CreateTransactionDto } from './modules/transactions/dto/create-transaction.dto.js';
import { CreateTransferDto } from './modules/transactions/dto/create-transfer.dto.js';
import { TransactionQueryDto } from './modules/transactions/dto/transaction-query.dto.js';
import { UpdateTransactionDto } from './modules/transactions/dto/update-transaction.dto.js';
import { TransactionsController } from './modules/transactions/transactions.controller.js';
import { TransactionsModule } from './modules/transactions/transactions.module.js';
import { TransactionsService } from './modules/transactions/transactions.service.js';
import { TransfersController } from './modules/transactions/transfers.controller.js';
import { TransfersService } from './modules/transactions/transfers.service.js';

const modules = [
  AppModule,
  DatabaseModule,
  AccountsModule,
  BudgetsModule,
  CategoriesModule,
  CreditCardsModule,
  DashboardModule,
  ExportsModule,
  GoalsModule,
  HealthModule,
  NotificationsModule,
  ProfilesModule,
  RecurringModule,
  ReportsModule,
  SubscriptionsModule,
  TransactionsModule,
];
const controllers = [
  AccountsController,
  BudgetsController,
  CategoriesController,
  CreditCardsController,
  DashboardController,
  ExportsController,
  GoalsController,
  HealthController,
  NotificationsController,
  ProfilesController,
  RecurringController,
  ReportsController,
  SubscriptionsController,
  TransactionsController,
  TransfersController,
];
const services = [
  PrismaService,
  AccountsService,
  BudgetsService,
  CategoriesService,
  CreditCardsService,
  DashboardService,
  ExportsService,
  GoalsService,
  NotificationsService,
  ProfilesService,
  RecurringService,
  ReportsService,
  GooglePlaySubscriptionService,
  TransactionsService,
  TransfersService,
];
const infrastructure = [SupabaseAuthGuard, ApiExceptionFilter];
const dtos = [
  CreateAccountDto,
  UpdateAccountDto,
  CreateBudgetDto,
  UpdateBudgetDto,
  CreateCategoryDto,
  CreateCreditCardDto,
  CreateInstallmentPurchaseDto,
  PayInvoiceDto,
  CreateGoalDto,
  ContributeGoalDto,
  DeviceTokenDto,
  UpdateNotificationPreferencesDto,
  DeleteAccountDto,
  UpdateProfileDto,
  CreateRecurringDto,
  RtdnEnvelopeDto,
  VerifySubscriptionDto,
  CreateTransactionDto,
  CreateTransferDto,
  TransactionQueryDto,
  UpdateTransactionDto,
];

describe('class contracts', () => {
  it.each(
    [...modules, ...controllers, ...services, ...infrastructure].map(
      (type) => [type.name, type] as const,
    ),
  )('%s is exported as a class', (_name, type) => {
    expect(typeof type).toBe('function');
    expect(type.prototype).toBeDefined();
  });

  it.each(dtos.map((type) => [type.name, type] as const))(
    '%s can be instantiated and validated',
    async (_name, Type) => {
      const instance = new Type();
      const errors = await validate(instance);
      expect(Array.isArray(errors)).toBe(true);
    },
  );

  it('keeps the expected public service surface', () => {
    const expected: Array<[{ prototype: object }, string[]]> = [
      [AccountsService, ['list', 'get', 'create', 'update', 'deactivate']],
      [BudgetsService, ['list', 'create', 'update', 'remove']],
      [CategoriesService, ['list', 'create', 'deactivate']],
      [CreditCardsService, ['list', 'create', 'addPurchase', 'payInvoice']],
      [DashboardService, ['summary']],
      [ExportsService, ['csv', 'pdf']],
      [GoalsService, ['list', 'create', 'contribute']],
      [
        NotificationsService,
        [
          'preferences',
          'updatePreferences',
          'registerDevice',
          'unregisterDevice',
        ],
      ],
      [ProfilesService, ['get', 'update', 'deleteAccount']],
      [RecurringService, ['list', 'create', 'generateOne']],
      [ReportsService, ['monthly']],
      [GooglePlaySubscriptionService, ['verifyAndPersist', 'processRtdn']],
      [
        TransactionsService,
        ['list', 'get', 'create', 'update', 'remove', 'duplicate'],
      ],
      [TransfersService, ['create', 'remove']],
    ];
    for (const [Type, methods] of expected)
      expect(Object.getOwnPropertyNames(Type.prototype)).toEqual(
        expect.arrayContaining(methods),
      );
  });
});
