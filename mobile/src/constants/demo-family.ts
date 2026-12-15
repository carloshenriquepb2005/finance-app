import type { CardItem, Family } from "../services/family";

export const demoFamily: Family = {
  id: "demo-family",
  name: "Família Demo",
  role: "ADMIN",
  memberId: "m1",
  members: [
    { id: "m1", userId: "u1", name: "Ana", role: "ADMIN" },
    { id: "m2", userId: "u2", name: "Bruno", role: "MEMBER" },
    { id: "m3", userId: "u3", name: "Clara", role: "MEMBER" },
  ],
};

export const demoCards: CardItem[] = [
  {
    id: "demo-card",
    name: "Nubank",
    lastFourDigits: "4321",
    limit: "8000",
    closingDay: 3,
    dueDay: 10,
    user: { id: "u1", name: "Ana" },
  },
];

export const demoOptions = {
  accounts: [{ id: "demo-account", name: "Conta principal" }],
  categories: [
    { id: "demo-health", name: "Saúde", type: "EXPENSE" as const },
    { id: "demo-food", name: "Alimentação", type: "EXPENSE" as const },
    { id: "demo-salary", name: "Salário", type: "INCOME" as const },
  ],
};

export const demoDrafts = [
  {
    type: "EXPENSE" as const,
    amount: "80.00",
    description: "Farmácia",
    categoryId: "demo-health",
    accountId: "demo-account",
    creditCardId: null,
    installments: 1,
  },
  {
    type: "EXPENSE" as const,
    amount: "250.00",
    description: "Mercado",
    categoryId: "demo-food",
    accountId: null,
    creditCardId: "demo-card",
    installments: 3,
  },
];
