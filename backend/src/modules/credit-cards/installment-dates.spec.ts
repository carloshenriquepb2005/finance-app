import { addBillingMonths, splitInstallments } from './installment-dates.js';

describe('installment schedule', () => {
  it('crosses December into January and handles leap years', () => {
    expect(
      addBillingMonths(new Date('2027-12-20T00:00:00Z'), 12, 0)
        .toISOString()
        .slice(0, 10),
    ).toBe('2028-01-01');
    expect(
      addBillingMonths(new Date('2028-02-10T00:00:00Z'), 12, 1)
        .toISOString()
        .slice(0, 10),
    ).toBe('2028-03-01');
  });
  it('assigns rounding remainder deterministically without losing cents', () => {
    const values = splitInstallments(10_00n, 3);
    expect(values).toEqual([334n, 333n, 333n]);
    expect(values.reduce((sum, value) => sum + value, 0n)).toBe(10_00n);
  });
});
