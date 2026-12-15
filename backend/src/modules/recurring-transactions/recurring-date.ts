import { Frequency } from '../../generated/prisma/enums.js';

export function nextRecurringDate(
  current: Date,
  frequency: Frequency,
  interval: number,
) {
  const next = new Date(current);
  if (frequency === Frequency.WEEKLY)
    next.setUTCDate(next.getUTCDate() + 7 * interval);
  else if (frequency === Frequency.MONTHLY) {
    const day = next.getUTCDate();
    next.setUTCDate(1);
    next.setUTCMonth(next.getUTCMonth() + interval);
    const last = new Date(
      Date.UTC(next.getUTCFullYear(), next.getUTCMonth() + 1, 0),
    ).getUTCDate();
    next.setUTCDate(Math.min(day, last));
  } else if (frequency === Frequency.YEARLY)
    next.setUTCFullYear(next.getUTCFullYear() + interval);
  else next.setUTCDate(next.getUTCDate() + interval);
  return next;
}
