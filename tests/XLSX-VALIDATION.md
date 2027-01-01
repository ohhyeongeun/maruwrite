# XLSX text-cell preservation validation

## Scope
The former importer returned only string grids, losing OOXML cell types. A text cell
containing `=A1+1` was evaluated as a formula, even recursively in another formula.
A leading-zero or long numeric identifier was re-exported as numeric XML.
This change preserves a sparse cell-level text mask for inline/shared/explicit
string cells, respects actual formula elements, and keeps types through editing,
row/column append, local JSON and re-export. The existing CSV-wide text flag is
unchanged. Text references are 0 in local arithmetic and excluded from local range
aggregation; ranges over 100,000 cells return #REF!. This is an explicitly limited evaluator, not Excel parity.

The synthetic fixture contains mixed text and numbers, real formulas with and
without string caches, rich shared text, explicitly empty shared text, Korean
CRLF and spaces, 19-digit ID, leading zero, a formula-looking string with an
extremely large range that is never evaluated, and recursive formula references.
Malformed shared-string index and formula with no body reject before creating a
new document. Tests also cover a CSV -> XLSX -> reopen -> XLSX sequence.

## Reproduce
- Node 24.24.0, `npm ci`, `npm run test:sheet` (4), `npm run test:csv` (5),
  `npm run test:pdf` (3), `npm run build` (passes, existing chunk-size warning).
- Browser integration: Python 3.12, Playwright Python package, openpyxl 3.1.5,
  Chromium executable. Serve the production build locally, e.g.
  `python -m http.server 8765 --bind 127.0.0.1 --directory dist`.
  Then `python tests/xlsx-browser.py http://127.0.0.1:8765/ /path/to/chromium`.
  Uses only generated fixture files, isolated browser contexts and local server.

## 2027-01-01 results
Actual Chromium 1440 / 390 / 320 CSS pixel widths all passed:
- Imported fixture, correct typed values and formula results (B1 text, D1 10,
  E1 20, F1 30). Real formula with string cache preserved; typed text
  `=SUM(A1:Z999999999)` not evaluated; explicit conversion gives #REF! instead of a massive loop, then reversal restores the text.
- Two actual .xlsx downloads/reopens and XML type checks, independent openpyxl
  read (data_only=False) confirming exact strings, numbers and real formulas.
- Explicit type conversion and reversal, edit text and numeric cells, add row
  and column, reload from localStorage; correct updated recursive results.
- Malformed index and no-body formula displayed errors, prior workspace exact.
- Actual CSV import -> XLSX download/reopen -> XLSX download with exact string
  type and characters for leading-zero ID, formula lookalike and 19-digit ID.
- No off-origin requests, JS page errors, or document-wide horizontal overflow.

Limits: browser / XML / openpyxl verification, not Microsoft Excel desktop.
Single-sheet export as before; complex formulas, styles, original sheet names,
macros and full workbook fidelity are out of scope. Typed empty cells are
preserved, but blank grid padding is not exported. Earlier data already converted
to numeric or formula types by another program cannot be restored automatically.
