export type DocKind =
  | 'document'     // md, html, docx, hwpx, hwp
  | 'spreadsheet'  // xlsx, csv
  | 'presentation' // pptx
  | 'mindmap'      // xmind
  | 'diagram'      // drawio, mermaid
  | 'pdf';         // pdf

export type WritingMode =
  | 'admin'      // 행안부 공문서 / 행정 보고서
  | 'novel'      // 웹소설 / 창작 (Scrivener / Novelcrafter)
  | 'academic'   // 논문 / 학술
  | 'community'; // 커뮤니티 / 블로그 / 에세이

export interface SheetData {
  name: string;
  cells: string[][]; // row-major grid
  literalText?: boolean; // imported CSV values are data, not formulas
  literalCells?: Record<string, true>; // imported/explicit XLSX text, sparse zero-based row:column keys
}

export interface SlideItem {
  id: string;
  title: string;
  subtitle?: string;
  bullets: string[];
  notes: string;
  theme: 'indigo' | 'slate' | 'emerald' | 'amber' | 'paper';
}

export interface MindmapNode {
  id: string;
  text: string;
  note?: string;
  color?: string;
  children: MindmapNode[];
}

export interface DiagramData {
  syntax: string; // Mermaid-like or structured arrow syntax: A[시작] --> B[처리]
  rawDrawioXml?: string;
}

export interface PdfData {
  fileName: string;
  extractedText: string;
  dataUrl?: string; // local blob/data URL for native browser PDF preview
  pageCount?: number;
}

export interface NovelMeta {
  characters: string;
  worldbuilding: string;
  plotNotes: string;
  targetChars: number;
}

export interface WorkspaceDoc {
  id: string;
  title: string;
  kind: DocKind;
  writingMode: WritingMode;
  originalExt?: string;
  updatedAt: number;
  // Content payloads by kind
  content: string; // markdown/text for document, or text summary
  sheets?: SheetData[];
  slides?: SlideItem[];
  mindmap?: MindmapNode;
  diagram?: DiagramData;
  pdf?: PdfData;
  novelMeta?: NovelMeta;
  folder?: string;
}

export interface SkillDefinition {
  id: string;
  name: string;
  category: string;
  description: string;
  modes: WritingMode[];
  builtIn?: boolean;
  systemPrompt: string;
  userTemplate: string;
}

export type AIProviderId =
  | 'openrouter'
  | 'gemini'
  | 'openai'
  | 'anthropic'
  | 'ollama'
  | 'lmstudio'
  | 'bridge'
  | 'custom';

export interface AISettings {
  activeProvider: AIProviderId;
  model: string;
  customBaseUrl: string;
  ollamaUrl: string;
  lmStudioUrl: string;
  bridgeUrl: string;
  bridgeBackend: 'claude-code' | 'codex' | 'mcp';
  piiMaskingEnabled: boolean;
  autoDiffApproval: boolean;
  googleClientId: string;
}

export interface EncryptedSecrets {
  openrouterKey?: string;
  geminiKey?: string;
  openaiKey?: string;
  anthropicKey?: string;
  customKey?: string;
  bridgeToken?: string;
}

export interface RuleIssue {
  id: string;
  severity: 'error' | 'warning' | 'info';
  category: string;
  line?: number;
  message: string;
  suggestion?: string;
  autoFixable?: boolean;
}
