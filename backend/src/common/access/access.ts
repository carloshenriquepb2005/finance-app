import type { Prisma } from '../../generated/prisma/client.js';

/**
 * `mine`: only the caller's own rows.
 * `family`: only accounts and cards shared inside the caller's family (the
 * ones the caller shared and the ones shared with the caller). Personal rows
 * never appear here, not even for family admins.
 */
export type ViewScope = 'mine' | 'family';
/** `any`: the caller's own rows plus what was shared with them (detail reads). */
export type AccessView = ViewScope | 'any';

export type ReadAccess = {
  /** Owners whose rows are fully visible to the caller. */
  userIds: string[];
  /** Accounts and cards of family members shared with or by the caller. */
  accountIds: string[];
  cardIds: string[];
};

type AccessClient = Pick<
  Prisma.TransactionClient,
  'familyMember' | 'resourceShare'
>;

/**
 * Single source of truth for who may READ what. `userId` must come from the
 * validated bearer token. Writes on someone else's account or card go
 * through `resourceOwner` below and nowhere else.
 */
export async function readAccess(
  db: AccessClient,
  userId: string,
  view: AccessView = 'any',
): Promise<ReadAccess> {
  const own: ReadAccess = { userIds: [userId], accountIds: [], cardIds: [] };
  if (view === 'mine') return own;
  const shared: ReadAccess = { userIds: [], accountIds: [], cardIds: [] };
  const target = view === 'family' ? shared : own;
  const me = await db.familyMember.findUnique({
    where: { userId },
    select: {
      familyId: true,
      family: { select: { members: { select: { userId: true } } } },
      shares: {
        select: {
          account: { select: { id: true, userId: true } },
          creditCard: { select: { id: true, userId: true } },
        },
      },
    },
  });
  if (!me) return target;
  const family = new Set(me.family.members.map((member) => member.userId));
  for (const { account, creditCard } of me.shares) {
    // A share only counts while its owner is still in the same family.
    if (account && family.has(account.userId))
      target.accountIds.push(account.id);
    if (creditCard && family.has(creditCard.userId))
      target.cardIds.push(creditCard.id);
  }
  if (view === 'family') {
    // What the caller shared with the family is family money too.
    const outgoing = await db.resourceShare.findMany({
      where: {
        member: { familyId: me.familyId },
        OR: [{ account: { userId } }, { creditCard: { userId } }],
      },
      select: { accountId: true, creditCardId: true },
    });
    for (const share of outgoing) {
      if (share.accountId) target.accountIds.push(share.accountId);
      if (share.creditCardId) target.cardIds.push(share.creditCardId);
    }
    target.accountIds = [...new Set(target.accountIds)];
    target.cardIds = [...new Set(target.cardIds)];
  }
  return target;
}

type WriteClient = Pick<
  Prisma.TransactionClient,
  'account' | 'creditCard' | 'resourceShare'
>;

/**
 * Single source of truth for posting on an account or card: the caller's
 * own, or one a family member shared with the caller while both are still in
 * the same family. Returns the owner's id (rows are stored under the owner,
 * who pays) or null when the caller may not post there.
 */
export async function resourceOwner(
  db: WriteClient,
  userId: string,
  target: { accountId: string } | { creditCardId: string },
): Promise<string | null> {
  const resource =
    'accountId' in target
      ? await db.account.findFirst({
          where: { id: target.accountId, active: true },
          select: { userId: true },
        })
      : await db.creditCard.findFirst({
          where: { id: target.creditCardId, active: true },
          select: { userId: true },
        });
  if (!resource) return null;
  if (resource.userId === userId) return userId;
  const share = await db.resourceShare.findFirst({
    where: {
      ...('accountId' in target
        ? { accountId: target.accountId }
        : { creditCardId: target.creditCardId }),
      member: {
        userId,
        family: { members: { some: { userId: resource.userId } } },
      },
    },
    select: { id: true },
  });
  return share ? resource.userId : null;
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
