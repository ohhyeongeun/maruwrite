import type { SheetData } from '../types';

export const cellKey = (r: number, c: number): string => `${r}:${c}`;

export function isLiteralCell(sheet: SheetData, r: number, c: number): boolean {
  return sheet.literalText === true || sheet.literalCells?.[cellKey(r, c)] === true;
}

// Only an explicit user choice changes the imported cell's interpretation.
// Editing its contents, adding rows or columns and JSON serialization keep the type.
export function setLiteralCell(sheet: SheetData, r: number, c: number, literal: boolean): SheetData {
  if (sheet.literalText || sheet.cells[r]?.[c] === undefined) return sheet;
  const literalCells = { ...sheet.literalCells };
  const key = cellKey(r, c);
  if (literal) literalCells[key] = true;
  else delete literalCells[key];
  return { ...sheet, literalCells };
}

// Limited local evaluator, not a complete Excel computation engine.
function parseCellRef(ref: string): { r: number; c: number } | null {
  const m = ref.trim().toUpperCase().match(/^([A-Z]+)(\d+)$/);
  if (!m) return null;
  let c = 0;
  for (let i = 0; i < m[1].length; i++) {
    c = c * 26 + (m[1].charCodeAt(i) - 64);
  }
  const r = Number(m[2]) - 1;
  if (!Number.isSafeInteger(r) || r < 0 || !Number.isSafeInteger(c) || c < 1) return null;
  return { r, c: c - 1 };
}

export function evalCell(sheet: SheetData, r: number, c: number, depth = 0): string {
  const raw = sheet.cells[r]?.[c] ?? '';
  if (isLiteralCell(sheet, r, c) || !raw.startsWith('=') || depth > 8) return raw;
  const expr = raw.slice(1).trim().toUpperCase();

  const readNum = (r: number, c: number): number => {
    // Text is data, even when it looks like a formula or numeric identifier.
    if (isLiteralCell(sheet, r, c)) return 0;
    const resolved = evalCell(sheet, r, c, depth + 1);
    const n = Number(resolved.replace(/,/g, ''));
    return Number.isNaN(n) ? 0 : n;
  };

  const rangeMatch = expr.match(/^(SUM|AVERAGE|AVG|COUNT)\(([A-Z]+\d+):([A-Z]+\d+)\)$/);
  if (rangeMatch) {
    const fn = rangeMatch[1];
    const start = parseCellRef(rangeMatch[2]);
    const end = parseCellRef(rangeMatch[3]);
    if (!start || !end) return '#REF!';
    const area = (Math.abs(start.r - end.r) + 1) * (Math.abs(start.c - end.c) + 1);
    // Changing a formula-looking text cell to a formula must not freeze the UI.
    if (!Number.isSafeInteger(area) || area > 100_000) return '#REF!';
    const nums: number[] = [];
    for (let r = Math.min(start.r, end.r); r <= Math.max(start.r, end.r); r++) {
      for (let c = Math.min(start.c, end.c); c <= Math.max(start.c, end.c); c++) {
        if (!isLiteralCell(sheet, r, c)) nums.push(readNum(r, c));
      }
    }
    if (fn === 'COUNT') return String(nums.length);
    const sum = nums.reduce((a, b) => a + b, 0);
    if (fn === 'SUM') return sum.toLocaleString();
    return nums.length ? (sum / nums.length).toFixed(2) : '0';
  }

  // Simple arithmetic between cell refs: e.g. C2*D2, A1+B1
  const arithMatch = expr.match(/^([A-Z]+\d+)\s*([+\-*/])\s*([A-Z]+\d+|\d+(?:\.\d+)?)$/);
  if (arithMatch) {
    const left = parseCellRef(arithMatch[1]);
    if (!left) return '#ERR';
    const a = readNum(left.r, left.c);
    const rightRef = parseCellRef(arithMatch[3]);
    const b = rightRef ? readNum(rightRef.r, rightRef.c) : Number(arithMatch[3]);
    let res = 0;
    if (arithMatch[2] === '+') res = a + b;
    else if (arithMatch[2] === '-') res = a - b;
    else if (arithMatch[2] === '*') res = a * b;
    else if (arithMatch[2] === '/') res = b === 0 ? NaN : a / b;
    return Number.isNaN(res) ? '#DIV/0!' : res.toLocaleString();
  }

  return raw;
}

