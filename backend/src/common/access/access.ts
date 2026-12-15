import type { Prisma } from '../../generated/prisma/client.js';
import { FamilyRole } from '../../generated/prisma/enums.js';

/** `mine`: only the caller's rows. `family`: everything the caller may read. */
export type ViewScope = 'mine' | 'family';

export type ReadAccess = {
  /** Owners whose rows are fully visible to the caller. */
  userIds: string[];
  /** Accounts and cards of other members explicitly shared with the caller. */
  accountIds: string[];
  cardIds: string[];
};

type AccessClient = Pick<Prisma.TransactionClient, 'familyMember'>;

/**
 * Single source of truth for who may READ what. Writes never use this:
 * editing and deleting stay restricted to the owner (`where: { userId }`).
 * `userId` must come from the validated bearer token.
 */
export async function readAccess(
  db: AccessClient,
  userId: string,
  view: ViewScope = 'family',
): Promise<ReadAccess> {
  const own: ReadAccess = { userIds: [userId], accountIds: [], cardIds: [] };
  if (view !== 'family') return own;
  const me = await db.familyMember.findUnique({
    where: { userId },
    select: {
      role: true,
      family: { select: { members: { select: { userId: true } } } },
      shares: {
        select: {
          account: { select: { id: true, userId: true } },
          creditCard: { select: { id: true, userId: true } },
        },
      },
    },
  });
  if (!me) return own;
  const family = new Set(me.family.members.map((member) => member.userId));
  if (me.role === FamilyRole.ADMIN)
    return { userIds: [...family], accountIds: [], cardIds: [] };
  for (const { account, creditCard } of me.shares) {
    // A share only counts while its owner is still in the same family.
    if (account && family.has(account.userId)) own.accountIds.push(account.id);
    if (creditCard && family.has(creditCard.userId))
      own.cardIds.push(creditCard.id);
  }
  return own;
}

export function transactionAccessWhere(
  access: ReadAccess,
): Prisma.TransactionWhereInput {
  const or: Prisma.TransactionWhereInput[] = [
    { userId: { in: access.userIds } },
  ];
  if (access.accountIds.length)
    or.push({ accountId: { in: access.accountIds } });
  if (access.cardIds.length) or.push({ creditCardId: { in: access.cardIds } });
  return { OR: or };
}

export function accountAccessWhere(
  access: ReadAccess,
): Prisma.AccountWhereInput {
  return {
    OR: [{ userId: { in: access.userIds } }, { id: { in: access.accountIds } }],
  };
}

export function cardAccessWhere(
  access: ReadAccess,
): Prisma.CreditCardWhereInput {
  return {
    OR: [{ userId: { in: access.userIds } }, { id: { in: access.cardIds } }],
  };
}
