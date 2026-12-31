import React, { useEffect, useMemo, useRef, useState } from 'react';
import DOMPurify from 'dompurify';
import { marked } from 'marked';
import {
  AlertTriangle,
  BookOpen,
  CheckCircle2,
  Combine,
  Download,
  Eye,
  FileCode2,
  FileSpreadsheet,
  FileText,
  FileType2,
  FolderOpen,
  GitBranch,
  Network,
  PanelRightClose,
  PanelRightOpen,
  Plus,
  Presentation,
  Send,
  Settings,
  ShieldCheck,
  Sparkles,
  Trash2,
  Wand2,
} from 'lucide-react';
import type {
  AISettings,
  DocKind,
  EncryptedSecrets,
  SkillDefinition,
  SlideItem,
  WorkspaceDoc,
  WritingMode,
} from './types';
import {
  loadCustomSkills,
  loadDocs,
  loadSettings,
  saveCustomSkills,
  saveDocs,
  saveSettings,
} from './storage/localDb';
import { loadEncryptedSecrets, saveEncryptedSecrets } from './security/cryptoVault';
import { BUILT_IN_SKILLS } from './skills/builtInSkills';
import { auditDocument, autoFixAdminDocument } from './rules/adminDocRules';
import {
  docToPlainMarkdown,
  escapeHtml,
  exportDocx,
  exportHwpx,
  exportSimplePdf,
  importDocx,
  importDrawio,
  importHwpx,
  importLegacyHwp,
  importPptx,
  importXlsx,
  importXmind,
  markdownToSlides,
  parseCsv,
  MAX_CSV_BYTES,
  triggerDownload,
} from './formats/officeFormats';
import {
  exchangeOpenRouterOAuthCode,
  runAICompletion,
} from './ai/aiClient';
import {
  backupWorkspaceToDrive,
  extractGoogleTokenFromHash,
  restoreWorkspaceFromDrive,
} from './export/googleDrive';
import { SpreadsheetEditor } from './components/SpreadsheetEditor';
import { PresentationEditor } from './components/PresentationEditor';
import { MindmapEditor } from './components/MindmapEditor';
import { DiagramEditor } from './components/DiagramEditor';
import { PdfViewer } from './components/PdfViewer';
import { SettingsModal } from './components/SettingsModal';
import { CombineModal } from './components/CombineModal';
import { SkillsModal } from './components/SkillsModal';

const MODE_META: Record<WritingMode, { label: string; badge: string }> = {
  admin: { label: '행안부 공문서', badge: 'bg-sky-500/20 text-sky-300 border-sky-500/30' },
  novel: { label: '웹소설 · 창작', badge: 'bg-rose-500/20 text-rose-300 border-rose-500/30' },
  academic: { label: '논문 · 학술', badge: 'bg-violet-500/20 text-violet-300 border-violet-500/30' },
  community: { label: '커뮤니티 · 블로그', badge: 'bg-emerald-500/20 text-emerald-300 border-emerald-500/30' },
};

const KIND_ICON: Record<DocKind, React.FC<{ className?: string }>> = {
  document: FileText,
  spreadsheet: FileSpreadsheet,
  presentation: Presentation,
  mindmap: Network,
  diagram: GitBranch,
  pdf: FileType2,
};

export default function App() {
  const [docs, setDocs] = useState<WorkspaceDoc[]>(() => loadDocs());
  const [activeId, setActiveId] = useState<string>(() => loadDocs()[0]?.id ?? '');
  const [settings, setSettings] = useState<AISettings>(() => loadSettings());
  const [secrets, setSecrets] = useState<EncryptedSecrets>({});
  const [customSkills, setCustomSkills] = useState<SkillDefinition[]>(() => loadCustomSkills());
  const [googleToken, setGoogleToken] = useState<string | null>(null);

  // UI states
  const [viewMode, setViewMode] = useState<'edit' | 'split' | 'preview'>('split');
  const [rightOpen, setRightOpen] = useState(() => window.matchMedia('(min-width: 1024px)').matches);
  const [leftOpen, setLeftOpen] = useState(false);
  const [exportError, setExportError] = useState('');
  const [exportingPdf, setExportingPdf] = useState(false);
  const [rightTab, setRightTab] = useState<'ai' | 'rules' | 'novel'>('ai');
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [combineOpen, setCombineOpen] = useState(false);
  const [skillsOpen, setSkillsOpen] = useState(false);
  const [toast, setToast] = useState<string>('');

  // AI Panel states
  const [aiPrompt, setAiPrompt] = useState('');
  const [aiLoading, setAiLoading] = useState(false);
  const [aiOutput, setAiOutput] = useState<{
    text: string;
    provider: string;
    piiCount: number;
  } | null>(null);
  const [aiError, setAiError] = useState('');

  const fileInputRef = useRef<HTMLInputElement>(null);

  const allSkills = useMemo(() => [...BUILT_IN_SKILLS, ...customSkills], [customSkills]);
  const activeDoc = useMemo(
    () => docs.find((d) => d.id === activeId) ?? docs[0],
    [docs, activeId]
  );

  const notify = (msg: string) => {
    setToast(msg);
    setTimeout(() => setToast(''), 3200);
  };

  // Persist docs & settings locally
  useEffect(() => {
    saveDocs(docs);
  }, [docs]);

  useEffect(() => {
    saveSettings(settings);
  }, [settings]);

  useEffect(() => {
    saveCustomSkills(customSkills);
  }, [customSkills]);

  // Load encrypted vault & handle OAuth callbacks (OpenRouter PKCE / Google Drive)
  useEffect(() => {
    void (async () => {
      const vault = await loadEncryptedSecrets<EncryptedSecrets>('');
      if (vault.data) setSecrets(vault.data);

      // Handle Google Drive token from URL hash
      const gToken = extractGoogleTokenFromHash();
      if (gToken) {
        setGoogleToken(gToken);
        notify('Google Drive 계정이 연결되었습니다.');
      }

      // Handle OpenRouter OAuth PKCE callback ?code=...
      const params = new URLSearchParams(window.location.search);
      const code = params.get('code');
      if (code && sessionStorage.getItem('maruwrite_or_pkce_verifier')) {
        // Always strip OAuth code from URL immediately
        history.replaceState(null, '', window.location.pathname);
        try {
          const apiKey = await exchangeOpenRouterOAuthCode(code);
          const nextSecrets = { ...(vault.data ?? {}), openrouterKey: apiKey };
          setSecrets(nextSecrets);
          await saveEncryptedSecrets(nextSecrets, '');
          setSettings((prev) => ({ ...prev, activeProvider: 'openrouter' }));
          notify('OpenRouter OAuth 연결 완료! (AES-256-GCM 암호화 저장됨)');
        } catch (err) {
          notify(err instanceof Error ? err.message : 'OpenRouter 연결 실패');
        }
      }
    })();
  }, []);

  const updateActiveDoc = (patch: Partial<WorkspaceDoc>) => {
    if (!activeDoc) return;
    setDocs((prev) =>
      prev.map((d) => (d.id === activeDoc.id ? { ...d, ...patch, updatedAt: Date.now() } : d))
    );
  };

  const addNewDoc = (kind: DocKind, mode: WritingMode = 'admin') => {
    const id = `doc-${Date.now()}`;
    const base: WorkspaceDoc = {
      id,
      title:
        kind === 'document'
          ? '새 문서'
          : kind === 'spreadsheet'
          ? '새 스프레드시트.xlsx'
          : kind === 'presentation'
          ? '새 프레젠테이션.pptx'
          : kind === 'mindmap'
          ? '새 마인드맵.xmind'
          : kind === 'diagram'
          ? '새 다이어그램.drawio'
          : '새 PDF 노트.pdf',
      kind,
      writingMode: mode,
      updatedAt: Date.now(),
      content: kind === 'document' ? '# 새 문서\n\n내용을 입력하세요.\n' : '',
      ...(kind === 'spreadsheet'
        ? {
            sheets: [
              {
                name: 'Sheet1',
                cells: Array.from({ length: 10 }, () => Array(6).fill('')),
              },
            ],
          }
        : {}),
      ...(kind === 'presentation'
        ? {
            slides: [
              {
                id: `sl-${Date.now()}`,
                title: '새 슬라이드',
                bullets: ['핵심 포인트 1', '핵심 포인트 2'],
                notes: '',
                theme: 'indigo',
              },
            ],
          }
        : {}),
      ...(kind === 'mindmap'
        ? {
            mindmap: {
              id: 'root',
              text: '중심 주제',
              children: [
                { id: 'c1', text: '가지 1', children: [] },
                { id: 'c2', text: '가지 2', children: [] },
              ],
            },
          }
        : {}),
      ...(kind === 'diagram'
        ? {
            diagram: {
              syntax: 'A[시작] --> B[핵심 처리]\nB --> C[결과 출력]',
            },
          }
        : {}),
      ...(kind === 'pdf'
        ? { pdf: { fileName: 'untitled.pdf', extractedText: '' } }
        : {}),
    };
    setDocs((prev) => [base, ...prev]);
    setActiveId(id);
    setLeftOpen(false);
  };

  const deleteDoc = (id: string) => {
    if (docs.length <= 1) return;
    const next = docs.filter((d) => d.id !== id);
    setDocs(next);
    if (activeId === id) setActiveId(next[0].id);
  };

  // Universal Local File Importer (100% browser-side, zero upload)
  const handleImportFiles = async (files: FileList | null) => {
    if (!files || files.length === 0) return;
    for (const file of Array.from(files)) {
      const ext = file.name.split('.').pop()?.toLowerCase() ?? '';
      try {
        const id = `imp-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
        let newDoc: WorkspaceDoc | null = null;

        if (ext === 'md' || ext === 'txt') {
          const text = await file.text();
          newDoc = { id, title: file.name, kind: 'document', writingMode: 'community', originalExt: ext, updatedAt: Date.now(), content: text };
        } else if (ext === 'html' || ext === 'htm') {
          const raw = await file.text();
          const clean = DOMPurify.sanitize(raw, { ALLOWED_TAGS: [] });
          newDoc = { id, title: file.name, kind: 'document', writingMode: 'community', originalExt: ext, updatedAt: Date.now(), content: clean.trim() || raw };
        } else if (ext === 'docx') {
          const text = await importDocx(await file.arrayBuffer());
          newDoc = { id, title: file.name, kind: 'document', writingMode: 'admin', originalExt: ext, updatedAt: Date.now(), content: text };
        } else if (ext === 'hwpx') {
          const text = await importHwpx(await file.arrayBuffer());
          newDoc = { id, title: file.name, kind: 'document', writingMode: 'admin', originalExt: ext, updatedAt: Date.now(), content: text };
        } else if (ext === 'hwp') {
          const text = await importLegacyHwp(await file.arrayBuffer());
          newDoc = { id, title: file.name, kind: 'document', writingMode: 'admin', originalExt: ext, updatedAt: Date.now(), content: text };
        } else if (ext === 'csv') {
          if (file.size > MAX_CSV_BYTES) throw new Error('CSV 크기가 안전 한도(1MB)를 초과했습니다.');
          const sheet = parseCsv(new TextDecoder('utf-8', { fatal: true, ignoreBOM: true }).decode(await file.arrayBuffer()));
          newDoc = { id, title: file.name, kind: 'spreadsheet', writingMode: 'admin', originalExt: ext, updatedAt: Date.now(), content: '', sheets: [sheet] };
        } else if (ext === 'xlsx') {
          const sheets = await importXlsx(await file.arrayBuffer());
          newDoc = { id, title: file.name, kind: 'spreadsheet', writingMode: 'admin', originalExt: ext, updatedAt: Date.now(), content: '', sheets };
        } else if (ext === 'pptx') {
          const slides = await importPptx(await file.arrayBuffer());
          newDoc = { id, title: file.name, kind: 'presentation', writingMode: 'community', originalExt: ext, updatedAt: Date.now(), content: '', slides };
        } else if (ext === 'xmind') {
          const mindmap = await importXmind(await file.arrayBuffer());
          newDoc = { id, title: file.name, kind: 'mindmap', writingMode: 'community', originalExt: ext, updatedAt: Date.now(), content: '', mindmap };
        } else if (ext === 'drawio' || ext === 'dio' || ext === 'xml') {
          const syntax = importDrawio(await file.text());
          newDoc = { id, title: file.name, kind: 'diagram', writingMode: 'academic', originalExt: ext, updatedAt: Date.now(), content: '', diagram: { syntax } };
        } else if (ext === 'pdf') {
          const blobUrl = URL.createObjectURL(file);
          newDoc = {
            id,
            title: file.name,
            kind: 'pdf',
            writingMode: 'academic',
            originalExt: ext,
            updatedAt: Date.now(),
            content: '',
            pdf: {
              fileName: file.name,
              dataUrl: blobUrl,
              extractedText: `PDF 파일(${file.name}, ${(file.size / 1024).toFixed(1)} KB)이 100% 로컬 세션으로 열렸습니다.\n필요한 발췌 내용이나 요약을 이곳에 적어 다른 문서와 통합하거나 AI 스킬을 적용할 수 있습니다.`,
            },
          };
        } else {
          notify(`지원하지 않는 확장자입니다: .${ext}`);
          continue;
        }

        if (newDoc) {
          setDocs((prev) => [newDoc!, ...prev]);
          setActiveId(newDoc.id);
          setLeftOpen(false);
          notify(`로컬에서 불러옴: ${file.name}`);
        }
      } catch (err) {
        notify(`파일 열기 오류 (${file.name}): ${err instanceof Error ? err.message : String(err)}`);
      }
    }
  };

  // Rules audit for document mode
  const ruleIssues = useMemo(() => {
    if (!activeDoc || activeDoc.kind !== 'document') return [];
    return auditDocument(activeDoc.content, activeDoc.writingMode);
  }, [activeDoc]);

  // Sanitized Markdown preview HTML (strict XSS lockdown)
  const previewHtml = useMemo(() => {
    if (!activeDoc || activeDoc.kind !== 'document') return '';
    const rawHtml = marked.parse(activeDoc.content, { async: false }) as string;
    return DOMPurify.sanitize(rawHtml, {
      FORBID_TAGS: ['script', 'iframe', 'object', 'embed', 'form', 'style'],
      FORBID_ATTR: ['onerror', 'onload', 'onclick', 'onmouseover'],
    });
  }, [activeDoc]);

  // Execute AI or Skill
  const executeAI = async (systemPrompt: string, userPrompt: string) => {
    setAiLoading(true);
    setAiError('');
    try {
      const res = await runAICompletion({
        settings,
        secrets,
        systemPrompt,
        userPrompt,
      });
      setAiOutput({
        text: res.text,
        provider: res.providerLabel,
        piiCount: res.piiMaskedCount,
      });
      setRightOpen(true);
      setRightTab('ai');
    } catch (err) {
      setAiError(err instanceof Error ? err.message : String(err));
    } finally {
      setAiLoading(false);
    }
  };

  const handleRunSkill = (skill: SkillDefinition) => {
    if (!activeDoc) return;
    const body = docToPlainMarkdown(activeDoc);
    const novelContext =
      activeDoc.writingMode === 'novel' && activeDoc.novelMeta
        ? `\n\n[참고 설정]\n- 캐릭터: ${activeDoc.novelMeta.characters}\n- 세계관: ${activeDoc.novelMeta.worldbuilding}\n- 플롯: ${activeDoc.novelMeta.plotNotes}`
        : '';
    const userPrompt = skill.userTemplate.replace('{{content}}', body + novelContext);
    void executeAI(skill.systemPrompt, userPrompt);
  };

  const handleCustomAiSend = () => {
    if (!activeDoc || !aiPrompt.trim()) return;
    const body = docToPlainMarkdown(activeDoc);
    const sys = `당신은 MaruWrite의 한국어 글쓰기·오피스 AI 어시스턴트입니다. 현재 문서 유형은 "${activeDoc.kind}", 글쓰기 모드는 "${MODE_META[activeDoc.writingMode].label}"입니다.`;
    void executeAI(sys, `${aiPrompt.trim()}\n\n--- 현재 문서 내용 ---\n${body}`);
    setAiPrompt('');
  };

  // Document Exporters
  const exportDocFile = async (format: 'md' | 'html' | 'docx' | 'hwpx' | 'pdf') => {
    if (!activeDoc) return;
    setExportError('');
    setToast('');
    if (format === 'pdf') setExportingPdf(true);
    const baseName = activeDoc.title.replace(/\.[^.]+$/, '');
    const md = docToPlainMarkdown(activeDoc);
    try {
      if (format === 'md') {
        triggerDownload(new Blob([md], { type: 'text/markdown;charset=utf-8' }), `${baseName}.md`);
      } else if (format === 'html') {
        const safeTitle = escapeHtml(baseName);
        const html = `<!doctype html><html lang="ko"><head><meta charset="utf-8"><meta http-equiv="Content-Security-Policy" content="default-src 'none'; style-src 'unsafe-inline'; img-src data:;"><title>${safeTitle}</title><style>body{max-width:800px;margin:40px auto;font-family:sans-serif;line-height:1.7;padding:0 20px;}</style></head><body>${previewHtml}</body></html>`;
        triggerDownload(new Blob([html], { type: 'text/html;charset=utf-8' }), `${baseName}.html`);
      } else if (format === 'docx') {
        triggerDownload(await exportDocx(activeDoc.title, md), `${baseName}.docx`);
      } else if (format === 'hwpx') {
        triggerDownload(await exportHwpx(activeDoc.title, md), `${baseName}.hwpx`);
      } else if (format === 'pdf') {
        triggerDownload(await exportSimplePdf(activeDoc.title, md), `${baseName}.pdf`);
      }
      notify(`${baseName}.${format} 로컬 내보내기 완료`);
    } catch (error) {
      const detail = error instanceof Error && /[가-힣]/.test(error.message) ? error.message : '내보내기 자료를 준비하지 못했습니다. 다시 시도하거나 Markdown으로 저장하세요.';
      setExportError(`${format.toUpperCase()} 파일을 저장하지 못했습니다. 원본 문서는 유지됩니다. ${detail}`);
    } finally {
      if (format === 'pdf') setExportingPdf(false);
    }
  };

  const charCount = activeDoc?.content.length ?? 0;
  const charCountNoSpace = activeDoc?.content.replace(/\s+/g, '').length ?? 0;
  const manuscriptPages = (charCount / 200).toFixed(1);

  return (
    <div
      className="h-screen flex flex-col bg-slate-950 text-slate-100 overflow-hidden"
      onDragOver={(e) => e.preventDefault()}
      onDrop={(e) => {
        e.preventDefault();
        void handleImportFiles(e.dataTransfer.files);
      }}
    >
      {/* Top Bar */}
      <header className="min-h-12 shrink-0 border-b border-slate-800 bg-slate-900/90 px-3 py-1 flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2.5">
          <div className="w-7 h-7 rounded-lg bg-indigo-600 flex items-center justify-center font-bold text-sm text-white shadow">
            M
          </div>
          <span className="font-bold tracking-tight text-sm text-white">MaruWrite</span>
          <span className="hidden sm:inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-medium bg-emerald-500/15 text-emerald-300 border border-emerald-500/30">
            <ShieldCheck className="w-3 h-3" /> 100% LOCAL · Apache-2.0
          </span>
        </div>

        <div className="flex flex-wrap items-center gap-1.5 text-xs">
          <button type="button" onClick={() => { setLeftOpen(v => !v); setRightOpen(false); }} aria-expanded={leftOpen} aria-label="바인더 열기/닫기" className="md:hidden px-2 py-1.5 rounded-lg bg-slate-800 text-slate-200">바인더</button>
          <input
            ref={fileInputRef}
            type="file"
            multiple
            accept=".md,.txt,.html,.htm,.docx,.hwpx,.hwp,.xlsx,.csv,.pptx,.xmind,.drawio,.dio,.pdf"
            onChange={(e) => {
              void handleImportFiles(e.target.files);
              e.target.value = '';
            }}
            className="hidden"
          />
          <button
            onClick={() => fileInputRef.current?.click()}
            aria-label="로컬 파일 열기"
            className="px-2.5 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-200 flex items-center gap-1.5"
          >
            <FolderOpen className="w-3.5 h-3.5 text-sky-400" />
            <span className="hidden md:inline">로컬 파일 열기</span>
          </button>
          <button
            onClick={() => setCombineOpen(true)}
            className="px-2.5 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-200 flex items-center gap-1.5"
          >
            <Combine className="w-3.5 h-3.5 text-indigo-400" />
            <span className="hidden md:inline">다중 통합</span>
          </button>
          <button
            onClick={() => setSkillsOpen(true)}
            className="px-2.5 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-200 flex items-center gap-1.5"
          >
            <Sparkles className="w-3.5 h-3.5 text-amber-400" />
            <span className="hidden md:inline">스킬 ({allSkills.length})</span>
          </button>
          <button
            onClick={() => setSettingsOpen(true)}
            className="px-2.5 py-1.5 rounded-lg bg-indigo-600/80 hover:bg-indigo-500 text-white flex items-center gap-1.5"
          >
            <Settings className="w-3.5 h-3.5" />
            <span className="hidden sm:inline">AI · 보안 · 드라이브</span>
          </button>
          <button
            onClick={() => { setRightOpen(v => !v); setLeftOpen(false); }}
            className="p-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-300"
            title="우측 패널 열기/닫기"
            aria-label="우측 패널 열기/닫기"
            aria-expanded={rightOpen}
          >
            {rightOpen ? <PanelRightClose className="w-4 h-4" /> : <PanelRightOpen className="w-4 h-4" />}
          </button>
        </div>
      </header>

      {/* Main 3-Pane Body */}
      <div className="relative flex-1 flex min-h-0">
        {/* Left Binder Sidebar */}
        <aside className={`${leftOpen ? "flex" : "hidden"} md:flex absolute md:static inset-y-0 left-0 z-20 w-60 max-w-full shrink-0 border-r border-slate-800 bg-slate-900 md:bg-slate-900/50 flex-col`}>
          <div className="p-2.5 border-b border-slate-800 space-y-2">
            <div className="text-[11px] font-semibold text-slate-400 uppercase tracking-wider px-1">
              새로 만들기
            </div>
            <div className="grid grid-cols-3 gap-1 text-[11px]">
              <button onClick={() => addNewDoc('document', 'admin')} className="p-1.5 rounded bg-slate-800 hover:bg-slate-700 flex flex-col items-center gap-0.5 text-slate-200">
                <FileText className="w-3.5 h-3.5 text-sky-400" /> 문서
              </button>
              <button onClick={() => addNewDoc('spreadsheet')} className="p-1.5 rounded bg-slate-800 hover:bg-slate-700 flex flex-col items-center gap-0.5 text-slate-200">
                <FileSpreadsheet className="w-3.5 h-3.5 text-emerald-400" /> 시트
              </button>
              <button onClick={() => addNewDoc('presentation')} className="p-1.5 rounded bg-slate-800 hover:bg-slate-700 flex flex-col items-center gap-0.5 text-slate-200">
                <Presentation className="w-3.5 h-3.5 text-amber-400" /> 슬라이드
              </button>
              <button onClick={() => addNewDoc('mindmap')} className="p-1.5 rounded bg-slate-800 hover:bg-slate-700 flex flex-col items-center gap-0.5 text-slate-200">
                <Network className="w-3.5 h-3.5 text-cyan-400" /> 마인드맵
              </button>
              <button onClick={() => addNewDoc('diagram')} className="p-1.5 rounded bg-slate-800 hover:bg-slate-700 flex flex-col items-center gap-0.5 text-slate-200">
                <GitBranch className="w-3.5 h-3.5 text-violet-400" /> 다이어그램
              </button>
              <button onClick={() => fileInputRef.current?.click()} className="p-1.5 rounded bg-slate-800 hover:bg-slate-700 flex flex-col items-center gap-0.5 text-slate-200">
                <Plus className="w-3.5 h-3.5 text-rose-400" /> PDF/한글
              </button>
            </div>
          </div>

          <div className="flex-1 overflow-y-auto p-2 space-y-1">
            <div className="text-[11px] font-semibold text-slate-500 px-2 py-1">
              바인더 ({docs.length})
            </div>
            {docs.map((d) => {
              const Icon = KIND_ICON[d.kind];
              const isActive = d.id === activeDoc?.id;
              return (
                <div
                  key={d.id}
                  onClick={() => { setActiveId(d.id); setLeftOpen(false); }}
                  className={`group flex items-center justify-between gap-2 px-2.5 py-2 rounded-lg cursor-pointer text-xs transition ${
                    isActive
                      ? 'bg-indigo-600/20 text-white border border-indigo-500/40'
                      : 'text-slate-300 hover:bg-slate-800/70 border border-transparent'
                  }`}
                >
                  <div className="flex items-center gap-2 min-w-0">
                    <Icon className="w-3.5 h-3.5 shrink-0 text-slate-400" />
                    <div className="truncate">
                      <div className="truncate font-medium">{d.title}</div>
                      {d.kind === 'document' && (
                        <div className="text-[10px] text-slate-500">
                          {MODE_META[d.writingMode].label}
                        </div>
                      )}
                    </div>
                  </div>
                  {docs.length > 1 && (
                    <button
                      onClick={(e) => {
                        e.stopPropagation();
                        deleteDoc(d.id);
                      }}
                      className="hidden group-hover:block p-1 text-slate-500 hover:text-rose-400"
                    >
                      <Trash2 className="w-3 h-3" />
                    </button>
                  )}
                </div>
              );
            })}
          </div>

          <div className="p-2.5 border-t border-slate-800 text-[10px] text-slate-500 leading-relaxed">
            파일을 창에 드래그&amp;드롭하면<br />
            <span className="text-slate-400">docx·xlsx·pptx·hwpx·hwp·pdf·xmind·drawio</span><br />
            를 100% 로컬에서 바로 엽니다.
          </div>
        </aside>

        {/* Center Editor Area */}
        <main className="flex-1 flex flex-col min-w-0 bg-slate-950">
          {activeDoc && (
            <>
              {/* Active Doc Header */}
              <div className="px-4 py-2 border-b border-slate-800 bg-slate-900/40 flex flex-wrap items-center justify-between gap-2">
                <input
                  value={activeDoc.title}
                  onChange={(e) => updateActiveDoc({ title: e.target.value })}
                  className="bg-transparent text-sm font-semibold text-white focus:outline-none border-b border-transparent focus:border-indigo-500 min-w-0 w-full sm:w-auto flex-1"
                />

                {activeDoc.kind === 'document' && (
                  <div className="flex flex-wrap items-center gap-1.5 text-xs">
                    <select
                      value={activeDoc.writingMode}
                      onChange={(e) =>
                        updateActiveDoc({ writingMode: e.target.value as WritingMode })
                      }
                      className={`px-2 py-1 rounded-lg border text-xs font-medium bg-slate-950 ${MODE_META[activeDoc.writingMode].badge}`}
                    >
                      <option value="admin">행안부 공문서 모드</option>
                      <option value="novel">웹소설 · 창작 모드</option>
                      <option value="academic">논문 · 학술 모드</option>
                      <option value="community">커뮤니티 · 블로그 모드</option>
                    </select>

                    <div className="flex rounded-lg bg-slate-900 border border-slate-800 p-0.5">
                      <button
                        onClick={() => setViewMode('edit')}
                        className={`px-2 py-0.5 rounded ${viewMode === 'edit' ? 'bg-slate-700 text-white' : 'text-slate-400'}`}
                      >
                        편집
                      </button>
                      <button
                        onClick={() => setViewMode('split')}
                        className={`px-2 py-0.5 rounded ${viewMode === 'split' ? 'bg-slate-700 text-white' : 'text-slate-400'}`}
                      >
                        분할
                      </button>
                      <button
                        onClick={() => setViewMode('preview')}
                        className={`px-2 py-0.5 rounded ${viewMode === 'preview' ? 'bg-slate-700 text-white' : 'text-slate-400'}`}
                      >
                        <Eye className="w-3.5 h-3.5" />
                      </button>
                    </div>

                    <button
                      onClick={() => {
                        const slides = markdownToSlides(activeDoc.title, activeDoc.content);
                        const id = `sl-conv-${Date.now()}`;
                        setDocs((prev) => [
                          {
                            id,
                            title: `${activeDoc.title} (슬라이드).pptx`,
                            kind: 'presentation',
                            writingMode: activeDoc.writingMode,
                            updatedAt: Date.now(),
                            content: '',
                            slides,
                          },
                          ...prev,
                        ]);
                        setActiveId(id);
                        notify('문서를 프레젠테이션 슬라이드로 변환했습니다.');
                      }}
                      className="px-2 py-1 rounded bg-amber-600/20 border border-amber-500/40 text-amber-300 hover:bg-amber-600/30"
                    >
                      → 슬라이드
                    </button>

                    <div className="flex flex-wrap items-center gap-1">
                      {(['hwpx', 'docx', 'md', 'html', 'pdf'] as const).map((fmt) => (
                        <button
                          key={fmt}
                          onClick={() => void exportDocFile(fmt)}
                          disabled={fmt === "pdf" && exportingPdf}
                          title={fmt === "pdf" ? "텍스트 PDF 내보내기 (원본 PDF 레이아웃 재현 아님)" : undefined}
                          className="px-2 py-1 rounded bg-slate-800 hover:bg-slate-700 text-slate-200 flex items-center gap-0.5 uppercase text-[10px]"
                        >
                          <Download className="w-3 h-3" />
                          {fmt === "pdf" && exportingPdf ? "저장 중" : fmt}
                        </button>
                      ))}
                    </div>
                  </div>
                )}
              </div>

              {/* Format-Specific Editor */}
              <div className="flex-1 min-h-0">
                {activeDoc.kind === 'document' && (
                  <div className="h-full flex flex-col">
                    <div
                      className={`flex-1 min-h-0 grid ${
                        viewMode === 'split' ? 'grid-cols-1 lg:grid-cols-2' : 'grid-cols-1'
                      }`}
                    >
                      {viewMode !== 'preview' && (
                        <textarea
                          value={activeDoc.content}
                          onChange={(e) => updateActiveDoc({ content: e.target.value })}
                          className="w-full h-full p-6 bg-slate-950 text-slate-100 text-sm leading-7 font-sans focus:outline-none resize-none border-r border-slate-800"
                          placeholder="여기에 글을 쓰거나, 로컬 파일(.docx, .hwpx, .hwp, .md)을 열어 편집하세요..."
                        />
                      )}
                      {viewMode !== 'edit' && (
                        <div
                          className="h-full overflow-y-auto p-6 prose-preview bg-slate-900/20"
                          dangerouslySetInnerHTML={{ __html: previewHtml }}
                        />
                      )}
                    </div>

                    {/* Bottom Status Bar */}
                    <div className="h-8 shrink-0 px-4 border-t border-slate-800 bg-slate-900/60 flex items-center justify-between text-[11px] text-slate-400">
                      <div className="flex items-center gap-4">
                        <span>공백 포함 {charCount.toLocaleString()}자</span>
                        <span>공백 제외 {charCountNoSpace.toLocaleString()}자</span>
                        <span>원고지 {manuscriptPages}매</span>
                      </div>
                      <div className="flex items-center gap-2">
                        {ruleIssues.length > 0 ? (
                          <button
                            onClick={() => {
                              setRightOpen(true);
                              setRightTab('rules');
                            }}
                            className="text-amber-300 hover:underline flex items-center gap-1"
                          >
                            <AlertTriangle className="w-3.5 h-3.5" /> 규칙 점검 {ruleIssues.length}건
                          </button>
                        ) : (
                          <span className="text-emerald-400 flex items-center gap-1">
                            <CheckCircle2 className="w-3.5 h-3.5" /> 규칙 통과
                          </span>
                        )}
                      </div>
                    </div>
                  </div>
                )}

                {activeDoc.kind === 'spreadsheet' && (
                  <SpreadsheetEditor
                    title={activeDoc.title}
                    sheets={activeDoc.sheets ?? [{ name: 'Sheet1', cells: [['']] }]}
                    onChange={(sheets) => updateActiveDoc({ sheets })}
                    onConvertToDoc={(markdown, title) => {
                      const id = `doc-${Date.now()}`;
                      setDocs((prev) => [
                        { id, title, kind: 'document', writingMode: 'admin', updatedAt: Date.now(), content: markdown },
                        ...prev,
                      ]);
                      setActiveId(id);
                    }}
                  />
                )}

                {activeDoc.kind === 'presentation' && (
                  <PresentationEditor
                    title={activeDoc.title}
                    slides={activeDoc.slides ?? []}
                    onChange={(slides: SlideItem[]) => updateActiveDoc({ slides })}
                  />
                )}

                {activeDoc.kind === 'mindmap' && activeDoc.mindmap && (
                  <MindmapEditor
                    title={activeDoc.title}
                    root={activeDoc.mindmap}
                    onChange={(mindmap) => updateActiveDoc({ mindmap })}
                    onConvertToDoc={(markdown, title) => {
                      const id = `doc-${Date.now()}`;
                      setDocs((prev) => [
                        { id, title, kind: 'document', writingMode: 'community', updatedAt: Date.now(), content: markdown },
                        ...prev,
                      ]);
                      setActiveId(id);
                    }}
                    onConvertToSlides={(slides, title) => {
                      const id = `sl-${Date.now()}`;
                      setDocs((prev) => [
                        { id, title: `${title}.pptx`, kind: 'presentation', writingMode: 'community', updatedAt: Date.now(), content: '', slides },
                        ...prev,
                      ]);
                      setActiveId(id);
                    }}
                  />
                )}

                {activeDoc.kind === 'diagram' && (
                  <DiagramEditor
                    title={activeDoc.title}
                    syntax={activeDoc.diagram?.syntax ?? ''}
                    onChange={(syntax) => updateActiveDoc({ diagram: { syntax } })}
                  />
                )}

                {activeDoc.kind === 'pdf' && activeDoc.pdf && (
                  <PdfViewer
                    title={activeDoc.title}
                    pdf={activeDoc.pdf}
                    onUpdateText={(extractedText) =>
                      updateActiveDoc({ pdf: { ...activeDoc.pdf!, extractedText } })
                    }
                    onConvertToDoc={(markdown, title) => {
                      const id = `doc-${Date.now()}`;
                      setDocs((prev) => [
                        { id, title, kind: 'document', writingMode: 'academic', updatedAt: Date.now(), content: markdown },
                        ...prev,
                      ]);
                      setActiveId(id);
                    }}
                  />
                )}
              </div>
            </>
          )}
        </main>

        {/* Right AI / Rules / Novel Meta Panel */}
        {rightOpen && (
          <aside className="absolute lg:static inset-y-0 right-0 z-20 w-80 max-w-full shrink-0 border-l border-slate-800 bg-slate-900 lg:bg-slate-900/50 flex flex-col">
            <div className="flex border-b border-slate-800 text-xs">
              <button
                onClick={() => setRightTab('ai')}
                className={`flex-1 py-2.5 font-medium flex items-center justify-center gap-1 border-b-2 ${
                  rightTab === 'ai' ? 'border-indigo-500 text-indigo-300' : 'border-transparent text-slate-400'
                }`}
              >
                <Sparkles className="w-3.5 h-3.5" /> AI · 스킬
              </button>
              <button
                onClick={() => setRightTab('rules')}
                className={`flex-1 py-2.5 font-medium flex items-center justify-center gap-1 border-b-2 ${
                  rightTab === 'rules' ? 'border-amber-500 text-amber-300' : 'border-transparent text-slate-400'
                }`}
              >
                <FileCode2 className="w-3.5 h-3.5" /> 규칙 ({ruleIssues.length})
              </button>
              {activeDoc?.writingMode === 'novel' && (
                <button
                  onClick={() => setRightTab('novel')}
                  className={`flex-1 py-2.5 font-medium flex items-center justify-center gap-1 border-b-2 ${
                    rightTab === 'novel' ? 'border-rose-500 text-rose-300' : 'border-transparent text-slate-400'
                  }`}
                >
                  <BookOpen className="w-3.5 h-3.5" /> 설정집
                </button>
              )}
            </div>

            {rightTab === 'ai' && (
              <div className="flex-1 flex flex-col min-h-0 p-3 gap-3 text-xs">
                <div className="flex items-center justify-between text-[11px] text-slate-400">
                  <span>제공자: <strong className="text-slate-200">{settings.activeProvider}</strong></span>
                  <span className={settings.piiMaskingEnabled ? 'text-emerald-400' : 'text-amber-400'}>
                    {settings.piiMaskingEnabled ? 'PII 마스킹 ON' : 'PII 마스킹 OFF'}
                  </span>
                </div>

                {/* Quick Skill Chips */}
                <div className="flex flex-wrap gap-1">
                  {allSkills.slice(0, 6).map((s) => (
                    <button
                      key={s.id}
                      disabled={aiLoading}
                      onClick={() => handleRunSkill(s)}
                      className="px-2 py-1 rounded-md bg-slate-800 hover:bg-indigo-600/40 border border-slate-700 text-[11px] text-slate-200 transition"
                    >
                      {s.name.split(' (')[0]}
                    </button>
                  ))}
                </div>

                {/* AI Output / Approval Card */}
                <div className="flex-1 overflow-y-auto rounded-xl bg-slate-950 border border-slate-800 p-3 space-y-2.5">
                  {aiLoading && (
                    <div className="text-indigo-300 animate-pulse">AI가 로컬 보호 모드로 응답을 생성 중입니다...</div>
                  )}
                  {aiError && (
                    <div className="p-2.5 rounded-lg bg-rose-950/60 border border-rose-700/60 text-rose-200 leading-relaxed">
                      {aiError}
                    </div>
                  )}
                  {!aiLoading && !aiOutput && !aiError && (
                    <div className="text-slate-500 leading-relaxed space-y-1.5">
                      <p>상단 스킬 버튼을 누르거나 아래에 지시를 입력하면 현재 문서/시트/마인드맵을 바탕으로 AI가 도와줍니다.</p>
                      <p>AI 결과는 자동으로 원고를 덮어쓰지 않으며, 검토 후 직접 적용할 수 있습니다.</p>
                    </div>
                  )}
                  {aiOutput && (
                    <div className="space-y-2.5">
                      <div className="flex items-center justify-between text-[10px] text-slate-400 border-b border-slate-800 pb-1.5">
                        <span>{aiOutput.provider}</span>
                        {aiOutput.piiCount > 0 && (
                          <span className="text-emerald-400">민감정보 {aiOutput.piiCount}건 보호됨</span>
                        )}
                      </div>
                      <pre className="whitespace-pre-wrap font-sans text-xs text-slate-200 leading-relaxed">
                        {aiOutput.text}
                      </pre>
                      <div className="flex flex-wrap gap-1.5 pt-2 border-t border-slate-800">
                        {activeDoc?.kind === 'document' && (
                          <button
                            onClick={() => {
                              updateActiveDoc({ content: aiOutput.text });
                              notify('AI 제안을 현재 본문에 적용했습니다.');
                            }}
                            className="px-2.5 py-1 rounded bg-emerald-600 hover:bg-emerald-500 text-white font-medium"
                          >
                            본문에 적용
                          </button>
                        )}
                        <button
                          onClick={() => {
                            const id = `ai-doc-${Date.now()}`;
                            setDocs((prev) => [
                              {
                                id,
                                title: `${activeDoc?.title ?? '문서'} (AI 결과)`,
                                kind: 'document',
                                writingMode: activeDoc?.writingMode ?? 'community',
                                updatedAt: Date.now(),
                                content: aiOutput.text,
                              },
                              ...prev,
                            ]);
                            setActiveId(id);
                            notify('AI 결과를 새 문서로 저장했습니다.');
                          }}
                          className="px-2.5 py-1 rounded bg-indigo-600 hover:bg-indigo-500 text-white"
                        >
                          새 문서로 저장
                        </button>
                        <button
                          onClick={() => setAiOutput(null)}
                          className="px-2 py-1 rounded bg-slate-800 text-slate-300"
                        >
                          닫기
                        </button>
                      </div>
                    </div>
                  )}
                </div>

                {/* Prompt Box */}
                <div className="flex gap-1.5">
                  <textarea
                    value={aiPrompt}
                    onChange={(e) => setAiPrompt(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter' && (e.ctrlKey || e.metaKey)) handleCustomAiSend();
                    }}
                    rows={2}
                    placeholder="AI에게 요청하기 (Ctrl+Enter 전송)"
                    className="flex-1 rounded-lg bg-slate-950 border border-slate-700 p-2 text-xs text-slate-100 focus:outline-none focus:border-indigo-500 resize-none"
                  />
                  <button
                    disabled={aiLoading || !aiPrompt.trim()}
                    onClick={handleCustomAiSend}
                    className="px-3 rounded-lg bg-indigo-600 hover:bg-indigo-500 disabled:opacity-40 text-white flex items-center justify-center"
                  >
                    <Send className="w-4 h-4" />
                  </button>
                </div>
              </div>
            )}

            {rightTab === 'rules' && (
              <div className="flex-1 overflow-y-auto p-3 space-y-2.5 text-xs">
                {activeDoc?.kind === 'document' && activeDoc.writingMode === 'admin' && (
                  <button
                    onClick={() => {
                      updateActiveDoc({ content: autoFixAdminDocument(activeDoc.content) });
                      notify('행안부 공문서 표준(날짜·행정용어 순화·끝표시)으로 자동 보정했습니다.');
                    }}
                    className="w-full py-2 rounded-lg bg-sky-600 hover:bg-sky-500 text-white font-medium flex items-center justify-center gap-1.5"
                  >
                    <Wand2 className="w-3.5 h-3.5" /> 행안부 가이드라인 원클릭 자동 보정
                  </button>
                )}

                {ruleIssues.length === 0 ? (
                  <div className="p-4 rounded-xl bg-emerald-950/30 border border-emerald-500/30 text-emerald-300 text-center">
                    현재 매체 규칙에 위반되는 항목이 없습니다.
                  </div>
                ) : (
                  ruleIssues.map((issue) => (
                    <div
                      key={issue.id}
                      className="p-2.5 rounded-xl bg-slate-950 border border-slate-800 space-y-1"
                    >
                      <div className="flex items-center justify-between">
                        <span className="font-semibold text-amber-300">{issue.category}</span>
                        {issue.line && <span className="text-[10px] text-slate-500">{issue.line}행</span>}
                      </div>
                      <p className="text-slate-200">{issue.message}</p>
                      {issue.suggestion && (
                        <p className="text-[11px] text-slate-400">제안: {issue.suggestion}</p>
                      )}
                    </div>
                  ))
                )}
              </div>
            )}

            {rightTab === 'novel' && activeDoc && (
              <div className="flex-1 overflow-y-auto p-3 space-y-3 text-xs">
                <div>
                  <label className="block text-slate-400 mb-1">등장인물 카드</label>
                  <textarea
                    rows={4}
                    value={activeDoc.novelMeta?.characters ?? ''}
                    onChange={(e) =>
                      updateActiveDoc({
                        novelMeta: {
                          characters: e.target.value,
                          worldbuilding: activeDoc.novelMeta?.worldbuilding ?? '',
                          plotNotes: activeDoc.novelMeta?.plotNotes ?? '',
                          targetChars: activeDoc.novelMeta?.targetChars ?? 5000,
                        },
                      })
                    }
                    className="w-full rounded-lg bg-slate-950 border border-slate-800 p-2 text-slate-200"
                  />
                </div>
                <div>
                  <label className="block text-slate-400 mb-1">세계관 · 로어북</label>
                  <textarea
                    rows={4}
                    value={activeDoc.novelMeta?.worldbuilding ?? ''}
                    onChange={(e) =>
                      updateActiveDoc({
                        novelMeta: {
                          characters: activeDoc.novelMeta?.characters ?? '',
                          worldbuilding: e.target.value,
                          plotNotes: activeDoc.novelMeta?.plotNotes ?? '',
                          targetChars: activeDoc.novelMeta?.targetChars ?? 5000,
                        },
                      })
                    }
                    className="w-full rounded-lg bg-slate-950 border border-slate-800 p-2 text-slate-200"
                  />
                </div>
                <div>
                  <label className="block text-slate-400 mb-1">플롯 · 복선 메모</label>
                  <textarea
                    rows={4}
                    value={activeDoc.novelMeta?.plotNotes ?? ''}
                    onChange={(e) =>
                      updateActiveDoc({
                        novelMeta: {
                          characters: activeDoc.novelMeta?.characters ?? '',
                          worldbuilding: activeDoc.novelMeta?.worldbuilding ?? '',
                          plotNotes: e.target.value,
                          targetChars: activeDoc.novelMeta?.targetChars ?? 5000,
                        },
                      })
                    }
                    className="w-full rounded-lg bg-slate-950 border border-slate-800 p-2 text-slate-200"
                  />
                </div>
              </div>
            )}
          </aside>
        )}
      </div>

      {exportError && (
        <div role="alert" className="fixed bottom-5 left-4 right-4 sm:left-auto sm:max-w-md z-[60] rounded-xl border border-rose-500 bg-slate-900 p-4 text-sm text-rose-200 shadow-xl break-words">
          <p>{exportError}</p>
          <button className="mt-2 rounded bg-slate-800 px-3 py-1 text-white" onClick={() => setExportError('')}>닫기</button>
        </div>
      )}
      {/* Toast */}
      {toast && (
        <div className="fixed bottom-5 right-5 z-50 px-4 py-2.5 rounded-xl bg-slate-800 border border-indigo-500/50 text-xs text-white shadow-xl">
          {toast}
        </div>
      )}

      {/* Modals */}
      <SettingsModal
        open={settingsOpen}
        onClose={() => setSettingsOpen(false)}
        settings={settings}
        secrets={secrets}
        onSaveSettings={setSettings}
        onSaveSecrets={async (sec, pass) => {
          setSecrets(sec);
          await saveEncryptedSecrets(sec, pass);
        }}
        googleToken={googleToken}
        onBackupDrive={async () => {
          if (!googleToken) return;
          try {
            const res = await backupWorkspaceToDrive(googleToken, JSON.stringify({ docs, customSkills }));
            notify(res.updated ? 'Google Drive 백업을 업데이트했습니다.' : 'Google Drive에 새 백업을 생성했습니다.');
          } catch (e) {
            notify(e instanceof Error ? e.message : '백업 실패');
          }
        }}
        onRestoreDrive={async () => {
          if (!googleToken) return;
          try {
            const raw = await restoreWorkspaceFromDrive(googleToken);
            const parsed = JSON.parse(raw) as { docs?: WorkspaceDoc[]; customSkills?: SkillDefinition[] };
            if (parsed.docs?.length) {
              setDocs(parsed.docs);
              setActiveId(parsed.docs[0].id);
            }
            if (parsed.customSkills) setCustomSkills(parsed.customSkills);
            notify('Google Drive에서 워크스페이스를 복원했습니다.');
          } catch (e) {
            notify(e instanceof Error ? e.message : '복원 실패');
          }
        }}
      />

      <CombineModal
        open={combineOpen}
        onClose={() => setCombineOpen(false)}
        docs={docs}
        onCreateCombinedDoc={(title, content, mode) => {
          const id = `comb-${Date.now()}`;
          setDocs((prev) => [
            { id, title, kind: 'document', writingMode: mode, updatedAt: Date.now(), content },
            ...prev,
          ]);
          setActiveId(id);
          notify(`"${title}" 통합 문서를 생성했습니다.`);
        }}
        onCreateCombinedSlides={(title, slides) => {
          const id = `comb-sl-${Date.now()}`;
          setDocs((prev) => [
            { id, title: `${title}.pptx`, kind: 'presentation', writingMode: 'community', updatedAt: Date.now(), content: '', slides },
            ...prev,
          ]);
          setActiveId(id);
          notify(`"${title}" 통합 슬라이드를 생성했습니다.`);
        }}
      />

      <SkillsModal
        open={skillsOpen}
        onClose={() => setSkillsOpen(false)}
        skills={allSkills}
        onAddCustomSkill={(skill) => {
          setCustomSkills((prev) => [skill, ...prev]);
          notify(`스킬 "${skill.name}"을(를) 추가했습니다.`);
        }}
        onDeleteCustomSkill={(id) => {
          setCustomSkills((prev) => prev.filter((s) => s.id !== id));
        }}
        onRunSkill={handleRunSkill}
      />
    </div>
  );
}
