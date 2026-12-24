import { Module } from '@nestjs/common';
import { APP_GUARD } from '@nestjs/core';
import { ConfigModule, ConfigService } from '@nestjs/config';
import { ScheduleModule } from '@nestjs/schedule';
import { ThrottlerGuard, ThrottlerModule } from '@nestjs/throttler';
import { validateEnvironment } from './config/environment.js';
import { DatabaseModule } from './database/database.module.js';
import { AccountsModule } from './modules/accounts/accounts.module.js';
import { CategoriesModule } from './modules/categories/categories.module.js';
import { DashboardModule } from './modules/dashboard/dashboard.module.js';
import { HealthModule } from './modules/health/health.module.js';
import { TransactionsModule } from './modules/transactions/transactions.module.js';
import { BudgetsModule } from './modules/budgets/budgets.module.js';
import { GoalsModule } from './modules/goals/goals.module.js';
import { CreditCardsModule } from './modules/credit-cards/credit-cards.module.js';
import { RecurringModule } from './modules/recurring-transactions/recurring.module.js';
import { ProfilesModule } from './modules/profiles/profiles.module.js';
import { ReportsModule } from './modules/reports/reports.module.js';
import { FamiliesModule } from './modules/families/families.module.js';
import { MonthlySheetModule } from './modules/monthly-sheet/monthly-sheet.module.js';
import { StatementImportsModule } from './modules/statement-imports/statement-imports.module.js';
import { AiModule } from './modules/ai/ai.module.js';
import { ExportsModule } from './modules/exports/exports.module.js';
import { NotificationsModule } from './modules/notifications/notifications.module.js';

@Module({
  imports: [
    ConfigModule.forRoot({ isGlobal: true, validate: validateEnvironment }),
    ThrottlerModule.forRootAsync({
      inject: [ConfigService],
      useFactory: (config: ConfigService) => [
        {
          ttl: config.getOrThrow<number>('RATE_LIMIT_TTL_SECONDS') * 1000,
          limit: config.getOrThrow<number>('RATE_LIMIT_MAX_REQUESTS'),
        },
      ],
    }),
    ScheduleModule.forRoot(),
    DatabaseModule,
    HealthModule,
    AccountsModule,
    CategoriesModule,
    TransactionsModule,
    DashboardModule,
    BudgetsModule,
    GoalsModule,
    CreditCardsModule,
    RecurringModule,
    ProfilesModule,
    ReportsModule,
    ExportsModule,
    NotificationsModule,
    FamiliesModule,
    AiModule,
    MonthlySheetModule,
    StatementImportsModule,
  ],
  providers: [{ provide: APP_GUARD, useClass: ThrottlerGuard }],
})
export class AppModule {}
