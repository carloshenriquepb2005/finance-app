import { parseAmount, parseDate, toDirectional } from './amount.js';
import {
  StatementParseError,
  type ParsedLine,
  type ParsedStatement,
} from './types.js';

const fold = (value: string) =>
  value.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase().trim();

/** Splits one CSV record honoring double quotes. */
function splitRecord(line: string, delimiter: string): string[] {
  const cells: string[] = [];
  let current = '';
  let quoted = false;
  for (let index = 0; index < line.length; index += 1) {
    const char = line[index];
    if (quoted) {
      if (char === '"' && line[index + 1] === '"') {
        current += '"';
        index += 1;
      } else if (char === '"') quoted = false;
      else current += char;
    } else if (char === '"') quoted = true;
    else if (char === delimiter) {
      cells.push(current);
      current = '';
    } else current += char;
  }
  cells.push(current);
  return cells.map((cell) => cell.trim());
}

const DATE_NAMES = ['data', 'date', 'dt'];
const TEXT_NAMES = [
  'descricao',
  'historico',
  'lancamento',
  'memo',
  'estabelecimento',
  'description',
  'detalhe',
  'titulo',
];
const AMOUNT_NAMES = ['valor', 'amount', 'montante'];
const DEBIT_NAMES = ['debito', 'saida', 'saidas'];
const CREDIT_NAMES = ['credito', 'entrada', 'entradas'];

const findColumn = (header: string[], names: string[]) =>
  header.findIndex((cell) => names.some((name) => cell.includes(name)));

export function parseCsv(text: string): ParsedStatement {
  const records = text
    .replace(/^\uFEFF/, '')
    .split(/\r?\n/)
    .filter((line) => line.trim());
  // Banks often print a few title lines before the real header.
  const delimiter = ((sample: string) =>
    (sample.match(/;/g)?.length ?? 0) >= (sample.match(/,/g)?.length ?? 0)
      ? ';'
      : ',')(records.slice(0, 20).join('\n'));
  let headerIndex = -1;
  let header: string[] = [];
  for (let index = 0; index < Math.min(records.length, 30); index += 1) {
    const cells = splitRecord(records[index], delimiter).map(fold);
    if (
      findColumn(cells, DATE_NAMES) >= 0 &&
      (findColumn(cells, AMOUNT_NAMES) >= 0 ||
        findColumn(cells, DEBIT_NAMES) >= 0 ||
        findColumn(cells, CREDIT_NAMES) >= 0)
    ) {
      headerIndex = index;
      header = cells;
      break;
    }
  }
  if (headerIndex < 0)
    throw new StatementParseError(
      'Não encontrei as colunas de data e valor neste CSV.',
    );
  const dateColumn = findColumn(header, DATE_NAMES);
  const textColumn = findColumn(header, TEXT_NAMES);
  const amountColumn = findColumn(header, AMOUNT_NAMES);
  const debitColumn = findColumn(header, DEBIT_NAMES);
  const creditColumn = findColumn(header, CREDIT_NAMES);
  const idColumn = findColumn(header, ['identificador', 'id ']);

  const lines: ParsedLine[] = [];
  for (const record of records.slice(headerIndex + 1)) {
    const cells = splitRecord(record, delimiter);
    const date = parseDate(cells[dateColumn] ?? '');
    if (!date) continue;
    let direction: 'IN' | 'OUT' | undefined;
    let amount: string | undefined;
    if (amountColumn >= 0 && (cells[amountColumn] ?? '').trim()) {
      const value = parseAmount(cells[amountColumn]);
      const directional = value ? toDirectional(value) : null;
      if (directional) ({ direction, amount } = directional);
    } else {
      const debit =
        debitColumn >= 0 ? parseAmount(cells[debitColumn] ?? '') : null;
      const credit =
        creditColumn >= 0 ? parseAmount(cells[creditColumn] ?? '') : null;
      if (debit && !debit.isZero()) {
        direction = 'OUT';
        amount = debit
          .abs()
          .toFixed(4)
          .replace(/0{1,2}$/, '');
      } else if (credit && !credit.isZero()) {
        direction = 'IN';
        amount = credit
          .abs()
          .toFixed(4)
          .replace(/0{1,2}$/, '');
      }
    }
    if (!direction || !amount) continue;
    lines.push({
      date,
      amount,
      direction,
      description:
        (textColumn >= 0
          ? cells[textColumn]
          : cells.find((c) => /[a-z]/i.test(c) && c !== cells[dateColumn])
        )
          ?.replace(/\s+/g, ' ')
          .slice(0, 160) || 'Lançamento',
      externalId: idColumn >= 0 ? cells[idColumn] || undefined : undefined,
    });
  }
  return { lines };
}
