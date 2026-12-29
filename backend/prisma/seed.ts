import 'dotenv/config';
import { PrismaPg } from '@prisma/adapter-pg';
import { PrismaClient, Prisma } from '../src/generated/prisma/client.js';
import {
  AccountType,
  CategoryType,
  TransactionStatus,
  TransactionType,
  TransferDirection,
} from '../src/generated/prisma/enums.js';

if (process.env.NODE_ENV === 'production')
  throw new Error('Development seed is disabled in production.');
function requireEnvironment(name: 'SEED_USER_ID' | 'DATABASE_URL'): string {
  const value = process.env[name];
  if (!value)
    throw new Error(`Set ${name} before running the development seed.`);
  return value;
}
const userId = requireEnvironment('SEED_USER_ID');
const databaseUrl = requireEnvironment('DATABASE_URL');
const prisma = new PrismaClient({
  adapter: new PrismaPg({ connectionString: databaseUrl }),
});

async function seed() {
  await prisma.profile.upsert({
    where: { id: userId },
    update: {},
    create: {
      id: userId,
      name: 'Usuário Demo',
      email: `demo-${userId}@finora.local`,
    },
  });
  const account = await prisma.account.create({
    data: {
      userId,
      name: 'Conta corrente',
      type: AccountType.CHECKING,
      initialBalance: new Prisma.Decimal('3500.00'),
      currentBalance: new Prisma.Decimal('7627.60'),
      institution: 'Banco Demo',
      color: '#5B5CE2',
    },
  });
  const salary = await prisma.category.findFirstOrThrow({
    where: { userId: null, type: CategoryType.INCOME, name: 'Salário' },
  });
  const food = await prisma.category.findFirstOrThrow({
    where: { userId: null, type: CategoryType.EXPENSE, name: 'Alimentação' },
  });
  await prisma.transaction.createMany({
    data: [
      {
        userId,
        accountId: account.id,
        type: TransactionType.OPENING_BALANCE,
        transferDirection: TransferDirection.CREDIT,
        amount: account.initialBalance,
        description: 'Saldo inicial',
        transactionDate: new Date(),
        status: TransactionStatus.PAID,
        paidAt: new Date(),
      },
      {
        userId,
        accountId: account.id,
        categoryId: salary.id,
        type: TransactionType.INCOME,
        amount: new Prisma.Decimal('4200.00'),
        description: 'Salário',
        transactionDate: new Date(),
        status: TransactionStatus.PAID,
        paidAt: new Date(),
      },
      {
        userId,
        accountId: account.id,
        categoryId: food.id,
        type: TransactionType.EXPENSE,
        amount: new Prisma.Decimal('72.40'),
        description: 'Restaurante',
        transactionDate: new Date(),
        status: TransactionStatus.PAID,
        paidAt: new Date(),
      },
    ],
  });
}

void seed().finally(() => prisma.$disconnect());
