import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, writeFileSync, mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { execFileSync } from 'node:child_process';
import { PDFDocument } from 'pdf-lib';
import { createTextPdf, wrapPdfLine } from '../src/formats/textPdf.ts';

const font = new Uint8Array(readFileSync(new URL('../node_modules/pretendard/dist/public/static/alternative/Pretendard-Regular.ttf', import.meta.url)));
const title = '한글 PDF 보존 – 검증';
const content = [
  ...Array.from({length: 47}, (_, i) => `문서 줄 ${String(i + 1).padStart(3, '0')}: 한글 데이터, 영문 office 및 숫자 123`),
  '',
  '긴 한글: ' + '가나다라마바사아자차카타파하'.repeat(12),
  'https://example.org/' + 'abcdefghijklmnopqrstuvwxyz0123456789'.repeat(5),
  '마지막 줄까지 보존 048',
].join('\n');
const compact = value => value.replace(/\s/gu, '');

test('measured grapheme wrapping keeps every character and blank rows', () => {
  const rows = wrapPdfLine('가나다라마바사', value => [...value].length, 3);
  assert.deepEqual(rows, ['가나다','라마바','사']);
  assert.deepEqual(wrapPdfLine('', () => 0, 3), ['']);
  assert.deepEqual(wrapPdfLine('e\u0301x', value => [...value].length, 2), ['e\u0301','x']);
});

test('full Korean PDF is independently extractable across pages', async () => {
  const result = await createTextPdf(title, content, font);
  const doc = await PDFDocument.load(result);
  assert.ok(doc.getPageCount() >= 2);
  const dir = mkdtempSync(join(tmpdir(), 'maruwrite-pdf-'));
  try {
    const path = join(dir,'test.pdf');
    writeFileSync(path, result);
    const extracted = execFileSync('pdftotext', ['-raw', path, '-'], {encoding:'utf8'});
    assert.ok(extracted.includes(title));
    assert.ok(extracted.includes('마지막 줄까지 보존 048'));
    assert.equal(compact(extracted), compact(title + content));
  } finally {
    rmSync(dir,{recursive:true,force:true});
  }
});

test('unsupported glyph and oversized input reject rather than saving a truncated file', async () => {
  await assert.rejects(createTextPdf(title, '지원하지 않는 문자 😀', font), /U\+1F600/);
  await assert.rejects(createTextPdf(title, '가'.repeat(200001), font), /20만/);
});
