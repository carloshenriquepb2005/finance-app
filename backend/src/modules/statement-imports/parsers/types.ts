export type ParsedLine = {
  /** YYYY-MM-DD */
  date: string;
  /** Positive decimal string with up to 4 places, e.g. "123.45". */
  amount: string;
  direction: 'IN' | 'OUT';
  description: string;
  /** Bank-provided unique id (OFX FITID), when there is one. */
  externalId?: string;
};

export type ParsedStatement = {
  lines: ParsedLine[];
  /** Closing balance printed in the statement, when available. */
  balance?: string;
};

export class StatementParseError extends Error {}
