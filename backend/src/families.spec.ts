import {
  ConflictException,
  ForbiddenException,
  GoneException,
  NotFoundException,
} from '@nestjs/common';
import { readAccess, resourceOwner } from './common/access/access.js';
import { CreditCardsService } from './modules/credit-cards/credit-cards.service.js';
import { FamiliesService } from './modules/families/families.service.js';
import { TransactionsService } from './modules/transactions/transactions.service.js';

const members = [{ userId: 'mae' }, { userId: 'filho' }, { userId: 'filha' }];
const db = (
  membership: null | { role: string; shares?: object[]; outgoing?: object[] },
) => ({
  familyMember: {
    findUnique: jest.fn().mockResolvedValue(
      membership && {
        role: membership.role,
        familyId: 'f',
        family: { members },
        shares: membership.shares ?? [],
      },
    ),
  },
  resourceShare: {
    findMany: jest.fn().mockResolvedValue(membership?.outgoing ?? []),
  },
});
const run = (tx: object) =>
  jest.fn((work: (client: object) => unknown) => Promise.resolve(work(tx)));

describe('who can read what', () => {
  it('a person without a family sees only their own rows', async () => {
    await expect(readAccess(db(null) as never, 'solo')).resolves.toEqual({
      userIds: ['solo'],
      accountIds: [],
      cardIds: [],
    });
  });

  it('the family view of a person without a family is empty', async () => {
    await expect(
      readAccess(db(null) as never, 'solo', 'family'),
    ).resolves.toEqual({ userIds: [], accountIds: [], cardIds: [] });
  });

  it('an admin does not see the personal rows of other members', async () => {
    const access = await readAccess(
      db({ role: 'ADMIN' }) as never,
      'mae',
      'family',
    );
    expect(access.userIds).toEqual([]);
    expect(access).toEqual({ userIds: [], accountIds: [], cardIds: [] });
  });

  it('the family view holds only what is shared, both ways, and never personal rows', async () => {
    const shares = [
      { account: null, creditCard: { id: 'nubank', userId: 'mae' } },
    ];
    const outgoing = [{ accountId: 'conjunta', creditCardId: null }];
    const client = db({ role: 'MEMBER', shares, outgoing });
    await expect(
      readAccess(client as never, 'filho', 'family'),
    ).resolves.toEqual({
      userIds: [],
      accountIds: ['conjunta'],
      cardIds: ['nubank'],
    });
    expect(client.resourceShare.findMany).toHaveBeenCalledWith(
      expect.objectContaining({
        where: expect.objectContaining({
          member: { familyId: 'f' },
        }) as unknown,
      }),
    );
  });

  it('detail reads see their own rows plus only what was shared with them', async () => {
    const shares = [
      { account: null, creditCard: { id: 'nubank', userId: 'mae' } },
      { account: { id: 'casa', userId: 'mae' }, creditCard: null },
    ];
    await expect(
      readAccess(db({ role: 'MEMBER', shares }) as never, 'filho'),
    ).resolves.toEqual({
      userIds: ['filho'],
      accountIds: ['casa'],
      cardIds: ['nubank'],
    });
  });

  it('a member without shares does not see siblings', async () => {
    const access = await readAccess(db({ role: 'MEMBER' }) as never, 'filha');
    expect(access).toEqual({ userIds: ['filha'], accountIds: [], cardIds: [] });
  });

  it('ignores a share whose owner is no longer in the family', async () => {
    const shares = [
      { account: null, creditCard: { id: 'x', userId: 'outra-familia' } },
    ];
    const access = await readAccess(
      db({ role: 'MEMBER', shares }) as never,
      'filho',
    );
    expect(access.cardIds).toEqual([]);
  });

  it('the personal view never looks at family data', async () => {
    const client = db({ role: 'ADMIN' });
    await expect(readAccess(client as never, 'mae', 'mine')).resolves.toEqual({
      userIds: ['mae'],
      accountIds: [],
      cardIds: [],
    });
    expect(client.familyMember.findUnique).not.toHaveBeenCalled();
  });

  it('an ownerId filter is intersected with visibility, not substituted for it', async () => {
    const findMany = jest.fn().mockResolvedValue([]);
    const shares = [
      { account: null, creditCard: { id: 'nubank', userId: 'mae' } },
    ];
    const service = new TransactionsService(
      {
        ...db({ role: 'MEMBER', shares }),
        transaction: { findMany },
      } as never,
      {} as never,
      {} as never,
    );
    await service.list('filho', { scope: 'family', ownerId: 'mae' });
    expect(findMany).toHaveBeenCalledWith(
      expect.objectContaining({
        where: expect.objectContaining({
          userId: 'mae',
          AND: [
            {
              OR: [
                { userId: { in: [] } },
                { creditCardId: { in: ['nubank'] } },
              ],
            },
          ],
        }) as unknown,
      }),
    );
  });

  it('an admin cannot change rows of other members', async () => {
    const findFirst = jest.fn().mockResolvedValue(null);
    const service = new TransactionsService(
      {
        ...db({ role: 'ADMIN' }),
        transaction: { findFirst },
      } as never,
      {} as never,
      {} as never,
    );
    await expect(service.remove('mae', 'do-filho')).rejects.toBeInstanceOf(
      NotFoundException,
    );
    expect(findFirst).toHaveBeenCalledWith({
      where: {
        id: 'do-filho',
        OR: [{ userId: 'mae' }, { createdById: 'mae' }],
      },
    });
  });
});

describe('posting on a shared account or card', () => {
  const writeDb = (share: object | null, owner = 'mae') => ({
    account: { findFirst: jest.fn().mockResolvedValue({ userId: owner }) },
    creditCard: { findFirst: jest.fn().mockResolvedValue({ userId: owner }) },
    resourceShare: { findFirst: jest.fn().mockResolvedValue(share) },
  });

  it('allows the owner without looking at shares', async () => {
    const client = writeDb(null, 'filho');
    await expect(
      resourceOwner(client as never, 'filho', { accountId: 'a' }),
    ).resolves.toBe('filho');
    expect(client.resourceShare.findFirst).not.toHaveBeenCalled();
  });

  it('returns the owner when the card was shared with the caller in the same family', async () => {
    const client = writeDb({ id: 's' });
    await expect(
      resourceOwner(client as never, 'filho', { creditCardId: 'nubank' }),
    ).resolves.toBe('mae');
    expect(client.resourceShare.findFirst).toHaveBeenCalledWith({
      where: {
        creditCardId: 'nubank',
        member: {
          userId: 'filho',
          family: { members: { some: { userId: 'mae' } } },
        },
      },
      select: { id: true },
    });
  });

  it('refuses an account that was not shared with the caller', async () => {
    await expect(
      resourceOwner(writeDb(null) as never, 'filho', { accountId: 'a' }),
    ).resolves.toBeNull();
  });

  it('stores a purchase on a shared card under the owner and records the buyer', async () => {
    const tx = {
      ...writeDb({ id: 's' }),
      creditCard: {
        findFirst: jest.fn().mockResolvedValue({
          id: 'nubank',
          userId: 'mae',
          closingDay: 10,
          dueDay: 20,
        }),
      },
      category: { findFirst: jest.fn().mockResolvedValue({ id: 'cat' }) },
      creditCardInstallment: {
        create: jest.fn().mockResolvedValue({ id: 'inst' }),
      },
      creditCardInvoice: {
        findUnique: jest.fn().mockResolvedValue(null),
        upsert: jest.fn().mockResolvedValue({ id: 'inv' }),
      },
      transaction: { create: jest.fn() },
      auditEvent: { create: jest.fn() },
    };
    await new CreditCardsService({} as never).addPurchaseInTx(
      tx as never,
      'filho',
      'nubank',
      {
        categoryId: 'cat',
        description: 'Mercado',
        totalAmount: '50.00',
        installmentCount: 1,
        purchaseDate: new Date('2026-12-05T00:00:00.000Z'),
      },
    );
    expect(tx.creditCardInstallment.create).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({ createdById: 'filho' }) as unknown,
      }),
    );
    expect(tx.transaction.create).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({
          userId: 'mae',
          createdById: 'filho',
        }) as unknown,
      }),
    );
  });

  it('refuses a purchase on a card that is not shared with the caller', async () => {
    const tx = { ...writeDb(null), category: { findFirst: jest.fn() } };
    await expect(
      new CreditCardsService({} as never).addPurchaseInTx(
        tx as never,
        'filho',
        'nubank',
        {
          categoryId: 'cat',
          description: 'Mercado',
          totalAmount: '50.00',
          installmentCount: 1,
          purchaseDate: new Date('2026-12-05T00:00:00.000Z'),
        },
      ),
    ).rejects.toBeInstanceOf(NotFoundException);
  });
});

describe('family management', () => {
  it('rejects an invite that is expired, revoked or already used', async () => {
    const tx = {
      familyMember: {
        findUnique: jest.fn().mockResolvedValue(null),
        create: jest.fn(),
      },
      familyInvite: { updateMany: jest.fn().mockResolvedValue({ count: 0 }) },
    };
    const service = new FamiliesService({ $transaction: run(tx) } as never);
    await expect(
      service.acceptInvite('filho', 'token-ja-usado-123'),
    ).rejects.toBeInstanceOf(GoneException);
    expect(tx.familyMember.create).not.toHaveBeenCalled();
  });

  it('does not let someone be in two families', async () => {
    const tx = {
      familyMember: { findUnique: jest.fn().mockResolvedValue({ id: 'm' }) },
      familyInvite: { updateMany: jest.fn() },
    };
    const service = new FamiliesService({ $transaction: run(tx) } as never);
    await expect(
      service.acceptInvite('filho', 'token-valido-12345'),
    ).rejects.toBeInstanceOf(ConflictException);
    expect(tx.familyInvite.updateMany).not.toHaveBeenCalled();
  });

  it('only admins can create invites', async () => {
    const service = new FamiliesService({
      familyMember: {
        findUnique: jest.fn().mockResolvedValue({ role: 'MEMBER' }),
      },
    } as never);
    await expect(service.createInvite('filho')).rejects.toBeInstanceOf(
      ForbiddenException,
    );
  });

  it('stores only a hash of the invite token', async () => {
    const create = jest
      .fn()
      .mockResolvedValue({ id: 'i', expiresAt: new Date() });
    const service = new FamiliesService({
      familyMember: {
        findUnique: jest
          .fn()
          .mockResolvedValue({ role: 'ADMIN', familyId: 'f' }),
      },
      familyInvite: { create },
    } as never);
    const { token } = await service.createInvite('mae');
    expect(JSON.stringify(create.mock.calls)).not.toContain(token);
  });

  it('does not let the last admin leave while others remain', async () => {
    const tx = {
      familyMember: {
        findUnique: jest
          .fn()
          .mockResolvedValue({ id: 'm', role: 'ADMIN', familyId: 'f' }),
        count: jest.fn().mockResolvedValueOnce(3).mockResolvedValueOnce(1),
        delete: jest.fn(),
      },
      family: { update: jest.fn() },
    };
    const service = new FamiliesService({ $transaction: run(tx) } as never);
    await expect(service.leave('mae')).rejects.toBeInstanceOf(
      ConflictException,
    );
    expect(tx.familyMember.delete).not.toHaveBeenCalled();
  });

  it('cannot share a card that belongs to someone else', async () => {
    const tx = {
      familyMember: {
        findUnique: jest.fn().mockResolvedValue({ id: 'm', familyId: 'f' }),
      },
      family: { update: jest.fn() },
      creditCard: { findFirst: jest.fn().mockResolvedValue(null) },
      resourceShare: { deleteMany: jest.fn() },
    };
    const service = new FamiliesService({ $transaction: run(tx) } as never);
    await expect(
      service.setShares('filho', { creditCardId: 'da-mae', memberIds: [] }),
    ).rejects.toBeInstanceOf(NotFoundException);
    expect(tx.resourceShare.deleteMany).not.toHaveBeenCalled();
  });
});
