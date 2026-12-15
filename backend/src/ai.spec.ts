import {
  ServiceUnavailableException,
  UnprocessableEntityException,
} from '@nestjs/common';
import { AiService } from './modules/ai/ai.service.js';
import { maskSensitive } from './modules/ai/text.js';

describe('AI drafts', () => {
  const write = jest.fn();
  const prisma = (rules: object[] = []) => ({
    category: {
      findMany: jest.fn().mockResolvedValue([
        { id: 'saude', name: 'Saúde', type: 'EXPENSE' },
        { id: 'compras', name: 'Compras', type: 'EXPENSE' },
        { id: 'salario', name: 'Salário', type: 'INCOME' },
      ]),
    },
    account: {
      findMany: jest.fn().mockResolvedValue([{ id: 'conta', name: 'Itaú' }]),
    },
    creditCard: {
      findMany: jest.fn().mockResolvedValue([{ id: 'nu', name: 'Nubank' }]),
    },
    categoryRule: { findMany: jest.fn().mockResolvedValue(rules) },
    transaction: { create: write },
  });
  const config = (key?: string) => ({
    get: (name: string) => (name === 'GROQ_API_KEY' ? key : undefined),
  });
  const service = (rules: object[] = []) =>
    new AiService(prisma(rules) as never, config('test-key') as never);
  const item = {
    type: 'EXPENSE',
    amount: '80.00',
    description: 'Farmácia',
    date: '2026-12-15',
    category: 'c1',
    account: null,
    card: 'k1',
    installments: 3,
  };
  const reply = (content: string) =>
    jest
      .spyOn(globalThis, 'fetch')
      .mockResolvedValue(
        new Response(JSON.stringify({ choices: [{ message: { content } }] })),
      );
  const answer = (...items: object[]) => reply(JSON.stringify({ items }));
  const parse = (s = service()) =>
    s.parse('user-1', 'gastei 80 na farmácia', '2026-12-15');

  afterEach(() => jest.restoreAllMocks());

  it("maps model references to the caller's own ids and saves nothing", async () => {
    answer(item);
    await expect(parse()).resolves.toEqual({
      items: [
        {
          type: 'EXPENSE',
          amount: '80.00',
          description: 'Farmácia',
          date: '2026-12-15',
          categoryId: 'saude',
          accountId: null,
          creditCardId: 'nu',
          installments: 3,
        },
      ],
    });
    expect(write).not.toHaveBeenCalled();
  });

  it('drops references that do not exist', async () => {
    answer({ ...item, category: 'c99', card: 'uuid-de-outra-pessoa' });
    const { items } = await parse();
    expect(items[0]).toMatchObject({
      categoryId: null,
      creditCardId: null,
      accountId: 'conta',
      installments: 1,
    });
  });

  it('refuses a category of the wrong type and a card on income', async () => {
    answer({ ...item, type: 'INCOME' });
    const { items } = await parse();
    expect(items[0]).toMatchObject({ categoryId: null, creditCardId: null });
  });

  it('prefers a category the user taught over the model suggestion', async () => {
    answer(item);
    const { items } = await parse(
      service([{ keyword: 'farmacia', categoryId: 'compras' }]),
    );
    expect(items[0].categoryId).toBe('compras');
  });

  it.each(['-80', '0', '0.00', 'oitenta', '80,00', '1e9'])(
    'discards the invalid amount %s',
    async (amount) => {
      answer({ ...item, amount });
      await expect(parse()).rejects.toBeInstanceOf(
        UnprocessableEntityException,
      );
    },
  );

  it('falls back to today for an impossible date and caps installments', async () => {
    answer({ ...item, date: '2026-02-31', installments: 999 });
    const { items } = await parse();
    expect(items[0]).toMatchObject({ date: '2026-12-15', installments: 48 });
  });

  it.each(['not json', '{"items":"x"}', '{}'])(
    'turns a malformed model answer (%s) into a friendly error',
    async (content) => {
      reply(content);
      await expect(parse()).rejects.toBeInstanceOf(ServiceUnavailableException);
    },
  );

  it('turns a rate limit into a friendly error', async () => {
    jest
      .spyOn(globalThis, 'fetch')
      .mockResolvedValue(new Response('', { status: 429 }));
    await expect(parse()).rejects.toBeInstanceOf(ServiceUnavailableException);
  });

  it('does not call the provider without a key', async () => {
    const spy = jest.spyOn(globalThis, 'fetch');
    await expect(
      parse(new AiService(prisma() as never, config() as never)),
    ).rejects.toBeInstanceOf(ServiceUnavailableException);
    expect(spy).not.toHaveBeenCalled();
  });

  it('masks documents, long numbers and e-mails', () => {
    const masked = maskSensitive(
      'pix de 50 para 123.456.789-09 cartão 5502 0912 3456 7890 ana@x.com',
    );
    expect(masked).toContain('50');
    expect(masked).not.toMatch(/123\.456|5502|7890|ana@/);
  });
});
