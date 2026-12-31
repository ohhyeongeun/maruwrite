import test from 'node:test';
import assert from 'node:assert/strict';
import { parseCsv, parseCsvRecords, exportCsv, MAX_CSV_BYTES } from '../src/formats/csv.ts';

const records = [
  ['문서번호', '업무메모', '담당'],
  ['000123', '첫 줄, 검토\r\n둘째 줄 "완료"', '최현'],
  ['000124', '다음', '김하나'],
];
test('Korean quoted CRLF and escaped quotes preserve logical records', () => {
  const csv = '\uFEFF문서번호,업무메모,담당\r\n000123,"첫 줄, 검토\r\n둘째 줄 ""완료""",최현\r\n000124,다음,김하나\r\n';
  assert.deepEqual(parseCsvRecords(csv), records);
  const sheet = parseCsv(csv);
  assert.equal(sheet.literalText, true);
  assert.equal(sheet.cells.length, 12);
  assert.deepEqual(sheet.cells.slice(0, 3).map(r => r.slice(0, 3)), records);
  assert.deepEqual(parseCsvRecords(exportCsv(sheet)), sheet.cells);
});
test('LF, bare CR, empty fields, blank rows, no phantom final row', () => {
  assert.deepEqual(parseCsvRecords('a,"b\nc",\n\n ,,"d\re"\r'), [['a','b\nc',''],[''],[' ','','d\re']]);
  assert.deepEqual(parseCsvRecords('a,b,'), [['a','b','']]);
  assert.deepEqual(parseCsvRecords('""'), [['']]);
  assert.deepEqual(parseCsvRecords(''), []);
  assert.deepEqual(parseCsvRecords('\uFEFF'), []);
  assert.deepEqual(parseCsvRecords('a\n\n'), [['a'],['']]);
  assert.equal(exportCsv({cells:[['a\rb','c']]}), '"a\rb",c');
});
test('strict quotes reject corrupt rather than silently changing data', () => {
  for (const v of ['a,"b', 'a,b"c', '"a"x,b', '"a" ,b']) assert.throws(()=>parseCsv(v), /따옴표/);
});
test('ragged rows only padded to right, formula-like values stay literal', () => {
  const s = parseCsv('0001,=SUM(A1:A99999999),  text  \n다음');
  assert.deepEqual(s.cells[0].slice(0,3), ['0001','=SUM(A1:A99999999)','  text  ']);
  assert.deepEqual(s.cells[1], ['다음','','','','','']);
  assert.equal(s.literalText,true);
});
test('bounds are explicit and never truncate incoming rows or cells', () => {
  assert.throws(()=>parseCsv('x'.repeat(MAX_CSV_BYTES+1)), /1MB/);
  assert.throws(()=>parseCsv('x,'.repeat(100)+'x'), /100개/);
  assert.throws(()=>parseCsv('x\n'.repeat(1001)), /1,000개/);
  assert.throws(()=>parseCsv(('x,'.repeat(99)+'x\n').repeat(101)), /10,000셀/);
});
