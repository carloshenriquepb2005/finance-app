import { Transform } from 'class-transformer';
import { registerDecorator, type ValidationOptions } from 'class-validator';

const pattern = /^\d{4}-\d{2}-\d{2}$/;

/** Parses "YYYY-MM-DD" to a UTC-midnight Date; impossible dates stay strings. */
export function parseCalendarDate(value: unknown): unknown {
  if (value instanceof Date) return value;
  if (typeof value !== 'string' || !pattern.test(value)) return value;
  const date = new Date(`${value}T00:00:00.000Z`);
  return !Number.isNaN(date.getTime()) &&
    date.toISOString().slice(0, 10) === value
    ? date
    : value;
}

/**
 * Accepts only real calendar dates sent as "YYYY-MM-DD" (31/02 is rejected
 * instead of rolling over to March) and exposes them as UTC-midnight Dates.
 */
export function CalendarDate(options?: ValidationOptions): PropertyDecorator {
  return (target, propertyKey) => {
    Transform(({ value }) => parseCalendarDate(value))(target, propertyKey);
    registerDecorator({
      name: 'isCalendarDate',
      target: target.constructor,
      propertyName: propertyKey as string,
      options: { message: 'Informe uma data válida (AAAA-MM-DD).', ...options },
      validator: {
        validate: (value: unknown) =>
          value instanceof Date && !Number.isNaN(value.getTime()),
      },
    });
  };
}

/**
 * Calendar day in São Paulo, as the UTC midnight used by date columns: in the
 * evening UTC is already tomorrow (and, on the 31st, already next month).
 */
export function brazilianDay(moment: Date = new Date()) {
  const day = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'America/Sao_Paulo',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(moment);
  return new Date(`${day}T00:00:00.000Z`);
}
