import { parseAmount, parseDate, toDirectional } from './amount.js';
import {
  StatementParseError,
  type ParsedLine,
  type ParsedStatement,
} from './types.js';

const tag = (block: string, name: string) => {
  const match = new RegExp(`<${name}>([^<\\r\\n]*)`, 'i').exec(block);
  return match ? match[1].trim() : undefined;
};

/** OFX 1.x (SGML, tags often unclosed) and 2.x (XML). */
export function parseOfx(text: string): ParsedStatement {
  const start = text.search(/<OFX>/i);
  if (start < 0) throw new StatementParseError('Arquivo OFX inválido.');
  const body = text.slice(start);
  const lines: ParsedLine[] = [];
  const blocks = body.split(/<STMTTRN>/i).slice(1);
  for (const raw of blocks) {
    const block = raw.split(/<\/STMTTRN>/i)[0];
    const date = parseDate(tag(block, 'DTPOSTED') ?? '');
    const value = parseAmount(tag(block, 'TRNAMT') ?? '');
    if (!date || !value) continue;
    const directional = toDirectional(value);
    if (!directional) continue;
    const description =
      [tag(block, 'MEMO'), tag(block, 'NAME')].find((part) => part) ??
      'Lançamento';
    lines.push({
      date,
      amount: directional.amount,
      direction: directional.direction,
      description: decodeEntities(description).slice(0, 160),
      externalId: tag(block, 'FITID') || undefined,
    });
  }
  const ledger = /<LEDGERBAL>[\s\S]*?<BALAMT>([^<\r\n]*)/i.exec(body);
  const balance = ledger ? parseAmount(ledger[1]) : null;
  return { lines, balance: balance?.toFixed(4) };
}

function decodeEntities(value: string) {
  return value
    .replace(/&amp;/gi, '&')
    .replace(/&lt;/gi, '<')
    .replace(/&gt;/gi, '>')
    .replace(/&quot;/gi, '"')
    .replace(/&#39;|&apos;/gi, "'")
    .replace(/\s+/g, ' ')
    .trim();
}
