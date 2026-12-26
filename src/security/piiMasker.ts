/**
 * PII & Secret Scanner + Reversible Masker (Hardened).
 * Masks Korean RRN, phone numbers, emails, payment card numbers,
 * and common API keys/tokens (OpenAI, Anthropic, Google, OpenRouter, GitHub, AWS, JWT)
 * before sending prompts to external AI providers.
 */

export interface PiiMatch {
  type: 'RRN' | 'PHONE' | 'EMAIL' | 'CARD' | 'SECRET';
  token: string;
  original: string;
}

export interface PiiMaskResult {
  maskedText: string;
  matches: PiiMatch[];
}

const PATTERNS: Array<{ type: PiiMatch['type']; regex: RegExp }> = [
  // 주민등록번호 / 외국인등록번호 (6-7)
  { type: 'RRN', regex: /\b\d{6}-[1-4]\d{6}\b/g },
  // 한국 휴대전화 / 일반전화
  { type: 'PHONE', regex: /\b01[016789][-\s.]?\d{3,4}[-\s.]?\d{4}\b/g },
  // 이메일 주소
  { type: 'EMAIL', regex: /\b[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}\b/g },
  // 신용카드 번호 (16자리)
  { type: 'CARD', regex: /\b(?:\d{4}[-\s]?){3}\d{4}\b/g },
  // API 키 및 토큰 (OpenAI, Anthropic, Gemini, OpenRouter, GitHub, AWS, JWT)
  {
    type: 'SECRET',
    regex:
      /\b(?:sk-ant-[A-Za-z0-9_-]{20,}|sk-or-v1-[a-f0-9]{40,}|sk-[A-Za-z0-9_-]{20,}|AIza[0-9A-Za-z_-]{30,}|ghp_[A-Za-z0-9]{30,}|github_pat_[A-Za-z0-9_]{30,}|AKIA[0-9A-Z]{16}|eyJ[A-Za-z0-9_-]{10,}\.eyJ[A-Za-z0-9_-]{10,}\.[A-Za-z0-9_-]{10,})\b/g,
  },
];

export function maskPii(input: string): PiiMaskResult {
  let maskedText = input;
  const matches: PiiMatch[] = [];
  const counters: Record<PiiMatch['type'], number> = {
    RRN: 0,
    PHONE: 0,
    EMAIL: 0,
    CARD: 0,
    SECRET: 0,
  };
  const seen = new Map<string, string>();

  for (const { type, regex } of PATTERNS) {
    maskedText = maskedText.replace(regex, (found) => {
      const existing = seen.get(found);
      if (existing) return existing;
      counters[type] += 1;
      const token = `[${type}_${counters[type]}]`;
      seen.set(found, token);
      matches.push({ type, token, original: found });
      return token;
    });
  }

  return { maskedText, matches };
}

export function unmaskPii(maskedOutput: string, matches: PiiMatch[]): string {
  let restored = maskedOutput;
  for (const m of matches) {
    // Do NOT unmask leaked API keys/secrets back into documents automatically unless needed;
    // restore personal contact info only.
    if (m.type === 'SECRET') continue;
    restored = restored.split(m.token).join(m.original);
  }
  return restored;
}
