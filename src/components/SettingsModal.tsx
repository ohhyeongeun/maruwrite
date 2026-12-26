import React, { useState } from 'react';
import {
  Cloud,
  KeyRound,
  Lock,
  ShieldCheck,
  Terminal,
  Trash2,
  X,
} from 'lucide-react';
import type { AIProviderId, AISettings, EncryptedSecrets } from '../types';
import { startOpenRouterOAuth } from '../ai/aiClient';
import { buildGoogleOAuthUrl } from '../export/googleDrive';
import { clearVault } from '../security/cryptoVault';

interface Props {
  open: boolean;
  onClose: () => void;
  settings: AISettings;
  secrets: EncryptedSecrets;
  onSaveSettings: (s: AISettings) => void;
  onSaveSecrets: (sec: EncryptedSecrets, passphrase: string) => Promise<void>;
  googleToken: string | null;
  onBackupDrive: () => Promise<void>;
  onRestoreDrive: () => Promise<void>;
}

const PROVIDERS: Array<{ id: AIProviderId; label: string; hint: string }> = [
  { id: 'openrouter', label: 'OpenRouter (무료 OAuth PKCE)', hint: '키 복사 없이 브라우저 로그인으로 무료 모델 사용' },
  { id: 'gemini', label: 'Google Gemini (무료 티어 / 키)', hint: 'Google AI Studio API 키 직접 연결' },
  { id: 'ollama', label: '로컬 AI · Ollama (완전 오프라인)', hint: 'http://localhost:11434 — 데이터가 외부로 나가지 않음' },
  { id: 'lmstudio', label: '로컬 AI · LM Studio', hint: 'http://localhost:1234/v1 — 로컬 OpenAI 호환 서버' },
  { id: 'bridge', label: '로컬 브리지 (Claude Code · Codex · MCP)', hint: 'PC에서 bridge 실행 후 본인 구독 및 MCP 연결' },
  { id: 'openai', label: 'OpenAI (BYOK)', hint: 'api.openai.com 직접 연결' },
  { id: 'anthropic', label: 'Anthropic Claude (BYOK)', hint: 'api.anthropic.com 직접 연결' },
  { id: 'custom', label: '사용자 정의 OpenAI 호환 API', hint: '사내 LLM / vLLM / 프록시 엔드포인트' },
];

export const SettingsModal: React.FC<Props> = ({
  open,
  onClose,
  settings,
  secrets,
  onSaveSettings,
  onSaveSecrets,
  googleToken,
  onBackupDrive,
  onRestoreDrive,
}) => {
  const [draft, setDraft] = useState<AISettings>(settings);
  const [secDraft, setSecDraft] = useState<EncryptedSecrets>(secrets);
  const [passphrase, setPassphrase] = useState('');
  const [status, setStatus] = useState<string>('');
  const [tab, setTab] = useState<'ai' | 'security' | 'drive' | 'bridge'>('ai');

  if (!open) return null;

  const handleSaveAll = async () => {
    onSaveSettings(draft);
    await onSaveSecrets(secDraft, passphrase);
    setStatus('AES-256-GCM 암호화 금고에 로컬 저장되었습니다.');
    setTimeout(() => setStatus(''), 2500);
  };

  return (
    <div className="fixed inset-0 z-50 bg-black/70 backdrop-blur-sm flex items-center justify-center p-4">
      <div className="w-full max-w-2xl rounded-2xl bg-slate-900 border border-slate-700 shadow-2xl overflow-hidden flex flex-col max-h-[88vh]">
        {/* Header */}
        <div className="flex items-center justify-between px-5 py-3.5 border-b border-slate-800">
          <div className="flex items-center gap-2 font-semibold text-sm text-white">
            <ShieldCheck className="w-4 h-4 text-emerald-400" />
            <span>AI 연결 · 보안 금고 · 로컬 브리지 · 구글 드라이브</span>
          </div>
          <button onClick={onClose} className="p-1 rounded hover:bg-slate-800 text-slate-400">
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Tabs */}
        <div className="flex gap-1 px-5 pt-3 border-b border-slate-800 text-xs">
          {[
            { id: 'ai', label: 'AI 제공자', icon: KeyRound },
            { id: 'security', label: '보안 · PII 마스킹', icon: Lock },
            { id: 'bridge', label: '로컬 브리지 · MCP', icon: Terminal },
            { id: 'drive', label: '구글 드라이브', icon: Cloud },
          ].map((t) => (
            <button
              key={t.id}
              onClick={() => setTab(t.id as typeof tab)}
              className={`px-3 py-2 rounded-t-lg flex items-center gap-1.5 border-b-2 transition ${
                tab === t.id
                  ? 'border-indigo-500 text-indigo-300 bg-slate-800/50'
                  : 'border-transparent text-slate-400 hover:text-slate-200'
              }`}
            >
              <t.icon className="w-3.5 h-3.5" />
              {t.label}
            </button>
          ))}
        </div>

        {/* Body */}
        <div className="p-5 overflow-y-auto space-y-4 text-xs">
          {tab === 'ai' && (
            <>
              <div>
                <label className="block text-slate-400 mb-1.5">활성 AI 제공자</label>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                  {PROVIDERS.map((p) => (
                    <button
                      key={p.id}
                      onClick={() => setDraft({ ...draft, activeProvider: p.id })}
                      className={`text-left p-2.5 rounded-xl border transition ${
                        draft.activeProvider === p.id
                          ? 'border-indigo-500 bg-indigo-950/50 text-white'
                          : 'border-slate-800 bg-slate-950/60 text-slate-300 hover:border-slate-700'
                      }`}
                    >
                      <div className="font-medium">{p.label}</div>
                      <div className="text-[11px] text-slate-400 mt-0.5">{p.hint}</div>
                    </button>
                  ))}
                </div>
              </div>

              <div>
                <label className="block text-slate-400 mb-1">모델 ID</label>
                <input
                  value={draft.model}
                  onChange={(e) => setDraft({ ...draft, model: e.target.value })}
                  placeholder="예: google/gemini-2.0-flash-exp:free, gemini-2.5-flash, qwen2.5:7b"
                  className="w-full px-3 py-2 rounded-lg bg-slate-950 border border-slate-700 text-slate-100"
                />
              </div>

              {draft.activeProvider === 'openrouter' && (
                <div className="p-3 rounded-xl bg-indigo-950/30 border border-indigo-500/30 space-y-2">
                  <div className="flex items-center justify-between">
                    <span className="text-indigo-200 font-medium">OpenRouter 원클릭 브라우저 연결 (PKCE)</span>
                    <button
                      onClick={() => void startOpenRouterOAuth()}
                      className="px-3 py-1.5 rounded-lg bg-indigo-600 hover:bg-indigo-500 text-white font-medium"
                    >
                      브라우저로 연결
                    </button>
                  </div>
                  <input
                    type="password"
                    value={secDraft.openrouterKey ?? ''}
                    onChange={(e) => setSecDraft({ ...secDraft, openrouterKey: e.target.value })}
                    placeholder="또는 OpenRouter API 키 직접 입력 (sk-or-v1-...)"
                    className="w-full px-3 py-1.5 rounded bg-slate-950 border border-slate-700 text-slate-100"
                  />
                </div>
              )}

              {draft.activeProvider === 'gemini' && (
                <div>
                  <label className="block text-slate-400 mb-1">Google Gemini API 키</label>
                  <input
                    type="password"
                    value={secDraft.geminiKey ?? ''}
                    onChange={(e) => setSecDraft({ ...secDraft, geminiKey: e.target.value })}
                    placeholder="AIza..."
                    className="w-full px-3 py-2 rounded-lg bg-slate-950 border border-slate-700 text-slate-100"
                  />
                </div>
              )}

              {draft.activeProvider === 'openai' && (
                <div>
                  <label className="block text-slate-400 mb-1">OpenAI API 키</label>
                  <input
                    type="password"
                    value={secDraft.openaiKey ?? ''}
                    onChange={(e) => setSecDraft({ ...secDraft, openaiKey: e.target.value })}
                    placeholder="sk-..."
                    className="w-full px-3 py-2 rounded-lg bg-slate-950 border border-slate-700 text-slate-100"
                  />
                </div>
              )}

              {draft.activeProvider === 'anthropic' && (
                <div>
                  <label className="block text-slate-400 mb-1">Anthropic API 키</label>
                  <input
                    type="password"
                    value={secDraft.anthropicKey ?? ''}
                    onChange={(e) => setSecDraft({ ...secDraft, anthropicKey: e.target.value })}
                    placeholder="sk-ant-..."
                    className="w-full px-3 py-2 rounded-lg bg-slate-950 border border-slate-700 text-slate-100"
                  />
                </div>
              )}

              {draft.activeProvider === 'ollama' && (
                <div className="space-y-1.5">
                  <label className="block text-slate-400">Ollama 로컬 주소</label>
                  <input
                    value={draft.ollamaUrl}
                    onChange={(e) => setDraft({ ...draft, ollamaUrl: e.target.value })}
                    className="w-full px-3 py-2 rounded-lg bg-slate-950 border border-slate-700 text-slate-100"
                  />
                  <p className="text-[11px] text-slate-400">
                    브라우저에서 로컬 Ollama에 접근하려면 <code className="text-emerald-300">OLLAMA_ORIGINS=*</code> 환경변수로 Ollama를 실행하세요.
                  </p>
                </div>
              )}

              {draft.activeProvider === 'lmstudio' && (
                <div>
                  <label className="block text-slate-400 mb-1">LM Studio 로컬 주소</label>
                  <input
                    value={draft.lmStudioUrl}
                    onChange={(e) => setDraft({ ...draft, lmStudioUrl: e.target.value })}
                    className="w-full px-3 py-2 rounded-lg bg-slate-950 border border-slate-700 text-slate-100"
                  />
                </div>
              )}

              {draft.activeProvider === 'custom' && (
                <div className="space-y-2">
                  <input
                    value={draft.customBaseUrl}
                    onChange={(e) => setDraft({ ...draft, customBaseUrl: e.target.value })}
                    placeholder="Base URL (예: http://localhost:8000/v1)"
                    className="w-full px-3 py-2 rounded-lg bg-slate-950 border border-slate-700 text-slate-100"
                  />
                  <input
                    type="password"
                    value={secDraft.customKey ?? ''}
                    onChange={(e) => setSecDraft({ ...secDraft, customKey: e.target.value })}
                    placeholder="Bearer 토큰 (선택)"
                    className="w-full px-3 py-2 rounded-lg bg-slate-950 border border-slate-700 text-slate-100"
                  />
                </div>
              )}
            </>
          )}

          {tab === 'security' && (
            <div className="space-y-4">
              <div className="p-3.5 rounded-xl bg-emerald-950/30 border border-emerald-500/30 text-emerald-200 space-y-1">
                <div className="font-semibold">100% Local-First 보안 아키텍처</div>
                <p className="text-[11px] opacity-90">
                  모든 원고, 시트, 슬라이드, 마인드맵, 다이어그램은 브라우저 내부에만 저장되며 개발자 서버가 존재하지 않습니다.
                </p>
              </div>

              <label className="flex items-start gap-2.5 p-3 rounded-xl bg-slate-950 border border-slate-800 cursor-pointer">
                <input
                  type="checkbox"
                  checked={draft.piiMaskingEnabled}
                  onChange={(e) => setDraft({ ...draft, piiMaskingEnabled: e.target.checked })}
                  className="mt-0.5 accent-emerald-500"
                />
                <div>
                  <div className="font-medium text-slate-100">AI 전송 전 민감정보(PII) 자동 탐지 및 마스킹</div>
                  <div className="text-[11px] text-slate-400">
                    주민등록번호, 휴대전화번호, 이메일, 카드번호, API 키를 AI로 보내기 전 자동 가림 처리하고 응답 수신 시 로컬에서 복원합니다.
                  </div>
                </div>
              </label>

              <label className="flex items-start gap-2.5 p-3 rounded-xl bg-slate-950 border border-slate-800 cursor-pointer">
                <input
                  type="checkbox"
                  checked={draft.autoDiffApproval}
                  onChange={(e) => setDraft({ ...draft, autoDiffApproval: e.target.checked })}
                  className="mt-0.5 accent-indigo-500"
                />
                <div>
                  <div className="font-medium text-slate-100">AI 수정 전 사용자 승인 필수 (원고 무단 덮어쓰기 차단)</div>
                  <div className="text-[11px] text-slate-400">
                    AI 결과는 우측 패널에 먼저 표시되며, 사용자가 직접 &quot;본문에 적용&quot; 버튼을 눌러야 반영됩니다.
                  </div>
                </div>
              </label>

              <div className="space-y-1.5">
                <label className="block text-slate-400">키 금고 마스터 암호 (선택 — AES-256-GCM)</label>
                <input
                  type="password"
                  value={passphrase}
                  onChange={(e) => setPassphrase(e.target.value)}
                  placeholder="비워두면 기기 로컬 키로 자동 암호화됩니다"
                  className="w-full px-3 py-2 rounded-lg bg-slate-950 border border-slate-700 text-slate-100"
                />
              </div>

              <button
                onClick={() => {
                  void clearVault().then(() => {
                    setSecDraft({});
                    setStatus('암호화된 키 금고와 기기 암호키를 완전히 초기화했습니다.');
                  });
                }}
                className="px-3 py-1.5 rounded-lg bg-rose-950/60 border border-rose-700/60 text-rose-300 hover:bg-rose-900/60 flex items-center gap-1.5"
              >
                <Trash2 className="w-3.5 h-3.5" /> 저장된 모든 API 키 즉시 삭제
              </button>
            </div>
          )}

          {tab === 'bridge' && (
            <div className="space-y-3">
              <div className="p-3 rounded-xl bg-slate-950 border border-slate-800 space-y-1.5">
                <div className="font-medium text-indigo-300">Claude Code / Codex 구독 & 로컬 MCP 연결</div>
                <p className="text-[11px] text-slate-400 leading-relaxed">
                  브라우저는 보안상 PC의 CLI 프로그램을 직접 실행할 수 없습니다. 아래 명령으로 로컬 브리지를 켜면
                  이음오피스처럼 본인 구독(Claude Code, Codex)과 로컬 MCP 서버를 API 키 없이 안전하게 연결할 수 있습니다.
                </p>
                <pre className="p-2.5 rounded bg-black/60 text-emerald-300 text-[11px] overflow-x-auto">
                  node bridge/maruwrite-bridge.mjs
                </pre>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                <div>
                  <label className="block text-slate-400 mb-1">로컬 브리지 주소</label>
                  <input
                    value={draft.bridgeUrl}
                    onChange={(e) => setDraft({ ...draft, bridgeUrl: e.target.value })}
                    className="w-full px-3 py-2 rounded-lg bg-slate-950 border border-slate-700 text-slate-100"
                  />
                </div>
                <div>
                  <label className="block text-slate-400 mb-1">백엔드 선택</label>
                  <select
                    value={draft.bridgeBackend}
                    onChange={(e) =>
                      setDraft({
                        ...draft,
                        bridgeBackend: e.target.value as AISettings['bridgeBackend'],
                      })
                    }
                    className="w-full px-3 py-2 rounded-lg bg-slate-950 border border-slate-700 text-slate-100"
                  >
                    <option value="claude-code">Claude Code CLI (본인 구독)</option>
                    <option value="codex">OpenAI Codex CLI (본인 구독)</option>
                    <option value="mcp">로컬 MCP 게이트웨이</option>
                  </select>
                </div>
              </div>

              <div>
                <label className="block text-slate-400 mb-1">일회용 Bearer 토큰 (AES-256-GCM 암호화 보관)</label>
                <input
                  type="password"
                  value={secDraft.bridgeToken ?? ''}
                  onChange={(e) => setSecDraft({ ...secDraft, bridgeToken: e.target.value })}
                  placeholder="브리지 실행 시 생성된 64자리 보안 토큰"
                  className="w-full px-3 py-2 rounded-lg bg-slate-950 border border-slate-700 text-slate-100"
                />
              </div>
            </div>
          )}

          {tab === 'drive' && (
            <div className="space-y-3">
              <div className="p-3 rounded-xl bg-slate-950 border border-slate-800 text-slate-300 space-y-1">
                <div className="font-medium text-sky-300">Zero-Backend 구글 드라이브 직접 백업</div>
                <p className="text-[11px] text-slate-400">
                  Google Cloud Console에서 발급한 본인의 OAuth 웹 클라이언트 ID를 입력하면, 중간 서버 없이 브라우저에서 내 구글 드라이브로 워크스페이스를 직접 백업·복원합니다.
                </p>
              </div>
              <div>
                <label className="block text-slate-400 mb-1">Google OAuth Client ID</label>
                <input
                  value={draft.googleClientId}
                  onChange={(e) => setDraft({ ...draft, googleClientId: e.target.value })}
                  placeholder="1234567890-xxxx.apps.googleusercontent.com"
                  className="w-full px-3 py-2 rounded-lg bg-slate-950 border border-slate-700 text-slate-100"
                />
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <button
                  disabled={!draft.googleClientId.trim()}
                  onClick={() => {
                    onSaveSettings(draft);
                    window.location.href = buildGoogleOAuthUrl(draft.googleClientId.trim());
                  }}
                  className="px-3 py-1.5 rounded-lg bg-sky-600 hover:bg-sky-500 disabled:opacity-40 text-white"
                >
                  Google 계정 연결
                </button>
                <button
                  disabled={!googleToken}
                  onClick={() => void onBackupDrive()}
                  className="px-3 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-500 disabled:opacity-40 text-white"
                >
                  드라이브에 백업
                </button>
                <button
                  disabled={!googleToken}
                  onClick={() => void onRestoreDrive()}
                  className="px-3 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 disabled:opacity-40 text-slate-200"
                >
                  드라이브에서 복원
                </button>
                <span className="text-[11px] text-slate-400">
                  {googleToken ? '연결됨' : '미연결'}
                </span>
              </div>
            </div>
          )}
        </div>

        {/* Footer */}
        <div className="flex items-center justify-between px-5 py-3 border-t border-slate-800 bg-slate-950/60">
          <span className="text-xs text-emerald-400">{status}</span>
          <div className="flex gap-2">
            <button onClick={onClose} className="px-3 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-xs text-slate-200">
              닫기
            </button>
            <button
              onClick={() => void handleSaveAll()}
              className="px-4 py-1.5 rounded-lg bg-indigo-600 hover:bg-indigo-500 text-xs font-medium text-white"
            >
              암호화 저장
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
