import { brazilianDay } from './calendar-date.js';

describe('brazilianDay', () => {
  it('keeps the evening of the 31st in the same day and month', () => {
    // 22h on 31/12 in São Paulo is already 01/01 in UTC.
    expect(brazilianDay(new Date('2027-01-01T01:00:00.000Z'))).toEqual(
      new Date('2026-12-31T00:00:00.000Z'),
    );
    expect(brazilianDay(new Date('2026-12-31T15:00:00.000Z'))).toEqual(
      new Date('2026-12-31T00:00:00.000Z'),
    );
  });
});
