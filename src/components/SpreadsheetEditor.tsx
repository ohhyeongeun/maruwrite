import React, { useMemo, useState } from 'react';
import { Download, FileText, Plus, Table } from 'lucide-react';
import type { SheetData } from '../types';
import {
  exportCsv,
  exportXlsx,
  sheetToMarkdownTable,
  triggerDownload,
} from '../formats/officeFormats';

interface Props {
  title: string;
  sheets: SheetData[];
  onChange: (sheets: SheetData[]) => void;
  onConvertToDoc: (markdown: string, title: string) => void;
}

function colLetter(idx: number): string {
  let s = '';
  let n = idx + 1;
  while (n > 0) {
    const r = (n - 1) % 26;
    s = String.fromCharCode(65 + r) + s;
    n = Math.floor((n - 1) / 26);
  }
  return s;
}

function parseCellRef(ref: string): { r: number; c: number } | null {
  const m = ref.trim().toUpperCase().match(/^([A-Z]+)(\d+)$/);
  if (!m) return null;
  let c = 0;
  for (let i = 0; i < m[1].length; i++) {
    c = c * 26 + (m[1].charCodeAt(i) - 64);
  }
  return { r: Number(m[2]) - 1, c: c - 1 };
}

function evalCell(raw: string, grid: string[][], depth = 0): string {
  if (!raw.startsWith('=') || depth > 8) return raw;
  const expr = raw.slice(1).trim().toUpperCase();

  const readNum = (r: number, c: number): number => {
    const v = grid[r]?.[c] ?? '';
    const resolved = v.startsWith('=') ? evalCell(v, grid, depth + 1) : v;
    const n = Number(resolved.replace(/,/g, ''));
    return Number.isNaN(n) ? 0 : n;
  };

  const rangeMatch = expr.match(/^(SUM|AVERAGE|AVG|COUNT)\(([A-Z]+\d+):([A-Z]+\d+)\)$/);
  if (rangeMatch) {
    const fn = rangeMatch[1];
    const start = parseCellRef(rangeMatch[2]);
    const end = parseCellRef(rangeMatch[3]);
    if (!start || !end) return '#REF!';
    const nums: number[] = [];
    for (let r = Math.min(start.r, end.r); r <= Math.max(start.r, end.r); r++) {
      for (let c = Math.min(start.c, end.c); c <= Math.max(start.c, end.c); c++) {
        nums.push(readNum(r, c));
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

export const SpreadsheetEditor: React.FC<Props> = ({
  title,
  sheets,
  onChange,
  onConvertToDoc,
}) => {
  const [activeIdx, setActiveIdx] = useState(0);
  const [selected, setSelected] = useState<{ r: number; c: number }>({ r: 0, c: 0 });
  const sheet = sheets[activeIdx] ?? { name: 'Sheet1', cells: [['']] };

  const updateCell = (r: number, c: number, val: string) => {
    const next = sheets.map((s, i) => {
      if (i !== activeIdx) return s;
      const cells = s.cells.map((row, ri) =>
        ri === r ? row.map((cell, ci) => (ci === c ? val : cell)) : row
      );
      return { ...s, cells };
    });
    onChange(next);
  };

  const addRow = () => {
    const cols = sheet.cells[0]?.length ?? 6;
    const next = sheets.map((s, i) =>
      i === activeIdx ? { ...s, cells: [...s.cells, Array(cols).fill('')] } : s
    );
    onChange(next);
  };

  const addCol = () => {
    const next = sheets.map((s, i) =>
      i === activeIdx ? { ...s, cells: s.cells.map((row) => [...row, '']) } : s
    );
    onChange(next);
  };

  const selectedRaw = sheet.cells[selected.r]?.[selected.c] ?? '';
  const colCount = useMemo(() => Math.max(1, sheet.cells[0]?.length ?? 6), [sheet]);

  const handleExportXlsx = async () => {
    const blob = await exportXlsx(sheets);
    triggerDownload(blob, `${title.replace(/\.xlsx$/i, '')}.xlsx`);
  };

  const handleExportCsv = () => {
    const csv = exportCsv(sheet);
    triggerDownload(new Blob(['\uFEFF' + csv], { type: 'text/csv;charset=utf-8' }), `${title.replace(/\.(xlsx|csv)$/i, '')}.csv`);
  };

  return (
    <div className="flex flex-col h-full bg-slate-950">
      {/* Toolbar */}
      <div className="flex flex-wrap items-center justify-between gap-2 px-4 py-2 border-b border-slate-800 bg-slate-900/70">
        <div className="flex items-center gap-2 min-w-0 max-w-full">
          <Table className="w-4 h-4 text-emerald-400" />
          <span className="text-xs font-mono px-2 py-0.5 rounded bg-slate-800 text-slate-300">
            {colLetter(selected.c)}
            {selected.r + 1}
          </span>
          <textarea
            rows={/[\r\n]/.test(selectedRaw) ? 3 : 1}
            aria-label="선택한 셀 편집"
            value={selectedRaw}
            onChange={(e) => updateCell(selected.r, selected.c, e.target.value)}
            placeholder={sheet.literalText ? "CSV 텍스트 값" : "값 또는 수식 (=SUM(E2:E4), =C2*D2)"}
            className="w-72 max-w-full min-w-0 resize-y px-2.5 py-1 text-xs rounded bg-slate-950 border border-slate-700 text-slate-100 focus:outline-none focus:border-indigo-500"
          />
        </div>
        <div className="flex items-center gap-1.5">
          <button onClick={addRow} className="px-2.5 py-1 text-xs rounded bg-slate-800 hover:bg-slate-700 text-slate-200 flex items-center gap-1">
            <Plus className="w-3.5 h-3.5" /> 행 추가
          </button>
          <button onClick={addCol} className="px-2.5 py-1 text-xs rounded bg-slate-800 hover:bg-slate-700 text-slate-200 flex items-center gap-1">
            <Plus className="w-3.5 h-3.5" /> 열 추가
          </button>
          <button
            onClick={() => onConvertToDoc(`# ${title}\n\n${sheetToMarkdownTable(sheet)}`, `${title} (표 변환)`)}
            className="px-2.5 py-1 text-xs rounded bg-indigo-600/80 hover:bg-indigo-500 text-white flex items-center gap-1"
          >
            <FileText className="w-3.5 h-3.5" /> 문서 표로 변환
          </button>
          <button onClick={handleExportXlsx} className="px-2.5 py-1 text-xs rounded bg-emerald-600/80 hover:bg-emerald-500 text-white flex items-center gap-1">
            <Download className="w-3.5 h-3.5" /> .xlsx
          </button>
          <button onClick={handleExportCsv} className="px-2.5 py-1 text-xs rounded bg-slate-800 hover:bg-slate-700 text-slate-200 flex items-center gap-1">
            <Download className="w-3.5 h-3.5" /> .csv
          </button>
        </div>
      </div>

      {sheet.literalText && <p className="px-4 py-1 text-[11px] text-slate-300">
        CSV 텍스트 모드: 식별자와 수식처럼 보이는 값은 원문 그대로 보존합니다. 외부 프로그램에서 CSV를 열 때는 텍스트 가져오기를 사용하세요.
      </p>}
      {/* Grid */}
      <div className="flex-1 overflow-auto p-3">
        <table className="border-collapse text-xs w-full">
          <thead>
            <tr>
              <th className="w-10 bg-slate-900 border border-slate-800 text-slate-500 py-1.5">#</th>
              {Array.from({ length: colCount }).map((_, ci) => (
                <th key={ci} className="min-w-[120px] bg-slate-900 border border-slate-800 text-slate-400 font-medium py-1.5">
                  {colLetter(ci)}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {sheet.cells.map((row, ri) => (
              <tr key={ri}>
                <td className="bg-slate-900/60 border border-slate-800 text-center text-slate-500 font-mono">
                  {ri + 1}
                </td>
                {row.map((cell, ci) => {
                  const isSel = selected.r === ri && selected.c === ci;
                  const display = isSel || sheet.literalText ? cell : evalCell(cell, sheet.cells);
                  return (
                    <td
                      key={ci}
                      onClick={() => setSelected({ r: ri, c: ci })}
                      className={`border border-slate-800 p-0 ${
                        ri === 0 ? 'bg-slate-900/40 font-semibold' : 'bg-slate-950'
                      } ${isSel ? 'ring-2 ring-inset ring-indigo-500' : ''}`}
                    >
                      <textarea
                        rows={/[\r\n]/.test(display) ? 3 : 1}
                        aria-label={`${colLetter(ci)}${ri + 1}`}
                        value={display}
                        onFocus={() => setSelected({ r: ri, c: ci })}
                        onChange={(e) => updateCell(ri, ci, e.target.value)}
                        className="w-full resize-none px-2 py-1.5 bg-transparent text-slate-100 focus:outline-none"
                      />
                    </td>
                  );
                })}
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {/* Sheet tabs */}
      <div className="flex items-center gap-1 px-3 py-1.5 border-t border-slate-800 bg-slate-900/60 text-xs">
        {sheets.map((s, idx) => (
          <button
            key={idx}
            onClick={() => setActiveIdx(idx)}
            className={`px-3 py-1 rounded ${
              idx === activeIdx ? 'bg-indigo-600 text-white' : 'bg-slate-800 text-slate-400 hover:text-slate-200'
            }`}
          >
            {s.name}
          </button>
        ))}
      </div>
    </div>
  );
};
