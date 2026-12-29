import fontkit from '@pdf-lib/fontkit';
import { PDFDocument, PDFHexString, PDFName, PDFOperator, PDFOperatorNames, endMarkedContent, rgb, type PDFFont, type PDFPage } from 'pdf-lib';

const PAGE_WIDTH = 595.28, PAGE_HEIGHT = 841.89, MARGIN = 50;
const MAX_TEXT_LENGTH = 200_000; // explicit safety limit; never truncate

export function wrapPdfLine(line: string, measure: (value: string) => number, maxWidth: number): string[] {
  const rows: string[] = [];
  let row: string[] = [], estimatedWidth = 0;
  const widths = new Map<string, number>();
  function flush() {
    // Estimate with cached grapheme widths, then measure complete rows exactly.
    // Shaping may change the width of a combined row; split again if needed.
    while (row.length) {
      const joined = row.join('');
      if (measure(joined) <= maxWidth) {
        rows.push(joined);
        break;
      }
      let low = 1, high = row.length - 1;
      while (low < high) {
        const mid = Math.ceil((low + high) / 2);
        if (measure(row.slice(0, mid).join('')) <= maxWidth) low = mid;
        else high = mid - 1;
      }
      rows.push(row.slice(0, low).join(''));
      row = row.slice(low);
    }
    row = [];
    estimatedWidth = 0;
  }
  const clusters = new Intl.Segmenter('ko', { granularity: 'grapheme' }).segment(line);
  for (const { segment } of clusters) {
    let width = widths.get(segment);
    if (width === undefined) {
      width = measure(segment);
      widths.set(segment, width);
    }
    if (width > maxWidth) throw new Error('한 글자의 폭이 PDF 페이지를 초과합니다.');
    if (row.length && estimatedWidth + width > maxWidth) flush();
    row.push(segment);
    estimatedWidth += width;
  }
  flush();
  return rows.length ? rows : [''];
}

function normalizeText(value: string): string {
  return value.replace(/\r\n?/g, '\n').replace(/\t/g, '    ');
}

/** Paginated, local text PDF. It does not reproduce imported PDF pages or Markdown styling. */
export async function createTextPdf(title: string, content: string, fontBytes: Uint8Array): Promise<Uint8Array> {
  if (title.length + content.length > MAX_TEXT_LENGTH) {
    throw new Error('PDF 텍스트는 최대 20만 UTF-16 코드 단위까지 지원합니다. 원문은 Markdown으로 저장하거나 문서를 나누세요.');
  }
  const pdf = await PDFDocument.create();
  pdf.registerFontkit(fontkit);
  const font: PDFFont = await pdf.embedFont(fontBytes, { subset: false });
  const heading = normalizeText(title);
  const body = normalizeText(content);
  const supported = new Set(font.getCharacterSet());
  for (const char of heading + '\n' + body) {
    if (char !== '\n' && !supported.has(char.codePointAt(0)!)) {
      const code = char.codePointAt(0)!.toString(16).toUpperCase().padStart(4, '0');
      throw new Error(`PDF 글꼴에서 지원하지 않는 문자(U+${code})가 있습니다. 원문은 Markdown 또는 DOCX로 저장할 수 있습니다.`);
    }
  }
  let page: PDFPage = pdf.addPage([PAGE_WIDTH, PAGE_HEIGHT]);
  let y = PAGE_HEIGHT - MARGIN - 16;
  function newPage(size: number) {
    page = pdf.addPage([PAGE_WIDTH, PAGE_HEIGHT]);
    y = PAGE_HEIGHT - MARGIN - size;
  }
  function draw(value: string, size: number, lineHeight: number) {
    for (const line of value.split('\n')) {
      for (const row of wrapPdfLine(line, text => font.widthOfTextAtSize(text, size), PAGE_WIDTH - MARGIN * 2)) {
        if (y < MARGIN) newPage(size);
        if (row) {
          // Preserve exact Unicode when a glyph is shared by multiple codepoints (e.g. dashes).
          // ActualText also avoids losing text to ligature mappings during copy/extraction.
          page.pushOperators(PDFOperator.of(PDFOperatorNames.BeginMarkedContentSequence, [
            PDFName.of('Span'), pdf.context.obj({ ActualText: PDFHexString.fromText(row) }).toString(),
          ]));
          page.drawText(row, { x: MARGIN, y, size, font, color: rgb(0.15, 0.15, 0.15) });
          page.pushOperators(endMarkedContent());
        }
        y -= lineHeight;
      }
    }
  }
  draw(heading, 16, 24);
  y -= 8;
  draw(body, 11, 17);
  return pdf.save();
}
