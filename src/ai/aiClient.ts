import { maskPii, unmaskPii, type PiiMatch } from '../security/piiMasker';
import type { AISettings, EncryptedSecrets } from '../types';

export interface AIRequestParams {
  settings: AISettings;
  secrets: EncryptedSecrets;
  systemPrompt: string;
  userPrompt: string;
}

export interface AIResponseResult {
  text: string;
  piiMaskedCount: number;
  piiMatches: PiiMatch[];
  providerLabel: string;
}

// ==========================================
// OpenRouter OAuth PKCE (API 키 복사 없이 브라우저에서 직접 연결)
// ==========================================
function base64UrlEncode(bytes: Uint8Array): string {
  let binary = '';
  for (let i = 0; i < bytes.length; i++) binary += String.fromCharCode(bytes[i]);
  return btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

export async function startOpenRouterOAuth(): Promise<void> {
  const verifierBytes = crypto.getRandomValues(new Uint8Array(32));
  const codeVerifier = base64UrlEncode(verifierBytes);
  const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(codeVerifier));
  const codeChallenge = base64UrlEncode(new Uint8Array(digest));

  sessionStorage.setItem('maruwrite_or_pkce_verifier', codeVerifier);
  const callbackUrl = `${window.location.origin}${window.location.pathname}`;
  const authUrl = `https://openrouter.ai/auth?callback_url=${encodeURIComponent(
    callbackUrl
  )}&code_challenge=${encodeURIComponent(codeChallenge)}&code_challenge_method=S256`;
  window.location.href = authUrl;
}

export async function exchangeOpenRouterOAuthCode(code: string): Promise<string> {
  const codeVerifier = sessionStorage.getItem('maruwrite_or_pkce_verifier');
  if (!codeVerifier) throw new Error('OAuth PKCE 검증 값이 만료되었습니다. 다시 연결해 주세요.');
  const res = await fetch('https://openrouter.ai/api/v1/auth/keys', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      code,
      code_verifier: codeVerifier,
      code_challenge_method: 'S256',
    }),
  });
  sessionStorage.removeItem('maruwrite_or_pkce_verifier');
  if (!res.ok) throw new Error(`OpenRouter OAuth 토큰 교환 실패 (${res.status})`);
  const data = (await res.json()) as { key?: string };
  if (!data.key) throw new Error('OpenRouter 응답에 키가 없습니다.');
  return data.key;
}

// ==========================================
// Strict URL Validation (SSRF & Token Exfiltration Prevention)
// ==========================================
function assertLoopbackUrl(raw: string, label: string): string {
  let parsed: URL;
  try {
    parsed = new URL(raw);
  } catch {
    throw new Error(`${label} 주소 형식이 올바르지 않습니다.`);
  }
  if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
    throw new Error(`${label}은(는) http/https 프로토콜만 허용됩니다.`);
  }
  if (parsed.hostname !== '127.0.0.1' && parsed.hostname !== 'localhost') {
    throw new Error(`보안 정책 위반: ${label}은(는) localhost 또는 127.0.0.1 로컬 주소만 허용됩니다.`);
  }
  return parsed.toString().replace(/\/$/, '');
}

function assertSafeEndpointUrl(raw: string): string {
  let parsed: URL;
  try {
    parsed = new URL(raw);
  } catch {
    throw new Error('Custom API URL 형식이 올바르지 않습니다.');
  }
  const isLocal = parsed.hostname === '127.0.0.1' || parsed.hostname === 'localhost';
  if (parsed.protocol === 'https:') return parsed.toString().replace(/\/$/, '');
  if (parsed.protocol === 'http:' && isLocal) return parsed.toString().replace(/\/$/, '');
  throw new Error('보안 정책 위반: 원격 Custom API는 HTTPS만 허용됩니다 (로컬호스트 제외).');
}

// ==========================================
// Unified Multi-Provider AI Execution (with PII Masking)
// ==========================================
export async function runAICompletion(params: AIRequestParams): Promise<AIResponseResult> {
  const { settings, secrets, systemPrompt } = params;
  let effectiveUserPrompt = params.userPrompt;
  let piiMatches: PiiMatch[] = [];

  if (settings.piiMaskingEnabled) {
    const masked = maskPii(params.userPrompt);
    effectiveUserPrompt = masked.maskedText;
    piiMatches = masked.matches;
  }

  let rawOutput = '';
  let providerLabel: string = settings.activeProvider;

  switch (settings.activeProvider) {
    case 'openrouter': {
      const key = secrets.openrouterKey?.trim();
      if (!key) throw new Error('OpenRouter가 연결되어 있지 않습니다. 설정에서 "브라우저로 연결"하거나 키를 입력하세요.');
      const model = settings.model || 'google/gemini-2.0-flash-exp:free';
      providerLabel = `OpenRouter (${model})`;
      const res = await fetch('https://openrouter.ai/api/v1/chat/completions', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${key}`,
          'HTTP-Referer': window.location.origin,
          'X-Title': 'MaruWrite',
        },
        body: JSON.stringify({
          model,
          messages: [
            { role: 'system', content: systemPrompt },
            { role: 'user', content: effectiveUserPrompt },
          ],
        }),
      });
      if (!res.ok) throw new Error(`OpenRouter 오류 (${res.status}): ${await res.text()}`);
      const data = (await res.json()) as { choices?: Array<{ message?: { content?: string } }> };
      rawOutput = data.choices?.[0]?.message?.content ?? '';
      break;
    }

    case 'gemini': {
      const key = secrets.geminiKey?.trim();
      if (!key) throw new Error('Google Gemini API 키가 설정되지 않았습니다.');
      const model = settings.model || 'gemini-2.5-flash';
      providerLabel = `Google Gemini (${model})`;
      const url = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(
        model
      )}:generateContent?key=${encodeURIComponent(key)}`;
      const res = await fetch(url, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          systemInstruction: { parts: [{ text: systemPrompt }] },
          contents: [{ role: 'user', parts: [{ text: effectiveUserPrompt }] }],
        }),
      });
      if (!res.ok) throw new Error(`Gemini API 오류 (${res.status}): ${await res.text()}`);
      const data = (await res.json()) as {
        candidates?: Array<{ content?: { parts?: Array<{ text?: string }> } }>;
      };
      rawOutput = data.candidates?.[0]?.content?.parts?.map((p) => p.text ?? '').join('') ?? '';
      break;
    }

    case 'openai': {
      const key = secrets.openaiKey?.trim();
      if (!key) throw new Error('OpenAI API 키가 설정되지 않았습니다.');
      const model = settings.model || 'gpt-4o-mini';
      providerLabel = `OpenAI (${model})`;
      const res = await fetch('https://api.openai.com/v1/chat/completions', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${key}`,
        },
        body: JSON.stringify({
          model,
          messages: [
            { role: 'system', content: systemPrompt },
            { role: 'user', content: effectiveUserPrompt },
          ],
        }),
      });
      if (!res.ok) throw new Error(`OpenAI API 오류 (${res.status}): ${await res.text()}`);
      const data = (await res.json()) as { choices?: Array<{ message?: { content?: string } }> };
      rawOutput = data.choices?.[0]?.message?.content ?? '';
      break;
    }

    case 'anthropic': {
      const key = secrets.anthropicKey?.trim();
      if (!key) throw new Error('Anthropic API 키가 설정되지 않았습니다.');
      const model = settings.model || 'claude-3-5-sonnet-latest';
      providerLabel = `Anthropic (${model})`;
      const res = await fetch('https://api.anthropic.com/v1/messages', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'x-api-key': key,
          'anthropic-version': '2023-06-01',
          'anthropic-dangerous-direct-browser-access': 'true',
        },
        body: JSON.stringify({
          model,
          max_tokens: 4096,
          system: systemPrompt,
          messages: [{ role: 'user', content: effectiveUserPrompt }],
        }),
      });
      if (!res.ok) throw new Error(`Anthropic API 오류 (${res.status}): ${await res.text()}`);
      const data = (await res.json()) as { content?: Array<{ text?: string }> };
      rawOutput = data.content?.map((c) => c.text ?? '').join('') ?? '';
      break;
    }

    case 'ollama': {
      const base = assertLoopbackUrl(settings.ollamaUrl || 'http://localhost:11434', 'Ollama');
      const model = settings.model || 'qwen2.5:7b';
      providerLabel = `로컬 Ollama (${model})`;
      const res = await fetch(`${base}/api/chat`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          model,
          stream: false,
          messages: [
            { role: 'system', content: systemPrompt },
            { role: 'user', content: effectiveUserPrompt },
          ],
        }),
      });
      if (!res.ok) throw new Error(`Ollama 연결 오류 (${res.status}). OLLAMA_ORIGINS="*" 설정을 확인하세요.`);
      const data = (await res.json()) as { message?: { content?: string } };
      rawOutput = data.message?.content ?? '';
      break;
    }

    case 'lmstudio':
    case 'custom': {
      const base =
        settings.activeProvider === 'lmstudio'
          ? assertLoopbackUrl(settings.lmStudioUrl || 'http://localhost:1234/v1', 'LM Studio')
          : assertSafeEndpointUrl(settings.customBaseUrl);
      const model = settings.model || 'local-model';
      providerLabel = `${settings.activeProvider === 'lmstudio' ? 'LM Studio' : 'Custom'} (${model})`;
      const headers: Record<string, string> = { 'Content-Type': 'application/json' };
      if (settings.activeProvider === 'custom' && secrets.customKey) {
        headers.Authorization = `Bearer ${secrets.customKey}`;
      }
      const res = await fetch(`${base}/chat/completions`, {
        method: 'POST',
        headers,
        body: JSON.stringify({
          model,
          messages: [
            { role: 'system', content: systemPrompt },
            { role: 'user', content: effectiveUserPrompt },
          ],
        }),
      });
      if (!res.ok) throw new Error(`AI 엔드포인트 오류 (${res.status})`);
      const data = (await res.json()) as { choices?: Array<{ message?: { content?: string } }> };
      rawOutput = data.choices?.[0]?.message?.content ?? '';
      break;
    }

    case 'bridge': {
      const base = assertLoopbackUrl(settings.bridgeUrl || 'http://127.0.0.1:43110', '로컬 브리지');
      const token = secrets.bridgeToken?.trim();
      if (!token) {
        throw new Error('로컬 브리지 토큰이 비어 있습니다. PC에서 `node bridge/maruwrite-bridge.mjs` 실행 후 출력된 토큰을 입력하세요.');
      }
      providerLabel = `로컬 브리지 (${settings.bridgeBackend})`;
      const res = await fetch(`${base}/api/complete`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({
          backend: settings.bridgeBackend,
          systemPrompt,
          userPrompt: effectiveUserPrompt,
        }),
      });
      if (!res.ok) throw new Error(`로컬 브리지 오류 (${res.status}): ${await res.text()}`);
      const data = (await res.json()) as { text?: string };
      rawOutput = data.text ?? '';
      break;
    }
  }

  const finalText = settings.piiMaskingEnabled ? unmaskPii(rawOutput, piiMatches) : rawOutput;

  return {
    text: finalText,
    piiMaskedCount: piiMatches.length,
    piiMatches,
    providerLabel,
  };
}
