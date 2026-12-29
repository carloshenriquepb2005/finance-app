export type Transaction = {
  id: string;
  description: string;
  amount: string;
  type: "INCOME" | "EXPENSE" | "TRANSFER" | "OPENING_BALANCE";
  /** Transfers and opening balances: did the money come in or go out? */
  transferDirection?: "CREDIT" | "DEBIT" | null;
  transferGroupId?: string | null;
  transactionDate: string;
  status?: "PAID" | "PENDING" | "CANCELLED";
  dueDate?: string | null;
  notes?: string | null;
  accountId?: string | null;
  categoryId?: string | null;
  creditCardId?: string | null;
  creditCardInvoiceId?: string | null;
  /** The card purchase this row is an installment of. */
  installmentId?: string | null;
  category?: { name: string; icon: string; color: string } | null;
  account?: { name: string; color?: string } | null;
  creditCard?: { name: string; color?: string } | null;
  userId?: string;
  /** Family member who posted it on a shared account or card. */
  createdById?: string | null;
  user?: { id: string; name: string };
};

/** One entry with everything its own screen needs. */
export type TransactionDetail = Transaction & {
  creditCardInvoice?: { status: string } | null;
  installment?: {
    id: string;
    description: string;
    totalAmount: string;
    installmentCount: number;
    purchaseDate: string;
  } | null;
  /** The other account of a transfer, when the person may see it. */
  counterpart?: { name: string } | null;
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
