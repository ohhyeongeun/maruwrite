import JSZip from 'jszip';
import { PDFDocument, StandardFonts, rgb } from 'pdf-lib';
import type {
  MindmapNode,
  SheetData,
  SlideItem,
  WorkspaceDoc,
} from '../types';

/**
 * 100% Local-First Multi-Format Import / Export / Cross-Media Conversion Engine.
 * Supports: md, html, docx, hwpx, hwp (OLE2 PrvText), xlsx, csv, pptx, xmind, drawio, pdf.
 * Includes ZIP-bomb protection (entry count & uncompressed size limits).
 */

const MAX_ZIP_ENTRIES = 1000;
const MAX_ZIP_BYTES = 50 * 1024 * 1024; // 50 MB compressed or uncompressed limit
const MAX_SINGLE_ENTRY_CHARS = 10 * 1024 * 1024; // 10M chars per XML/JSON entry

export function escapeHtml(str: string): string {
  return str
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function escapeXml(str: string): string {
  return str
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');
}

async function safeLoadZip(buf: ArrayBuffer): Promise<JSZip> {
  if (buf.byteLength > MAX_ZIP_BYTES) {
    throw new Error('파일 크기가 안전 한도(50MB)를 초과했습니다.');
  }
  const zip = await JSZip.loadAsync(buf);
  const names = Object.keys(zip.files);
  if (names.length > MAX_ZIP_ENTRIES) {
    throw new Error('ZIP 내부 엔트리 수가 안전 한도(1,000개)를 초과했습니다.');
  }
  // Check reported uncompressed sizes in ZIP central directory against ZIP bombs
  let totalUncompressed = 0;
  for (const name of names) {
    const entry = zip.files[name] as JSZip.JSZipObject & {
      _data?: { uncompressedSize?: number };
    };
    const size = entry._data?.uncompressedSize ?? 0;
    if (size > MAX_ZIP_BYTES) {
      throw new Error(`ZIP 폭탄 의심: "${name}" 압축 해제 크기가 50MB를 초과합니다.`);
    }
    totalUncompressed += size;
    if (totalUncompressed > MAX_ZIP_BYTES) {
      throw new Error('ZIP 폭탄 의심: 전체 압축 해제 크기가 안전 한도(50MB)를 초과합니다.');
    }
  }
  return zip;
}

async function safeReadZipText(entry: JSZip.JSZipObject): Promise<string> {
  const bytes = await entry.async('uint8array');
  if (bytes.byteLength > MAX_SINGLE_ENTRY_CHARS) {
    throw new Error('ZIP 내부 문서 크기가 안전 한도(10MB)를 초과했습니다.');
  }
  return new TextDecoder('utf-8', { fatal: false }).decode(bytes);
}

function parseXml(xmlText: string): Document {
  const parser = new DOMParser();
  return parser.parseFromString(xmlText, 'application/xml');
}

// ==========================================
// 1. DOCX Import & Export (OOXML)
// ==========================================
export async function importDocx(buf: ArrayBuffer): Promise<string> {
  const zip = await safeLoadZip(buf);
  const docFile = zip.file('word/document.xml');
  if (!docFile) throw new Error('유효한 DOCX 파일이 아닙니다 (word/document.xml 누락).');
  const xml = parseXml(await safeReadZipText(docFile));
  const paragraphs = Array.from(xml.getElementsByTagName('w:p'));
  const lines: string[] = [];
  for (const p of paragraphs) {
    const texts = Array.from(p.getElementsByTagName('w:t')).map((t) => t.textContent ?? '');
    const styleEl = p.getElementsByTagName('w:pStyle')[0];
    const styleVal = styleEl?.getAttribute('w:val') ?? '';
    const line = texts.join('');
    if (/Heading1|제목1/i.test(styleVal)) lines.push(`# ${line}`);
    else if (/Heading2|제목2/i.test(styleVal)) lines.push(`## ${line}`);
    else if (/Heading3|제목3/i.test(styleVal)) lines.push(`### ${line}`);
    else lines.push(line);
  }
  return lines.join('\n');
}

export async function exportDocx(title: string, content: string): Promise<Blob> {
  const zip = new JSZip();
  zip.file(
    '[Content_Types].xml',
    `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">
  <Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>
  <Default Extension="xml" ContentType="application/xml"/>
  <Override PartName="/word/document.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/>
</Types>`
  );
  zip.file(
    '_rels/.rels',
    `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">
  <Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="word/document.xml"/>
</Relationships>`
  );

  const bodyXml = content
    .split(/\r?\n/)
    .map((line) => {
      const clean = line.replace(/^#{1,6}\s+/, '');
      const isHeading = /^#{1,3}\s+/.test(line);
      const rPr = isHeading ? '<w:rPr><w:b/><w:sz w:val="28"/></w:rPr>' : '<w:rPr><w:sz w:val="22"/></w:rPr>';
      return `<w:p><w:r>${rPr}<w:t xml:space="preserve">${escapeXml(clean)}</w:t></w:r></w:p>`;
    })
    .join('');

  zip.file(
    'word/document.xml',
    `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main">
  <w:body>
    <w:p><w:r><w:rPr><w:b/><w:sz w:val="36"/></w:rPr><w:t>${escapeXml(title)}</w:t></w:r></w:p>
    ${bodyXml}
  </w:body>
</w:document>`
  );

  return zip.generateAsync({
    type: 'blob',
    mimeType: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  });
}

// ==========================================
// 2. HWPX Import & Export (OWPML) + Legacy HWP 5.0 Text Extraction
// ==========================================
export async function importHwpx(buf: ArrayBuffer): Promise<string> {
  const zip = await safeLoadZip(buf);
  const sectionFiles = Object.keys(zip.files)
    .filter((k) => /^Contents\/section\d+\.xml$/i.test(k))
    .sort();
  if (sectionFiles.length === 0) {
    throw new Error('유효한 HWPX 파일이 아닙니다 (Contents/section0.xml 누락).');
  }
  const paragraphs: string[] = [];
  for (const name of sectionFiles) {
    const xml = parseXml(await safeReadZipText(zip.file(name)!));
    const pNodes = Array.from(xml.getElementsByTagName('*')).filter(
      (el) => el.localName === 'p'
    );
    for (const p of pNodes) {
      const tNodes = Array.from(p.getElementsByTagName('*')).filter(
        (el) => el.localName === 't'
      );
      const line = tNodes.map((t) => t.textContent ?? '').join('');
      if (line.trim().length > 0) paragraphs.push(line);
    }
  }
  return paragraphs.join('\n');
}

export async function exportHwpx(title: string, content: string): Promise<Blob> {
  const zip = new JSZip();
  // OWPML mimetype must be stored uncompressed first
  zip.file('mimetype', 'application/hwp+zip', { compression: 'STORE' });
  zip.file(
    'META-INF/container.xml',
    `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<ocf:container xmlns:ocf="urn:oasis:names:tc:opendocument:xmlns:container">
  <ocf:rootfiles>
    <ocf:rootfile full-path="Contents/content.hpf" media-type="application/hwpml-package+xml"/>
  </ocf:rootfiles>
</ocf:container>`
  );
  zip.file(
    'Contents/content.hpf',
    `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<opf:package xmlns:opf="http://www.idpf.org/2007/opf/" version="" unique-identifier="">
  <opf:metadata><opf:title>${escapeXml(title)}</opf:title></opf:metadata>
  <opf:manifest>
    <opf:item id="header" href="Contents/header.xml" media-type="application/xml"/>
    <opf:item id="section0" href="Contents/section0.xml" media-type="application/xml"/>
  </opf:manifest>
  <opf:spine><opf:itemref idref="header"/><opf:itemref idref="section0"/></opf:spine>
</opf:package>`
  );
  zip.file(
    'Contents/header.xml',
    `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<hh:head xmlns:hh="http://www.hancom.co.kr/hwpml/2011/head" version="1.4" secCnt="1">
  <hh:beginNum page="1" footnote="1" endnote="1" pic="1" tbl="1" equation="1"/>
</hh:head>`
  );

  const allLines = [title, '', ...content.split(/\r?\n/)];
  const pXml = allLines
    .map(
      (line, idx) =>
        `<hp:p id="${idx + 1}" paraPrIDRef="0" styleIDRef="0"><hp:run charPrIDRef="0"><hp:t>${escapeXml(
          line
        )}</hp:t></hp:run></hp:p>`
    )
    .join('\n    ');

  zip.file(
    'Contents/section0.xml',
    `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<hs:sec xmlns:hs="http://www.hancom.co.kr/hwpml/2011/section" xmlns:hp="http://www.hancom.co.kr/hwpml/2011/paragraph">
    ${pXml}
</hs:sec>`
  );

  return zip.generateAsync({ type: 'blob', mimeType: 'application/hwp+zip' });
}

/**
 * Legacy binary HWP 5.0 (.hwp) local extractor.
 * Scans UTF-16LE readable Korean/ASCII runs from OLE2 streams (PrvText) 100% locally.
 */
export async function importLegacyHwp(buf: ArrayBuffer): Promise<string> {
  const bytes = new Uint8Array(buf);
  const decoder = new TextDecoder('utf-16le', { fatal: false });
  const raw = decoder.decode(bytes);
  // Extract meaningful Korean/English/number text blocks (PrvText stream in HWP 5.0 is uncompressed UTF-16LE)
  const matches = raw.match(/[\uAC00-\uD7A3\u3131-\u318E\u0020-\u007E\r\n]{12,}/g) ?? [];
  const filtered = matches
    .map((m) => m.trim())
    .filter((m) => /[\uAC00-\uD7A3]/.test(m) && !/HWP Document File|Root Entry|FileHeader|BodyText/i.test(m));
  if (filtered.length === 0) {
    return '※ 구형 바이너리 .hwp 파일에서 미리보기 텍스트(PrvText)를 찾지 못했습니다.\n한컴오피스 또는 이음오피스에서 .hwpx 형식으로 저장한 뒤 열면 전체 본문을 손실 없이 편집할 수 있습니다.';
  }
  return filtered.join('\n\n');
}

// ==========================================
// 3. XLSX & CSV Import / Export
// ==========================================
export function parseCsv(text: string): SheetData {
  const rows = text
    .split(/\r?\n/)
    .filter((r) => r.trim().length > 0)
    .map((line) => {
      const cells: string[] = [];
      let cur = '';
      let inQuotes = false;
      for (let i = 0; i < line.length; i++) {
        const ch = line[i];
        if (ch === '"' && line[i + 1] === '"') {
          cur += '"';
          i++;
        } else if (ch === '"') {
          inQuotes = !inQuotes;
        } else if (ch === ',' && !inQuotes) {
          cells.push(cur);
          cur = '';
        } else {
          cur += ch;
        }
      }
      cells.push(cur);
      return cells;
    });
  const cols = Math.max(6, ...rows.map((r) => r.length));
  const padded = rows.map((r) => [...r, ...Array(Math.max(0, cols - r.length)).fill('')]);
  while (padded.length < 12) padded.push(Array(cols).fill(''));
  return { name: 'Sheet1', cells: padded };
}

export function exportCsv(sheet: SheetData): string {
  return sheet.cells
    .map((row) =>
      row
        .map((c) => {
          const v = c ?? '';
          return /[",\n]/.test(v) ? `"${v.replace(/"/g, '""')}"` : v;
        })
        .join(',')
    )
    .join('\n');
}

function colIndexToLetter(idx: number): string {
  let letter = '';
  let n = idx + 1;
  while (n > 0) {
    const rem = (n - 1) % 26;
    letter = String.fromCharCode(65 + rem) + letter;
    n = Math.floor((n - 1) / 26);
  }
  return letter;
}

function colLetterToIndex(ref: string): number {
  const letters = ref.replace(/\d+/g, '').toUpperCase();
  let idx = 0;
  for (let i = 0; i < letters.length; i++) {
    idx = idx * 26 + (letters.charCodeAt(i) - 64);
  }
  return idx - 1;
}

export async function importXlsx(buf: ArrayBuffer): Promise<SheetData[]> {
  const zip = await safeLoadZip(buf);
  const sharedStrings: string[] = [];
  const ssFile = zip.file('xl/sharedStrings.xml');
  if (ssFile) {
    const ssXml = parseXml(await safeReadZipText(ssFile));
    const sis = Array.from(ssXml.getElementsByTagName('si'));
    for (const si of sis) {
      const ts = Array.from(si.getElementsByTagName('t')).map((t) => t.textContent ?? '');
      sharedStrings.push(ts.join(''));
    }
  }

  const sheetFiles = Object.keys(zip.files)
    .filter((k) => /^xl\/worksheets\/sheet\d+\.xml$/i.test(k))
    .sort();
  if (sheetFiles.length === 0) throw new Error('유효한 XLSX 파일이 아닙니다.');

  const result: SheetData[] = [];
  for (let sIdx = 0; sIdx < sheetFiles.length; sIdx++) {
    const xml = parseXml(await safeReadZipText(zip.file(sheetFiles[sIdx])!));
    const rows = Array.from(xml.getElementsByTagName('row'));
    const grid: string[][] = [];
    let maxCol = 6;
    for (const row of rows) {
      const rNum = Number(row.getAttribute('r') || grid.length + 1) - 1;
      while (grid.length <= rNum) grid.push([]);
      const cells = Array.from(row.getElementsByTagName('c'));
      for (const c of cells) {
        const ref = c.getAttribute('r') || 'A1';
        const cIdx = colLetterToIndex(ref);
        maxCol = Math.max(maxCol, cIdx + 1);
        const t = c.getAttribute('t');
        const vEl = c.getElementsByTagName('v')[0];
        const isEl = c.getElementsByTagName('is')[0];
        const fEl = c.getElementsByTagName('f')[0];
        let val = '';
        if (fEl?.textContent) val = `=${fEl.textContent}`;
        else if (t === 's' && vEl?.textContent) val = sharedStrings[Number(vEl.textContent)] ?? '';
        else if (t === 'inlineStr' && isEl) val = isEl.textContent ?? '';
        else val = vEl?.textContent ?? '';
        while (grid[rNum].length <= cIdx) grid[rNum].push('');
        grid[rNum][cIdx] = val;
      }
    }
    const normalized = grid.map((r) => [...r, ...Array(Math.max(0, maxCol - r.length)).fill('')]);
    while (normalized.length < 12) normalized.push(Array(maxCol).fill(''));
    result.push({ name: `Sheet${sIdx + 1}`, cells: normalized });
  }
  return result;
}

export async function exportXlsx(sheets: SheetData[]): Promise<Blob> {
  const zip = new JSZip();
  const s = sheets[0] ?? { name: 'Sheet1', cells: [['']] };

  zip.file(
    '[Content_Types].xml',
    `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">
  <Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>
  <Default Extension="xml" ContentType="application/xml"/>
  <Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/>
  <Override PartName="/xl/worksheets/sheet1.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/>
</Types>`
  );
  zip.file(
    '_rels/.rels',
    `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">
  <Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="xl/workbook.xml"/>
</Relationships>`
  );
  zip.file(
    'xl/workbook.xml',
    `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships">
  <sheets><sheet name="${escapeXml(s.name)}" sheetId="1" r:id="rId1"/></sheets>
</workbook>`
  );
  zip.file(
    'xl/_rels/workbook.xml.rels',
    `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">
  <Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet1.xml"/>
</Relationships>`
  );

  const rowsXml = s.cells
    .map((row, rIdx) => {
      const cellsXml = row
        .map((val, cIdx) => {
          if (!val) return '';
          const ref = `${colIndexToLetter(cIdx)}${rIdx + 1}`;
          if (val.startsWith('=')) {
            return `<c r="${ref}"><f>${escapeXml(val.slice(1))}</f></c>`;
          }
          if (!Number.isNaN(Number(val)) && val.trim() !== '') {
            return `<c r="${ref}"><v>${escapeXml(val.trim())}</v></c>`;
          }
          return `<c r="${ref}" t="inlineStr"><is><t>${escapeXml(val)}</t></is></c>`;
        })
        .join('');
      return cellsXml ? `<row r="${rIdx + 1}">${cellsXml}</row>` : '';
    })
    .filter(Boolean)
    .join('');

  zip.file(
    'xl/worksheets/sheet1.xml',
    `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main">
  <sheetData>${rowsXml}</sheetData>
</worksheet>`
  );

  return zip.generateAsync({
    type: 'blob',
    mimeType: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  });
}

// ==========================================
// 4. PPTX Import & Export (OOXML PresentationML)
// ==========================================
export async function importPptx(buf: ArrayBuffer): Promise<SlideItem[]> {
  const zip = await safeLoadZip(buf);
  const slideFiles = Object.keys(zip.files)
    .filter((k) => /^ppt\/slides\/slide\d+\.xml$/i.test(k))
    .sort((a, b) => {
      const na = Number(a.match(/\d+/)?.[0] ?? 0);
      const nb = Number(b.match(/\d+/)?.[0] ?? 0);
      return na - nb;
    });
  if (slideFiles.length === 0) throw new Error('유효한 PPTX 파일이 아닙니다.');

  const slides: SlideItem[] = [];
  for (let i = 0; i < slideFiles.length; i++) {
    const xml = parseXml(await safeReadZipText(zip.file(slideFiles[i])!));
    const pNodes = Array.from(xml.getElementsByTagName('a:p'));
    const texts = pNodes
      .map((p) =>
        Array.from(p.getElementsByTagName('a:t'))
          .map((t) => t.textContent ?? '')
          .join('')
          .trim()
      )
      .filter(Boolean);
    slides.push({
      id: `slide-${Date.now()}-${i}`,
      title: texts[0] ?? `슬라이드 ${i + 1}`,
      bullets: texts.slice(1),
      notes: '',
      theme: 'indigo',
    });
  }
  return slides;
}

export async function exportPptx(slides: SlideItem[]): Promise<Blob> {
  const zip = new JSZip();
  const safeSlides = slides.length > 0 ? slides : [{ id: '1', title: '새 슬라이드', bullets: [], notes: '', theme: 'indigo' as const }];

  const slideOverrides = safeSlides
    .map(
      (_s, i) =>
        `<Override PartName="/ppt/slides/slide${i + 1}.xml" ContentType="application/vnd.openxmlformats-officedocument.presentationml.slide+xml"/>`
    )
    .join('\n  ');

  zip.file(
    '[Content_Types].xml',
    `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">
  <Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>
  <Default Extension="xml" ContentType="application/xml"/>
  <Override PartName="/ppt/presentation.xml" ContentType="application/vnd.openxmlformats-officedocument.presentationml.presentation.main+xml"/>
  ${slideOverrides}
</Types>`
  );
  zip.file(
    '_rels/.rels',
    `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">
  <Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="ppt/presentation.xml"/>
</Relationships>`
  );

  const sldIdLst = safeSlides
    .map((_s, i) => `<p:sldId id="${256 + i}" r:id="rId${i + 1}"/>`)
    .join('');
  const presRels = safeSlides
    .map(
      (_s, i) =>
        `<Relationship Id="rId${i + 1}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/slide" Target="slides/slide${i + 1}.xml"/>`
    )
    .join('');

  zip.file(
    'ppt/presentation.xml',
    `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<p:presentation xmlns:p="http://schemas.openxmlformats.org/presentationml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships">
  <p:sldIdLst>${sldIdLst}</p:sldIdLst>
  <p:sldSz cx="9144000" cy="6858000"/>
</p:presentation>`
  );
  zip.file(
    'ppt/_rels/presentation.xml.rels',
    `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">${presRels}</Relationships>`
  );

  safeSlides.forEach((slide, idx) => {
    const bulletXml = slide.bullets
      .map(
        (b) =>
          `<a:p><a:r><a:rPr lang="ko-KR" sz="2000"/><a:t>• ${escapeXml(b)}</a:t></a:r></a:p>`
      )
      .join('');

    zip.file(
      `ppt/slides/slide${idx + 1}.xml`,
      `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<p:sld xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main" xmlns:p="http://schemas.openxmlformats.org/presentationml/2006/main">
  <p:cSld>
    <p:spTree>
      <p:nvGrpSpPr><p:cNvPr id="1" name=""/><p:cNvGrpSpPr/><p:nvPr/></p:nvGrpSpPr>
      <p:grpSpPr/>
      <p:sp>
        <p:nvSpPr><p:cNvPr id="2" name="Title"/><p:cNvSpPr/><p:nvPr/></p:nvSpPr>
        <p:spPr><a:xfrm><a:off x="457200" y="365760"/><a:ext cx="8229600" cy="914400"/></a:xfrm><a:prstGeom prst="rect"><a:avLst/></a:prstGeom></p:spPr>
        <p:txBody><a:bodyPr/><a:lstStyle/><a:p><a:r><a:rPr lang="ko-KR" sz="3600" b="1"/><a:t>${escapeXml(slide.title)}</a:t></a:r></a:p></p:txBody>
      </p:sp>
      <p:sp>
        <p:nvSpPr><p:cNvPr id="3" name="Body"/><p:cNvSpPr/><p:nvPr/></p:nvSpPr>
        <p:spPr><a:xfrm><a:off x="457200" y="1463040"/><a:ext cx="8229600" cy="4800000"/></a:xfrm><a:prstGeom prst="rect"><a:avLst/></a:prstGeom></p:spPr>
        <p:txBody><a:bodyPr/><a:lstStyle/>${bulletXml || '<a:p><a:endParaRPr lang="ko-KR"/></a:p>'}</p:txBody>
      </p:sp>
    </p:spTree>
  </p:cSld>
</p:sld>`
    );
  });

  return zip.generateAsync({
    type: 'blob',
    mimeType: 'application/vnd.openxmlformats-officedocument.presentationml.presentation',
  });
}

// ==========================================
// 5. XMIND Import & Export
// ==========================================
interface XMindJsonTopic {
  id?: string;
  title?: string;
  children?: { attached?: XMindJsonTopic[] };
}

function fromXMindTopic(t: XMindJsonTopic): MindmapNode {
  return {
    id: t.id || `mm-${Math.random().toString(36).slice(2, 8)}`,
    text: t.title || '주제',
    children: (t.children?.attached ?? []).map(fromXMindTopic),
  };
}

function toXMindTopic(node: MindmapNode): XMindJsonTopic {
  return {
    id: node.id,
    title: node.text,
    ...(node.children.length > 0
      ? { children: { attached: node.children.map(toXMindTopic) } }
      : {}),
  };
}

export async function importXmind(buf: ArrayBuffer): Promise<MindmapNode> {
  const zip = await safeLoadZip(buf);
  const contentJson = zip.file('content.json');
  if (contentJson) {
    const parsed = JSON.parse(await safeReadZipText(contentJson)) as Array<{
      rootTopic?: XMindJsonTopic;
    }>;
    if (parsed[0]?.rootTopic) return fromXMindTopic(parsed[0].rootTopic);
  }
  const contentXml = zip.file('content.xml');
  if (contentXml) {
    const xml = parseXml(await safeReadZipText(contentXml));
    const rootTopic = xml.getElementsByTagName('topic')[0];
    if (rootTopic) {
      const convertXmlTopic = (el: Element): MindmapNode => {
        const titleEl = Array.from(el.children).find((c) => c.tagName === 'title');
        const childrenEl = Array.from(el.children).find((c) => c.tagName === 'children');
        const topicsEl = childrenEl
          ? Array.from(childrenEl.children).find((c) => c.tagName === 'topics')
          : undefined;
        const childTopics = topicsEl
          ? Array.from(topicsEl.children).filter((c) => c.tagName === 'topic')
          : [];
        return {
          id: el.getAttribute('id') || `mm-${Math.random().toString(36).slice(2, 8)}`,
          text: titleEl?.textContent || '주제',
          children: childTopics.map(convertXmlTopic),
        };
      };
      return convertXmlTopic(rootTopic);
    }
  }
  throw new Error('유효한 XMind(.xmind) 파일이 아닙니다.');
}

export async function exportXmind(root: MindmapNode): Promise<Blob> {
  const zip = new JSZip();
  const sheet = [
    {
      id: 'sheet-1',
      class: 'sheet',
      title: root.text,
      rootTopic: toXMindTopic(root),
    },
  ];
  zip.file('content.json', JSON.stringify(sheet, null, 2));
  zip.file(
    'manifest.json',
    JSON.stringify({ 'file-entries': { 'content.json': {}, 'metadata.json': {} } }, null, 2)
  );
  zip.file('metadata.json', JSON.stringify({ creator: { name: 'MaruWrite', version: '0.1.0' } }, null, 2));
  return zip.generateAsync({ type: 'blob', mimeType: 'application/vnd.xmind.workbook' });
}

// ==========================================
// 6. DRAWIO (.drawio) Import & Export
// ==========================================
export function importDrawio(xmlText: string): string {
  const xml = parseXml(xmlText);
  const cells = Array.from(xml.getElementsByTagName('mxCell'));
  const nodes = new Map<string, string>();
  const edges: Array<{ from: string; to: string; label: string }> = [];

  for (const c of cells) {
    const id = c.getAttribute('id') || '';
    const val = (c.getAttribute('value') || '').replace(/<[^>]+>/g, '').trim();
    if (c.getAttribute('vertex') === '1') {
      nodes.set(id, val || id);
    } else if (c.getAttribute('edge') === '1') {
      const source = c.getAttribute('source') || '';
      const target = c.getAttribute('target') || '';
      if (source && target) edges.push({ from: source, to: target, label: val });
    }
  }

  if (edges.length === 0 && nodes.size === 0) {
    return 'A[시작] --> B[Draw.io 다이어그램]';
  }
  const lines: string[] = [];
  for (const e of edges) {
    const fromLabel = nodes.get(e.from) || e.from;
    const toLabel = nodes.get(e.to) || e.to;
    const mid = e.label ? ` -->|${e.label}| ` : ' --> ';
    lines.push(`${e.from}[${fromLabel}]${mid}${e.to}[${toLabel}]`);
  }
  if (lines.length === 0) {
    for (const [id, label] of nodes.entries()) {
      lines.push(`${id}[${label}]`);
    }
  }
  return lines.join('\n');
}

export function exportDrawio(title: string, syntax: string): string {
  const { nodes, edges } = parseDiagramSyntax(syntax);
  const vertexXml = nodes
    .map(
      (n, idx) =>
        `        <mxCell id="n_${escapeXml(n.id)}" value="${escapeXml(n.label)}" style="rounded=1;whiteSpace=wrap;html=1;fillColor=#dae8fc;strokeColor=#6c8ebf;" vertex="1" parent="1">
          <mxGeometry x="${80 + (idx % 3) * 220}" y="${80 + Math.floor(idx / 3) * 120}" width="160" height="60" as="geometry"/>
        </mxCell>`
    )
    .join('\n');

  const edgeXml = edges
    .map(
      (e, idx) =>
        `        <mxCell id="e_${idx}" value="${escapeXml(e.label || '')}" style="edgeStyle=orthogonalEdgeStyle;rounded=0;orthogonalLoop=1;jettySize=auto;html=1;" edge="1" parent="1" source="n_${escapeXml(e.from)}" target="n_${escapeXml(e.to)}">
          <mxGeometry relative="1" as="geometry"/>
        </mxCell>`
    )
    .join('\n');

  return `<mxfile host="MaruWrite" agent="MaruWrite/0.1.0" version="24.0.0">
  <diagram id="diagram-1" name="${escapeXml(title)}">
    <mxGraphModel dx="1000" dy="600" grid="1" gridSize="10" guides="1" tooltips="1" connect="1" arrows="1" fold="1" page="1" pageScale="1" pageWidth="827" pageHeight="1169">
      <root>
        <mxCell id="0"/>
        <mxCell id="1" parent="0"/>
${vertexXml}
${edgeXml}
      </root>
    </mxGraphModel>
  </diagram>
</mxfile>`;
}

export function parseDiagramSyntax(syntax: string): {
  nodes: Array<{ id: string; label: string }>;
  edges: Array<{ from: string; to: string; label?: string }>;
} {
  const nodeMap = new Map<string, string>();
  const edges: Array<{ from: string; to: string; label?: string }> = [];

  const registerNode = (token: string): string => {
    const trimmed = token.trim();
    const m = trimmed.match(/^([A-Za-z0-9_-]+)\s*[\[\(\{](.+?)[\]\)\}]$/);
    if (m) {
      nodeMap.set(m[1], m[2].trim());
      return m[1];
    }
    const safeId = trimmed.replace(/[^A-Za-z0-9_-]/g, '_') || `node_${nodeMap.size + 1}`;
    if (!nodeMap.has(safeId)) nodeMap.set(safeId, trimmed);
    return safeId;
  };

  for (const rawLine of syntax.split(/\r?\n/)) {
    const line = rawLine.trim();
    if (!line || line.startsWith('%%') || /^(graph|flowchart)\s+/i.test(line)) continue;
    const edgeMatch = line.match(/^(.+?)\s*-->(?:\|([^|]+)\|)?\s*(.+)$/);
    if (edgeMatch) {
      const from = registerNode(edgeMatch[1]);
      const label = edgeMatch[2]?.trim();
      const to = registerNode(edgeMatch[3]);
      edges.push({ from, to, label });
    } else {
      registerNode(line);
    }
  }

  return {
    nodes: Array.from(nodeMap.entries()).map(([id, label]) => ({ id, label })),
    edges,
  };
}

// ==========================================
// 7. PDF Export (pdf-lib, 100% Local)
// ==========================================
export async function exportSimplePdf(title: string, content: string): Promise<Blob> {
  const pdfDoc = await PDFDocument.create();
  const font = await pdfDoc.embedFont(StandardFonts.Helvetica);
  const page = pdfDoc.addPage([595.28, 841.89]);
  const { height } = page.getSize();

  // Note: StandardFonts.Helvetica supports ASCII; Korean text is safely exported via Print-to-PDF HTML or ASCII fallback
  const sanitizeAscii = (s: string) => s.replace(/[^\x20-\x7E]/g, '?');
  page.drawText(sanitizeAscii(title), {
    x: 50,
    y: height - 60,
    size: 16,
    font,
    color: rgb(0.1, 0.1, 0.2),
  });

  const lines = content.split(/\r?\n/).slice(0, 42);
  let y = height - 90;
  for (const line of lines) {
    if (y < 50) break;
    page.drawText(sanitizeAscii(line.slice(0, 85)), {
      x: 50,
      y,
      size: 10,
      font,
      color: rgb(0.15, 0.15, 0.15),
    });
    y -= 16;
  }

  const bytes = await pdfDoc.save();
  return new Blob([bytes as BlobPart], { type: 'application/pdf' });
}

// ==========================================
// 8. Cross-Media Converters & Multi-File Combiner
// ==========================================
export function mindmapToMarkdown(node: MindmapNode, depth = 1): string {
  const prefix = depth <= 3 ? `${'#'.repeat(depth)} ` : `${'  '.repeat(depth - 4)}- `;
  const self = `${prefix}${node.text}${node.note ? `\n  > ${node.note}` : ''}`;
  const kids = node.children.map((c) => mindmapToMarkdown(c, depth + 1)).join('\n');
  return kids ? `${self}\n${kids}` : self;
}

export function mindmapToSlides(root: MindmapNode): SlideItem[] {
  const slides: SlideItem[] = [
    {
      id: `sl-${Date.now()}-0`,
      title: root.text,
      subtitle: '마인드맵에서 자동 생성된 프레젠테이션',
      bullets: root.children.map((c) => c.text),
      notes: '',
      theme: 'indigo',
    },
  ];
  root.children.forEach((branch, idx) => {
    slides.push({
      id: `sl-${Date.now()}-${idx + 1}`,
      title: branch.text,
      bullets:
        branch.children.length > 0
          ? branch.children.map((c) => c.text)
          : ['세부 내용을 입력하세요.'],
      notes: branch.note || '',
      theme: idx % 2 === 0 ? 'slate' : 'emerald',
    });
  });
  return slides;
}

export function markdownToSlides(title: string, md: string): SlideItem[] {
  const sections = md.split(/^##?\s+/m).filter((s) => s.trim().length > 0);
  if (sections.length === 0) {
    return [{ id: `sl-${Date.now()}`, title, bullets: [md.slice(0, 120)], notes: '', theme: 'indigo' }];
  }
  return sections.map((sec, idx) => {
    const lines = sec.split(/\r?\n/).map((l) => l.trim()).filter(Boolean);
    return {
      id: `sl-${Date.now()}-${idx}`,
      title: lines[0] || `${title} (${idx + 1})`,
      bullets: lines
        .slice(1)
        .map((l) => l.replace(/^[-*•]\s+/, ''))
        .slice(0, 6),
      notes: '',
      theme: idx === 0 ? 'indigo' : 'slate',
    };
  });
}

export function sheetToMarkdownTable(sheet: SheetData): string {
  const nonEmptyRows = sheet.cells.filter((r) => r.some((c) => c.trim() !== ''));
  if (nonEmptyRows.length === 0) return '_빈 시트_';
  const maxCols = Math.max(
    1,
    ...nonEmptyRows.map((r) => {
      let last = 0;
      r.forEach((c, idx) => {
        if (c.trim() !== '') last = idx + 1;
      });
      return last;
    })
  );
  const header = nonEmptyRows[0].slice(0, maxCols).map((c) => c || ' ');
  const sep = header.map(() => '---');
  const body = nonEmptyRows.slice(1).map((r) => r.slice(0, maxCols).map((c) => c || ' '));
  return [
    `| ${header.join(' | ')} |`,
    `| ${sep.join(' | ')} |`,
    ...body.map((r) => `| ${r.join(' | ')} |`),
  ].join('\n');
}

export function docToPlainMarkdown(doc: WorkspaceDoc): string {
  switch (doc.kind) {
    case 'document':
      return doc.content;
    case 'spreadsheet':
      return (doc.sheets ?? [])
        .map((s) => `### ${s.name}\n\n${sheetToMarkdownTable(s)}`)
        .join('\n\n');
    case 'presentation':
      return (doc.slides ?? [])
        .map(
          (s, i) =>
            `### 슬라이드 ${i + 1}: ${s.title}\n${s.bullets.map((b) => `- ${b}`).join('\n')}`
        )
        .join('\n\n');
    case 'mindmap':
      return doc.mindmap ? mindmapToMarkdown(doc.mindmap, 2) : doc.content;
    case 'diagram':
      return `\`\`\`mermaid\n${doc.diagram?.syntax ?? ''}\n\`\`\``;
    case 'pdf':
      return doc.pdf?.extractedText || doc.content || '_PDF 문서_';
  }
}

export function combineDocumentsToMarkdown(docs: WorkspaceDoc[], title = '통합 문서'): string {
  const parts = docs.map((d) => `## ${d.title} (${d.kind.toUpperCase()})\n\n${docToPlainMarkdown(d)}`);
  return `# ${title}\n\n> ${docs.length}개의 로컬 문서/시트/슬라이드/마인드맵/다이어그램을 하나로 통합했습니다.\n\n${parts.join('\n\n---\n\n')}`;
}

export function triggerDownload(blob: Blob, filename: string): void {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
