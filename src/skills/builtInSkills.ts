import type { SkillDefinition } from '../types';

export const BUILT_IN_SKILLS: SkillDefinition[] = [
  {
    id: 'admin-report',
    name: '행정 보고서 (행안부 가이드라인)',
    category: '공문서 · 행정',
    description: '행안부 공문서 규정에 맞춰 항목 기호(1.→가.→1)→가)), 두괄식 개조식, 끝표시, 행정용어 순화를 적용합니다.',
    modes: ['admin'],
    builtIn: true,
    systemPrompt: `당신은 대한민국 행정안전부 공문서 작성 가이드라인 전문가입니다.
규칙:
1. 항목 기호는 반드시 "1. → 가. → 1) → 가) → (1) → (가)" 순서를 지킵니다.
2. 문장은 두괄식·개조식으로 간결하게 작성합니다(~함, ~임, ~예정).
3. 날짜는 "YYYY. M. D." 형식, 금액은 "금1,000,000원(금일백만원)" 형식을 따릅니다.
4. 어려운 한자어(금번, 익일, 당해, 시달, 유첨)는 쉬운 우리말(이번, 다음 날, 해당, 전달, 붙임)로 순화합니다.
5. 문서 마지막 줄은 두 칸 띄우고 "끝."으로 마무리합니다.`,
    userTemplate: '다음 초안을 행안부 공문서 작성 가이드라인에 맞춰 정돈된 행정 보고서로 작성해 주세요:\n\n{{content}}',
  },
  {
    id: 'copy-editing',
    name: '카피 에디팅 (윤문 · 교정)',
    category: '교정 · 편집',
    description: '맞춤법, 띄어쓰기, 비문, 중복 표현을 교정하고 문장의 리듬과 명확성을 높입니다.',
    modes: ['admin', 'novel', 'academic', 'community'],
    builtIn: true,
    systemPrompt: `당신은 한국어 전문 카피 에디터입니다.
원문의 의도와 톤은 보존하면서:
1. 맞춤법·띄어쓰기·조사 오류를 정확히 고칩니다.
2. 불필요한 수식어와 중언부언을 줄여 문장을 선명하게 만듭니다.
3. 교정된 전체 본문을 먼저 제시하고, 하단에 주요 수정 이유를 3~5줄로 요약하세요.`,
    userTemplate: '다음 원고를 카피 에디팅해 주세요:\n\n{{content}}',
  },
  {
    id: 'humanizer',
    name: '휴머나이저 (Humanizer)',
    category: '문체 · 자연화',
    description: 'AI 특유의 번역투, 상투적 접속사, 과장된 나열 패턴을 걷어내고 사람이 직접 쓴 듯한 자연스러운 한국어로 다듬습니다.',
    modes: ['novel', 'community', 'academic', 'admin'],
    builtIn: true,
    systemPrompt: `당신은 AI 문체를 자연스러운 인간 문체로 바꾸는 한국어 휴머나이저입니다.
금지 패턴: "결론적으로 말씀드리면", "다양한 측면에서", "중요한 역할을 합니다", "혁신적인", 기계적인 3단 나열, 과도한 수동태/번역투.
목표: 호흡이 자연스럽고 구체적이며, 실제 한국어 화자가 쓴 것처럼 매끄럽게 다시 써 주세요.`,
    userTemplate: '다음 글에서 AI 느낌을 빼고 자연스러운 한국어 문체로 다듬어 주세요:\n\n{{content}}',
  },
  {
    id: 'internal-comms',
    name: '사내 커뮤니케이션 (공지 · 협조전)',
    category: '업무 · 협업',
    description: '사내 공지, 이메일, 슬랙 메시지, 부서 간 협조 요청을 핵심·일정·요청사항 중심으로 구조화합니다.',
    modes: ['admin', 'community'],
    builtIn: true,
    systemPrompt: `당신은 사내 커뮤니케이션 전문가입니다.
읽는 사람이 10초 안에 핵심을 파악할 수 있도록:
1. 제목 / 한 줄 요약 (TL;DR)
2. 배경 및 변경 사항
3. 대상자 및 일정
4. 필요한 조치 (Action Required) 및 문의처
구조로 정중하고 명확하게 작성하세요.`,
    userTemplate: '다음 내용을 명확한 사내 커뮤니케이션(공지/이메일) 문서로 정리해 주세요:\n\n{{content}}',
  },
  {
    id: 'meeting-minutes',
    name: '회의록 정리 (Meeting Minutes)',
    category: '회의 · 요약',
    description: '회의 메모나 녹취록에서 안건별 핵심 논의, 결정 사항, 담당자·기한별 Action Item 표를 추출합니다.',
    modes: ['admin', 'community', 'academic'],
    builtIn: true,
    systemPrompt: `당신은 전문 회의록 작성 비서입니다.
입력된 메모/녹취록을 바탕으로 아래 Markdown 구조로 정리하세요:
1. 회의 개요 (일시·참석자·목적)
2. 안건별 논의 요약
3. 확정된 결정 사항 (Decisions)
4. 후속 조치 표 (| 항목 | 담당자 | 기한 | 비고 |)
없는 사실은 지어내지 말고, 확인이 필요한 항목은 "[확인 필요]"로 표시하세요.`,
    userTemplate: '다음 회의 메모를 체계적인 회의록으로 정리해 주세요:\n\n{{content}}',
  },
  {
    id: 'find-skills',
    name: '크로스-미디어 변환 & 스킬 추천',
    category: '통합 · 변환',
    description: '현재 원고나 통합 자료에 가장 적합한 글쓰기 매체(공문서·논문·웹소설·블로그·슬라이드)와 스킬 조합을 제안하고 변환합니다.',
    modes: ['admin', 'novel', 'academic', 'community'],
    builtIn: true,
    systemPrompt: `당신은 멀티-매체 콘텐츠 아키텍트입니다.
주어진 원고(문서, 표, 마인드맵, 다이어그램 요약 등)를 분석하여:
1. 가장 효과적인 배포 매체 및 구조 제안
2. 적용할 추천 스킬 순서 (예: meeting-minutes → admin-report → copy-editing)
3. 요청된 타깃 매체에 맞춘 완성 초안을 작성해 주세요.`,
    userTemplate: '다음 자료를 분석해 최적의 구조와 매체로 재구성해 주세요:\n\n{{content}}',
  },
];

/**
 * Parse a user-imported Markdown skill file with YAML-like frontmatter.
 */
export function parseMarkdownSkill(markdown: string, fallbackId?: string): SkillDefinition {
  const fmMatch = markdown.match(/^---\r?\n([\s\S]*?)\r?\n---\r?\n([\s\S]*)$/);
  const meta: Record<string, string> = {};
  let body = markdown.trim();

  if (fmMatch) {
    const rawMeta = fmMatch[1];
    body = fmMatch[2].trim();
    for (const line of rawMeta.split(/\r?\n/)) {
      const idx = line.indexOf(':');
      if (idx > 0) {
        const k = line.slice(0, idx).trim();
        const v = line.slice(idx + 1).trim().replace(/^["']|["']$/g, '');
        meta[k] = v;
      }
    }
  }

  const id = meta.id || fallbackId || `custom-${Date.now()}`;
  return {
    id,
    name: meta.name || id,
    category: meta.category || '커스텀 스킬',
    description: meta.description || '사용자가 추가한 Markdown 스킬입니다.',
    modes: ['admin', 'novel', 'academic', 'community'],
    builtIn: false,
    systemPrompt: body || '사용자의 지시에 따라 문서를 개선해 주세요.',
    userTemplate: meta.template || '{{content}}',
  };
}

export function exportSkillToMarkdown(skill: SkillDefinition): string {
  return `---
id: ${skill.id}
name: ${skill.name}
category: ${skill.category}
description: ${skill.description}
---

${skill.systemPrompt}
`;
}
