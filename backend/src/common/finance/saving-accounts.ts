import { AccountType } from '../../generated/prisma/enums.js';

/** Accounts where money is kept, not spent: moving money in is "Guardado". */
export const SAVING_ACCOUNT_TYPES: AccountType[] = [
  AccountType.SAVINGS,
  AccountType.INVESTMENT,
];

export const isSavingAccountType = (type: string | null | undefined) =>
  (SAVING_ACCOUNT_TYPES as string[]).includes(type ?? '');
