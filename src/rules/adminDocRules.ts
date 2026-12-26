import type { RuleIssue, WritingMode } from '../types';

/**
 * 행안부 공문서 작성 가이드라인 (행정업무의 운영 및 혁신에 관한 규정 시행규칙)
 * 및 매체별(웹소설·논문·커뮤니티) 실시간 글쓰기 품질 감사 엔진
 */

const ADMIN_PURIFICATION_MAP: Array<{ bad: string; good: string; reason: string }> = [
  { bad: '금번', good: '이번', reason: '권위적 한자어 순화 (행안부 행정용어 순화 기준)' },
  { bad: '익일', good: '다음 날', reason: '어려운 한자어 순화' },
  { bad: '명일', good: '내일', reason: '어려운 한자어 순화' },
  { bad: '당해', good: '해당', reason: '어려운 한자어 순화' },
  { bad: '여하를 막론하고', good: '어떠한 경우에도', reason: '어려운 표현 순화' },
  { bad: '시달', good: '전달 / 안내', reason: '권위적 행정용어 순화' },
  { bad: '유첨', good: '붙임', reason: '표준 공문서 용어 사용' },
  { bad: '송부', good: '보냄 / 제출', reason: '쉬운 우리말 순화 권장' },
  { bad: '불가피', good: '어쩔 수 없는', reason: '쉬운 행정용어 권장' },
  { bad: '기한 내', good: '기한 안에', reason: '자연스러운 우리말 권장' },
];

const AI_CLICHE_PATTERNS: Array<{ pattern: RegExp; hint: string }> = [
  { pattern: /결론적으로 말씀드리면/g, hint: 'AI 상투 표현: 핵심 문장으로 바로 시작해 보세요.' },
  { pattern: /다양한 측면에서/g, hint: 'AI 상투 표현: 구체적인 항목을 직접 명시하세요.' },
  { pattern: /중요한 역할을 합니다/g, hint: 'AI 상투 표현: 구체적으로 어떤 영향을 미치는지 서술하세요.' },
  { pattern: /혁신적인 변화/g, hint: '과장된 상투 표현: 구체적 수치나 사례로 대체해 보세요.' },
];

export function auditDocument(content: string, mode: WritingMode): RuleIssue[] {
  const issues: RuleIssue[] = [];
  const lines = content.split('\n');
  let seq = 1;

  if (mode === 'admin') {
    // 1. 끝표시 검사 ("끝.")
    const trimmedEnd = content.trimEnd();
    if (trimmedEnd.length > 30 && !/끝\.\s*$/.test(trimmedEnd)) {
      issues.push({
        id: `admin-${seq++}`,
        severity: 'error',
        category: '끝표시',
        message: '공문서 본문 마지막에 "끝." 표기가 누락되었습니다.',
        suggestion: '본문 마지막 글자에서 한 칸(2타) 띄우고 "끝."을 추가하세요.',
        autoFixable: true,
      });
    }

    // 2. 날짜 표기 검사 (2026-12-26 또는 2026/12/26 -> 2026. 12. 26.)
    lines.forEach((line, idx) => {
      if (/\b\d{4}[-/]\d{1,2}[-/]\d{1,2}\b/.test(line)) {
        issues.push({
          id: `admin-${seq++}`,
          severity: 'warning',
          category: '날짜 표기',
          line: idx + 1,
          message: `날짜 표기가 행안부 표준(YYYY. M. D.)과 다릅니다.`,
          suggestion: '예: 2026. 12. 26. (마침표 뒤 띄어쓰기 및 끝 마침표 포함)',
          autoFixable: true,
        });
      }

      // 3. 항목 기호 표준 위반 검사 (예: ①, •, - 혼용 또는 1. 다음 1-1.)
      if (/^\s*\d+-\d+\./.test(line)) {
        issues.push({
          id: `admin-${seq++}`,
          severity: 'warning',
          category: '항목 기호',
          line: idx + 1,
          message: '공문서 항목 기호는 1-1. 대신 "1. → 가. → 1) → 가) → (1) → (가)" 순서를 사용합니다.',
          suggestion: '둘째 항목은 "가.", "나."로 변경하세요.',
        });
      }

      // 4. 행정용어 순화 검사
      for (const term of ADMIN_PURIFICATION_MAP) {
        if (line.includes(term.bad)) {
          issues.push({
            id: `admin-${seq++}`,
            severity: 'info',
            category: '행정용어 순화',
            line: idx + 1,
            message: `"${term.bad}" → "${term.good}" 순화 권장 (${term.reason})`,
            suggestion: `"${term.good}"으로 교체`,
            autoFixable: true,
          });
        }
      }
    });
  }

  if (mode === 'novel') {
    const plain = content.replace(/\s+/g, '');
    if (plain.length > 0 && plain.length < 3000) {
      issues.push({
        id: `novel-${seq++}`,
        severity: 'info',
        category: '연재 분량',
        message: `현재 공백 제외 ${plain.length.toLocaleString()}자입니다. (웹소설 1화 권장: 4,000~5,500자)`,
      });
    }
    lines.forEach((line, idx) => {
      if (line.length > 180 && !line.startsWith('#')) {
        issues.push({
          id: `novel-${seq++}`,
          severity: 'warning',
          category: '모바일 가독성',
          line: idx + 1,
          message: '한 문단이 너무 깁니다(180자 초과). 모바일 연재 가독성을 위해 줄바꿈을 권장합니다.',
        });
      }
    });
  }

  if (mode === 'academic') {
    const casualEndings = /(?:해요|했어요|거예요|거든요|잖아요)[.!?]?\s*$/;
    lines.forEach((line, idx) => {
      if (casualEndings.test(line.trim())) {
        issues.push({
          id: `acad-${seq++}`,
          severity: 'warning',
          category: '학술 문체',
          line: idx + 1,
          message: '구어체("~해요/거예요")가 감지되었습니다. 논문에서는 평서형("~다/이다")을 사용하세요.',
        });
      }
    });
  }

  if (mode === 'community') {
    lines.forEach((line, idx) => {
      for (const c of AI_CLICHE_PATTERNS) {
        if (c.pattern.test(line)) {
          issues.push({
            id: `comm-${seq++}`,
            severity: 'info',
            category: '휴머나이저 점검',
            line: idx + 1,
            message: c.hint,
          });
        }
      }
    });
  }

  return issues;
}

export function autoFixAdminDocument(content: string): string {
  let fixed = content;
  // 1. 날짜 표기 표준화: 2026-12-26 -> 2026. 12. 26.
  fixed = fixed.replace(/\b(\d{4})[-/](\d{1,2})[-/](\d{1,2})\b/g, (_m, y, mo, d) => {
    return `${y}. ${Number(mo)}. ${Number(d)}.`;
  });
  // 2. 행정용어 순화
  for (const term of ADMIN_PURIFICATION_MAP) {
    const replacement = term.good.split(' / ')[0];
    fixed = fixed.split(term.bad).join(replacement);
  }
  // 3. 끝표시 자동 보정
  const trimmed = fixed.trimEnd();
  if (trimmed.length > 0 && !/끝\.\s*$/.test(trimmed)) {
    fixed = `${trimmed}  끝.\n`;
  }
  return fixed;
}
