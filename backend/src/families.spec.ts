import {
  ConflictException,
  ForbiddenException,
  GoneException,
  NotFoundException,
} from '@nestjs/common';
import { readAccess } from './common/access/access.js';
import { FamiliesService } from './modules/families/families.service.js';
import { TransactionsService } from './modules/transactions/transactions.service.js';

const members = [{ userId: 'mae' }, { userId: 'filho' }, { userId: 'filha' }];
const db = (membership: null | { role: string; shares?: object[] }) => ({
  familyMember: {
    findUnique: jest.fn().mockResolvedValue(
      membership && {
        role: membership.role,
        family: { members },
        shares: membership.shares ?? [],
      },
    ),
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

  it('an admin sees every member of their family', async () => {
    const access = await readAccess(db({ role: 'ADMIN' }) as never, 'mae');
    expect(access.userIds).toEqual(['mae', 'filho', 'filha']);
  });

  it('a member sees their own rows plus only what was shared with them', async () => {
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
    const service = new TransactionsService({
      ...db({ role: 'MEMBER' }),
      transaction: { findMany },
    } as never);
    await service.list('filho', { scope: 'family', ownerId: 'mae' });
    expect(findMany).toHaveBeenCalledWith(
      expect.objectContaining({
        where: expect.objectContaining({
          userId: 'mae',
          AND: [{ OR: [{ userId: { in: ['filho'] } }] }],
        }) as unknown,
      }),
    );
  });

  it('writes stay owner-only even for an admin', async () => {
    const findFirst = jest.fn().mockResolvedValue(null);
    const service = new TransactionsService({
      ...db({ role: 'ADMIN' }),
      transaction: { findFirst },
    } as never);
    await expect(service.remove('mae', 'do-filho')).rejects.toBeInstanceOf(
      NotFoundException,
    );
    expect(findFirst).toHaveBeenCalledWith({
      where: { id: 'do-filho', userId: 'mae' },
    });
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
