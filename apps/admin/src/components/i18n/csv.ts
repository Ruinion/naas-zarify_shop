/**
 * The CSV a translator works in, written and read by hand.
 *
 * No dependency for this: the admin app has none today, and the whole job is
 * quoting rules. What it must survive is real catalogue text — product names
 * with commas, descriptions with quotes and line breaks, and a round trip
 * through Excel, which is where a naive `split(',')` loses half a catalogue.
 */

/** Rows keyed by column name, as they go in and come back out. */
export type CsvRow = Record<string, string>;

export function toCsv(columns: string[], rows: CsvRow[]): string {
  const lines = [columns.map(escapeCell).join(',')];
  for (const row of rows) {
    lines.push(columns.map((column) => escapeCell(row[column] ?? '')).join(','));
  }

  // BOM and CRLF are both for Excel: without the BOM it reads UTF-8 as the
  // local codepage and turns Cyrillic and Persian into mojibake.
  return `﻿${lines.join('\r\n')}\r\n`;
}

function escapeCell(value: string): string {
  return /["\r\n,]/.test(value) ? `"${value.replace(/"/g, '""')}"` : value;
}

/**
 * Splits CSV text into raw cells: quoted fields may contain commas, newlines
 * and `""`-escaped quotes, and lines may end CRLF, LF or CR.
 */
export function parseCsvMatrix(text: string): string[][] {
  const input = text.charCodeAt(0) === 0xfeff ? text.slice(1) : text;
  const matrix: string[][] = [];
  let row: string[] = [];
  let cell = '';
  let quoted = false;

  const endCell = () => { row.push(cell); cell = ''; };
  const endRow = () => { endCell(); matrix.push(row); row = []; };

  for (let i = 0; i < input.length; i += 1) {
    const char = input[i];

    if (quoted) {
      if (char !== '"') { cell += char; continue; }
      // A doubled quote is one literal quote; a single one closes the field.
      if (input[i + 1] === '"') { cell += '"'; i += 1; } else { quoted = false; }
      continue;
    }

    // Only a quote at the very start of a field opens one, so an unquoted
    // inch mark — `12" pipe` — stays literal instead of swallowing the row.
    if (char === '"' && cell === '') { quoted = true; continue; }
    if (char === ',') { endCell(); continue; }
    if (char === '\r') {
      if (input[i + 1] === '\n') i += 1;
      endRow();
      continue;
    }
    if (char === '\n') { endRow(); continue; }
    cell += char;
  }

  if (cell !== '' || row.length > 0) endRow();
  return matrix;
}

export interface ParsedCsv {
  columns: string[];
  rows: CsvRow[];
}

/**
 * Reads a CSV into named rows. The first non-empty line is the header; blank
 * lines are dropped, because a spreadsheet export usually ends with some.
 */
export function parseCsv(text: string): ParsedCsv {
  const matrix = parseCsvMatrix(text).filter(
    (row) => !(row.length === 1 && row[0].trim() === ''),
  );
  if (matrix.length === 0) return { columns: [], rows: [] };

  const columns = matrix[0].map((column) => column.trim());
  const rows = matrix.slice(1).map((cells) =>
    Object.fromEntries(columns.map((column, i) => [column, cells[i] ?? ''])),
  );

  return { columns, rows };
}
