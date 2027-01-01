import test from 'node:test';
import assert from 'node:assert/strict';
import { evalCell, isLiteralCell, setLiteralCell } from '../src/formats/sheetCells.ts';

const mixed = () => ({
  name: 'Sheet1',
  cells: [['000123', '=A1+1', '10', '=B1+C1', '=C1*2', '=D1+E1', '=SUM(A1:C1)', '=AVERAGE(A1:C1)', '=COUNT(A1:C1)', '=SUM(A1:Z999999999)']],
  literalCells: {'0:0':true,'0:1':true,'0:9':true},
});
test('imported strings stay literal, even in recursively referenced formulas', () => {
  const sheet = mixed();
  assert.deepEqual(sheet.cells[0].map((_, c) => evalCell(sheet, 0, c)), ['000123','=A1+1','10','10','20','30','10','10.00','1','=SUM(A1:Z999999999)']);
});
test('text types persist through edits, appended cells and JSON storage', () => {
  const sheet = mixed();
  sheet.cells[0][1] = '=C1*100';
  sheet.cells[0].push('42');
  sheet.cells.push(['다음']);
  const reloaded = JSON.parse(JSON.stringify(sheet));
  assert.equal(evalCell(reloaded,0,1),'=C1*100');
  assert.equal(evalCell(reloaded,0,3),'10');
  assert.equal(isLiteralCell(reloaded,0,10),false);
  assert.equal(isLiteralCell(reloaded,1,0),false);
});
test('type conversion is explicit, immutable and does not change other cells', () => {
  const sheet = mixed();
  const normal = setLiteralCell(sheet,0,1,false);
  assert.equal(isLiteralCell(normal,0,1),false);
  assert.equal(evalCell(normal,0,1),'1'); // A1 is still explicit text.
  assert.equal(evalCell(normal,0,3),'11');
  assert.equal(evalCell(sheet,0,1),'=A1+1');
  assert.equal(evalCell(setLiteralCell(normal,0,1,true),0,1),'=A1+1');
  assert.equal(setLiteralCell(sheet,20,0,true),sheet);
  assert.equal(evalCell(setLiteralCell(sheet,0,9,false),0,9),'#REF!');
});
test('CSV mode stays literal; existing ordinary numeric and formula cells work', () => {
  const csv = {name:'Sheet1',cells:[['000001','=A1+1']],literalText:true};
  assert.equal(evalCell(csv,0,1),'=A1+1');
  assert.equal(setLiteralCell(csv,0,1,false),csv);
  const old = {name:'Sheet1',cells:[['100','20','=A1+B1','=SUM(A1:B1)']]};
  assert.equal(evalCell(old,0,2),'120');
  assert.equal(evalCell(old,0,3),'120');
});
