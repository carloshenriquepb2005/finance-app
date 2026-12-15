export const PlanLimits = {
  FREE: {
    accounts: 2,
    creditCards: 1,
    monthlyTransactions: 100,
    budgets: 3,
    goals: 1,
  },
  PREMIUM: {
    accounts: Infinity,
    creditCards: Infinity,
    monthlyTransactions: Infinity,
    budgets: Infinity,
    goals: Infinity,
  },
} as const;
