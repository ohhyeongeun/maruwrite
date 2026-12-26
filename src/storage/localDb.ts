import type { AISettings, SkillDefinition, WorkspaceDoc } from '../types';

const DOCS_KEY = 'maruwrite_docs_v1';
const SETTINGS_KEY = 'maruwrite_settings_v1';
const CUSTOM_SKILLS_KEY = 'maruwrite_custom_skills_v1';

export const DEFAULT_AI_SETTINGS: AISettings = {
  activeProvider: 'openrouter',
  model: 'google/gemini-2.0-flash-exp:free',
  customBaseUrl: '',
  ollamaUrl: 'http://localhost:11434',
  lmStudioUrl: 'http://localhost:1234/v1',
  bridgeUrl: 'http://127.0.0.1:43110',
  bridgeToken: '',
  bridgeBackend: 'claude-code',
  piiMaskingEnabled: true,
  autoDiffApproval: true,
  googleClientId: '',
};

export function createStarterDocs(): WorkspaceDoc[] {
  const now = Date.now();
  return [
    {
      id: 'doc-admin-1',
      title: '2026년 디지털 업무혁신 추진계획(안)',
      kind: 'document',
      writingMode: 'admin',
      folder: '공식 문서',
      updatedAt: now,
      content: `# 2026년 디지털 업무혁신 추진계획(안)

1. 추진 배경 및 목적
  가. 로컬 퍼스트(Local-First) 기반의 안전한 오픈소스 문서 환경 구축
  나. 금번 도입으로 다양한 문서(HWPX, DOCX, XLSX, PPTX, PDF, XMind)를 한 창에서 통합 처리

2. 주요 추진 내용
  가. 지원 기간: 2026-12-26 ~ 2027-06-30
  나. 핵심 기능
    1) 브라우저 내 100% 로컬 처리 및 개인정보(PII) 자동 마스킹
    2) 행안부 공문서 작성 가이드라인 실시간 검사 및 자동 순화

3. 기대 효과
  가. 외부 서버 유출 우려 없는 안전한 AI 글쓰기 협업 실현  끝.`,
    },
    {
      id: 'doc-novel-1',
      title: '제1화. 유리 도서관의 서기관',
      kind: 'document',
      writingMode: 'novel',
      folder: '웹소설 연재',
      updatedAt: now - 1000,
      content: `# 제1화. 유리 도서관의 서기관

새벽 네 시, 서울의 빗소리가 창틀을 두드렸다.

서윤은 오래된 만년필 대신 반투명한 단말기를 펼쳤다. 화면 한쪽에는 흩어진 메모와 지도가, 다른 한쪽에는 아직 마침표를 찍지 못한 원고가 조용히 숨을 쉬고 있었다.

"기록되지 않은 기억은 사라지는 게 아니라, 누군가의 서랍 속에서 잠들 뿐이야."

그녀는 첫 문장을 고쳐 적으며 창밖을 바라보았다.`,
      novelMeta: {
        characters: '한서윤 (주인공, 디지털 기록보존가)\n강도현 (조력자, 오픈소스 아키텍트)',
        worldbuilding: '근미래 서울. 모든 문서는 로컬 암호화 서고에 보관된다.',
        plotNotes: '1화: 사라진 고문서 파일(.hwpx)의 단서를 발견한다.',
        targetChars: 5000,
      },
    },
    {
      id: 'doc-sheet-1',
      title: '프로젝트 예산 및 일정표.xlsx',
      kind: 'spreadsheet',
      writingMode: 'admin',
      folder: '스프레드시트',
      updatedAt: now - 2000,
      content: '예산 및 일정 관리 시트',
      sheets: [
        {
          name: '예산내역',
          cells: [
            ['구분', '항목', '단가', '수량', '합계', '비고'],
            ['인프라', 'GitHub Pages 호스팅', '0', '12', '=C2*D2', '무료 정적 배포'],
            ['AI 연동', '로컬 Ollama / OpenRouter 무료', '0', '12', '=C3*D3', 'API 키 불필요'],
            ['보안', '로컬 암호화·PII 마스킹', '0', '1', '=C4*D4', '브라우저 내장'],
            ['총계', '', '', '', '=SUM(E2:E4)', '전액 오픈소스'],
            ['', '', '', '', '', ''],
            ['', '', '', '', '', ''],
            ['', '', '', '', '', ''],
          ],
        },
      ],
    },
    {
      id: 'doc-slide-1',
      title: 'MaruWrite 소개 발표자료.pptx',
      kind: 'presentation',
      writingMode: 'community',
      folder: '프레젠테이션',
      updatedAt: now - 3000,
      content: '발표 슬라이드',
      slides: [
        {
          id: 'sl-1',
          title: 'MaruWrite: 100% 로컬 웹 오피스',
          subtitle: '설치 없이 브라우저에서 문서·시트·슬라이드·마인드맵·다이어그램을 하나로',
          bullets: [
            'DOCX · XLSX · PPTX · HWPX · PDF · XMind · Draw.io 통합 지원',
            '서버 저장 0건 — 모든 처리가 브라우저 로컬에서 완료',
            '행안부 공문서 · 웹소설 · 논문 · 커뮤니티 4대 글쓰기 모드',
          ],
          notes: '오프닝 슬라이드: 로컬 퍼스트 보안과 통합 편집 경험을 강조합니다.',
          theme: 'indigo',
        },
        {
          id: 'sl-2',
          title: 'API 키 없이도, 로컬 AI로도 자유롭게',
          bullets: [
            'OpenRouter OAuth PKCE로 키 복사 없이 무료 모델 즉시 연결',
            'Ollama / LM Studio 로컬 AI 직접 연결로 완전 오프라인 지원',
            '선택형 로컬 브리지로 Claude Code · Codex 구독 및 MCP 연동',
          ],
          notes: 'AI 연결 유연성과 PII 마스킹 보안을 설명합니다.',
          theme: 'emerald',
        },
      ],
    },
    {
      id: 'doc-mindmap-1',
      title: '기획 아이디어 맵.xmind',
      kind: 'mindmap',
      writingMode: 'community',
      folder: '마인드맵',
      updatedAt: now - 4000,
      content: '아이디어 마인드맵',
      mindmap: {
        id: 'root',
        text: 'MaruWrite 올인원 스튜디오',
        children: [
          {
            id: 'b1',
            text: '지원 포맷',
            children: [
              { id: 'b1-1', text: '문서 (MD·HTML·DOCX·HWPX·HWP)', children: [] },
              { id: 'b1-2', text: '시트·슬라이드 (XLSX·CSV·PPTX)', children: [] },
              { id: 'b1-3', text: '시각화·PDF (XMind·Draw.io·PDF)', children: [] },
            ],
          },
          {
            id: 'b2',
            text: '보안 & 로컬 퍼스트',
            children: [
              { id: 'b2-1', text: 'AES-256-GCM 로컬 키 금고', children: [] },
              { id: 'b2-2', text: 'PII 자동 탐지 및 마스킹', children: [] },
            ],
          },
          {
            id: 'b3',
            text: '스킬 & 매체 변환',
            children: [
              { id: 'b3-1', text: '행안부 공문서 규칙 감사기', children: [] },
              { id: 'b3-2', text: '다중 파일 → 단일 문서/슬라이드 통합', children: [] },
            ],
          },
        ],
      },
    },
    {
      id: 'doc-diagram-1',
      title: '보안 데이터 흐름도.drawio',
      kind: 'diagram',
      writingMode: 'academic',
      folder: '다이어그램',
      updatedAt: now - 5000,
      content: '아키텍처 다이어그램',
      diagram: {
        syntax: `A[로컬 파일 / 브라우저 편집기] -->|PII 마스킹| B[보안 게이트웨이]
B -->|OAuth / BYOK| C[클라우드 AI]
B -->|localhost| D[Ollama 로컬 AI]
B -->|127.0.0.1 토큰| E[로컬 브리지 · MCP]
A -->|로컬 변환| F[DOCX · HWPX · XLSX · PPTX · PDF]`,
      },
    },
  ];
}

export function loadDocs(): WorkspaceDoc[] {
  try {
    const raw = localStorage.getItem(DOCS_KEY);
    if (!raw) return createStarterDocs();
    const parsed = JSON.parse(raw) as WorkspaceDoc[];
    return Array.isArray(parsed) && parsed.length > 0 ? parsed : createStarterDocs();
  } catch {
    return createStarterDocs();
  }
}

export function saveDocs(docs: WorkspaceDoc[]): void {
  localStorage.setItem(DOCS_KEY, JSON.stringify(docs));
}

export function loadSettings(): AISettings {
  try {
    const raw = localStorage.getItem(SETTINGS_KEY);
    if (!raw) return DEFAULT_AI_SETTINGS;
    return { ...DEFAULT_AI_SETTINGS, ...(JSON.parse(raw) as Partial<AISettings>) };
  } catch {
    return DEFAULT_AI_SETTINGS;
  }
}

export function saveSettings(settings: AISettings): void {
  localStorage.setItem(SETTINGS_KEY, JSON.stringify(settings));
}

export function loadCustomSkills(): SkillDefinition[] {
  try {
    const raw = localStorage.getItem(CUSTOM_SKILLS_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw) as SkillDefinition[];
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

export function saveCustomSkills(skills: SkillDefinition[]): void {
  localStorage.setItem(CUSTOM_SKILLS_KEY, JSON.stringify(skills));
}
