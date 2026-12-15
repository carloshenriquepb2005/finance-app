export type Transaction = {
  id: string;
  description: string;
  amount: string;
  type: "INCOME" | "EXPENSE" | "TRANSFER";
  transactionDate: string;
  status?: "PAID" | "PENDING" | "CANCELLED";
  notes?: string | null;
  category?: { name: string; icon: string; color: string } | null;
  account?: { name: string; color?: string } | null;
  creditCard?: { name: string; color?: string } | null;
  userId?: string;
  user?: { id: string; name: string };
};

export type DashboardSummary = {
  totalBalance: string;
  monthIncome: string;
  monthExpenses: string;
  monthNet: string;
  recentTransactions: Transaction[];
  upcomingBills: Transaction[];
  categoryBreakdown: {
    categoryId: string;
    name: string;
    color: string;
    icon: string;
    amount: string;
    percentage: number;
  }[];
  cashFlow: { month: string; income: string; expenses: string }[];
  budgetAlerts: {
    id: string;
    category: string;
    color: string;
    limit: string;
    spent: string;
    percentage: number;
    state: string;
  }[];
};

export type Profile = {
  id: string;
  name: string;
  email: string;
  avatarUrl?: string | null;
  plan: "FREE" | "PREMIUM";
};

export type Budget = {
  id: string;
  limit: string;
  spent: string;
  percentage: number;
  state: "NORMAL" | "ATTENTION" | "NEAR_LIMIT" | "EXCEEDED";
  category: { name: string; color: string; icon: string };
};

export type FinancialGoal = {
  id: string;
  name: string;
  targetAmount: string;
  currentAmount: string;
  icon: string;
  color: string;
  status: "ACTIVE" | "COMPLETED" | "PAUSED" | "CANCELLED";
};

export type NotificationPreferences = {
  enabled: boolean;
  bills: boolean;
  budgets: boolean;
  goals: boolean;
  subscriptions: boolean;
  preferredHour: number;
};
