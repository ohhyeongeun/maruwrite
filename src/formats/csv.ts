import type { SheetData } from '../types';

// The editor renders the entire grid and stores it locally. Reject oversized
// imports rather than truncating records or creating an unbounded grid.
export const MAX_CSV_BYTES = 1024 * 1024;
const MAX_ROWS = 1000;
const MAX_COLUMNS = 100;
const MAX_GRID_CELLS = 10000;

export function parseCsvRecords(input: string): string[][] {
  if (input.length > MAX_CSV_BYTES) throw new Error('CSV 크기가 안전 한도(1MB)를 초과했습니다.');
  const text = input.replace(/^\uFEFF/, '');
  const rows: string[][] = [];
  let row: string[] = [];
  let field = '';
  let state: 'start' | 'plain' | 'quoted' | 'closed' = 'start';
  let endedRecord = false;
  const pushField = () => {
    if (row.length >= MAX_COLUMNS) throw new Error('CSV 열 한도(100개)를 초과했습니다.');
    row.push(field);
    field = '';
    state = 'start';
  };
  const pushRow = () => {
    pushField();
    if (rows.length >= MAX_ROWS) throw new Error('CSV 행 한도(1,000개)를 초과했습니다.');
    rows.push(row);
    row = [];
  };
  const invalid = () => new Error(`CSV 따옴표 형식 오류 (레코드 ${rows.length + 1}, 열 ${row.length + 1})`);
  for (let i = 0; i < text.length; i++) {
    const ch = text[i];
    endedRecord = false;
    if (state === 'quoted') {
      if (ch === '"' && text[i + 1] === '"') { field += '"'; i++; }
      else if (ch === '"') state = 'closed';
      else field += ch;
      continue;
    }
    if (ch === ',') { pushField(); continue; }
    if (ch === '\r' || ch === '\n') {
      if (ch === '\r' && text[i + 1] === '\n') i++;
      pushRow();
      endedRecord = true;
      continue;
    }
    if (ch === '"') {
      if (state !== 'start') throw invalid();
      state = 'quoted';
      continue;
    }
    if (state === 'closed') throw invalid();
    field += ch;
    state = 'plain';
  }
  if (state === 'quoted') throw invalid();
  if (text.length && !endedRecord) pushRow();
  return rows;
}

export function parseCsv(text: string): SheetData {
  const rows = parseCsvRecords(text);
  const cols = rows.reduce((n, row) => Math.max(n, row.length), 6);
  if (Math.max(12, rows.length) * cols > MAX_GRID_CELLS) {
    throw new Error('CSV 편집 영역 한도(10,000셀)를 초과했습니다.');
  }
  // Ragged records preserve their original column positions; only pad on right.
  const cells = rows.map(row => [...row, ...Array(cols - row.length).fill('')]);
  while (cells.length < 12) cells.push(Array(cols).fill(''));
  return { name: 'Sheet1', cells, literalText: true };
}

export function exportCsv(sheet: SheetData): string {
  return sheet.cells.map(row => row.map(cell => {
    const value = cell ?? '';
    return /[",\r\n]/.test(value) ? `"${value.replace(/"/g, '""')}"` : value;
  }).join(',')).join('\r\n');
}
