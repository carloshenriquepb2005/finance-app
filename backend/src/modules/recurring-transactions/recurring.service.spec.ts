import { Frequency } from '../../generated/prisma/enums.js';
import { nextRecurringDate } from './recurring-date.js';
describe('nextRecurringDate', () => {
  it('clamps January 31 in a leap year', () => {
    expect(
      nextRecurringDate(new Date('2028-01-31T00:00:00Z'), Frequency.MONTHLY, 1)
        .toISOString()
        .slice(0, 10),
    ).toBe('2028-02-29');
  });
  it('crosses year boundaries', () => {
    expect(
      nextRecurringDate(new Date('2027-12-15T00:00:00Z'), Frequency.MONTHLY, 1)
        .toISOString()
        .slice(0, 10),
    ).toBe('2028-01-15');
  });
});
