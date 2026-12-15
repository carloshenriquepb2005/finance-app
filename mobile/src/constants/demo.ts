import type {
  Budget,
  DashboardSummary,
  FinancialGoal,
  Profile,
} from "../types/api";

export const demoProfile: Profile = {
  id: "00000000-0000-4000-8000-000000000001",
  name: "Usuário de demonstração",
  email: "demo@finora.app",
  plan: "FREE",
};

export const demoBudgets: Budget[] = [
  {
    id: "00000000-0000-4000-8000-000000000011",
    limit: "1600",
    spent: "1347.20",
    percentage: 84,
    state: "ATTENTION",
    category: {
      name: "Alimentação",
      color: "#E78348",
      icon: "restaurant-outline",
    },
  },
];

export const demoGoals: FinancialGoal[] = [
  {
    id: "00000000-0000-4000-8000-000000000021",
    name: "Reserva de emergência",
    targetAmount: "15000",
    currentAmount: "8500",
    icon: "shield-checkmark-outline",
    color: "#5B5CE2",
    status: "ACTIVE",
  },
];

export const demoDashboard: DashboardSummary = {
  totalBalance: "8420.50",
  monthIncome: "6500.00",
  monthExpenses: "4210.00",
  monthNet: "2290.00",
  recentTransactions: [
    {
      id: "1",
      description: "Restaurante",
      amount: "72.00",
      type: "EXPENSE",
      transactionDate: "2026-09-08",
      account: { name: "Nubank" },
      category: {
        name: "Alimentação",
        icon: "restaurant-outline",
        color: "#E78348",
      },
    },
    {
      id: "2",
      description: "Salário",
      amount: "4200.00",
      type: "INCOME",
      transactionDate: "2026-09-07",
      account: { name: "Nubank" },
      category: {
        name: "Salário",
        icon: "briefcase-outline",
        color: "#16A36A",
      },
    },
    {
      id: "3",
      description: "Uber",
      amount: "31.40",
      type: "EXPENSE",
      transactionDate: "2026-09-06",
      account: { name: "Nubank" },
      category: { name: "Transporte", icon: "car-outline", color: "#5B5CE2" },
    },
  ],
  upcomingBills: [],
  categoryBreakdown: [
    {
      categoryId: "1",
      name: "Alimentação",
      color: "#E78348",
      icon: "restaurant-outline",
      amount: "1347.20",
      percentage: 32,
    },
    {
      categoryId: "2",
      name: "Moradia",
      color: "#5B5CE2",
      icon: "home-outline",
      amount: "1094.60",
      percentage: 26,
    },
    {
      categoryId: "3",
      name: "Transporte",
      color: "#16A36A",
      icon: "car-outline",
      amount: "589.40",
      percentage: 14,
    },
  ],
  cashFlow: [
    { month: "2026-04", income: "5200", expenses: "4100" },
    { month: "2026-05", income: "5800", expenses: "3900" },
    { month: "2026-06", income: "5700", expenses: "4600" },
    { month: "2026-07", income: "6100", expenses: "4300" },
    { month: "2026-08", income: "6200", expenses: "4450" },
    { month: "2026-09", income: "6500", expenses: "4210" },
  ],
  budgetAlerts: [
    {
      id: "1",
      category: "Alimentação",
      color: "#E78348",
      limit: "1600",
      spent: "1347.20",
      percentage: 84,
      state: "ATTENTION",
    },
  ],
};
