import {
  BadRequestException,
  UnprocessableEntityException,
} from '@nestjs/common';
import type { AiService } from '../ai/ai.service.js';
import { parseAmount, parseDate } from './parsers/amount.js';
import { parseCsv } from './parsers/csv.js';
import { parseOfx } from './parsers/ofx.js';
import {
  StatementParseError,
  type ParsedLine,
  type ParsedStatement,
} from './parsers/types.js';

export type StatementKind = 'OFX' | 'CSV' | 'PDF';

export function detectFormat(fileName: string, buffer: Buffer): StatementKind {
  if (buffer.subarray(0, 5).toString('latin1') === '%PDF-') return 'PDF';
  const head = buffer.subarray(0, 4000).toString('latin1');
  if (/OFXHEADER|<OFX/i.test(head)) return 'OFX';
  if (/[.](csv|txt)$/i.test(fileName)) return 'CSV';
  throw new BadRequestException(
    'Formato não reconhecido. Envie um arquivo OFX, CSV ou PDF do extrato.',
  );
}

/** UTF-8 when valid, otherwise Windows-1252 (common in Brazilian OFX/CSV). */
export function decodeText(buffer: Buffer): string {
  try {
    return new TextDecoder('utf-8', { fatal: true }).decode(buffer);
  } catch {
    return new TextDecoder('windows-1252').decode(buffer);
  }
}

export async function readStatement(
  kind: StatementKind,
  buffer: Buffer,
  ai: AiService,
): Promise<ParsedStatement> {
  try {
    if (kind === 'OFX') return parseOfx(decodeText(buffer));
    if (kind === 'CSV') return parseCsv(decodeText(buffer));
    return await readPdf(buffer, ai);
  } catch (error) {
    if (error instanceof StatementParseError)
      throw new UnprocessableEntityException(error.message);
    throw error;
  }
}

async function readPdf(
  buffer: Buffer,
  ai: AiService,
): Promise<ParsedStatement> {
  let text: string;
  try {
    // Loaded lazily: unpdf is ESM-only and only PDFs need it.
    const { extractText, getDocumentProxy } = await import('unpdf');
    const pdf = await getDocumentProxy(new Uint8Array(buffer));
    if (pdf.numPages > 10)
      throw new UnprocessableEntityException(
        'O PDF tem mais de 10 páginas. Envie um período menor ou um arquivo OFX/CSV.',
      );
    text = (await extractText(pdf, { mergePages: true })).text;
  } catch (error) {
    if (error instanceof UnprocessableEntityException) throw error;
    throw new UnprocessableEntityException('Não consegui abrir este PDF.');
  }
  if (text.replace(/\s/g, '').length < 80)
    throw new UnprocessableEntityException(
      'Este PDF parece ser uma imagem e não consegui ler. Tente baixar o extrato em OFX ou CSV.',
    );
  const lines: ParsedLine[] = [];
  for (const item of await ai.extractStatementLines(text)) {
    const date = parseDate(item.date);
    const value = parseAmount(item.amount);
    if (!date || !value || value.isZero()) continue;
    const description = item.description
      .replace(/\s+/g, ' ')
      .trim()
      .slice(0, 160);
    lines.push({
      date,
      amount: value.abs().toFixed(2),
      direction: item.direction,
      description: description || 'Lançamento',
    });
  }
  return { lines };
}
