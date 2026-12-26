import React, { useState } from 'react';
import { Download, Plus, Sparkles, Trash2, Upload, X } from 'lucide-react';
import type { SkillDefinition } from '../types';
import {
  exportSkillToMarkdown,
  parseMarkdownSkill,
} from '../skills/builtInSkills';
import { triggerDownload } from '../formats/officeFormats';

interface Props {
  open: boolean;
  onClose: () => void;
  skills: SkillDefinition[];
  onAddCustomSkill: (skill: SkillDefinition) => void;
  onDeleteCustomSkill: (id: string) => void;
  onRunSkill: (skill: SkillDefinition) => void;
}

export const SkillsModal: React.FC<Props> = ({
  open,
  onClose,
  skills,
  onAddCustomSkill,
  onDeleteCustomSkill,
  onRunSkill,
}) => {
  const [query, setQuery] = useState('');
  const [creating, setCreating] = useState(false);
  const [name, setName] = useState('');
  const [desc, setDesc] = useState('');
  const [prompt, setPrompt] = useState('');

  if (!open) return null;

  const filtered = skills.filter(
    (s) =>
      s.name.toLowerCase().includes(query.toLowerCase()) ||
      s.description.toLowerCase().includes(query.toLowerCase()) ||
      s.category.toLowerCase().includes(query.toLowerCase())
  );

  const handleImportMd = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const text = await file.text();
    const parsed = parseMarkdownSkill(text, file.name.replace(/\.md$/i, ''));
    onAddCustomSkill(parsed);
    e.target.value = '';
  };

  const handleCreate = () => {
    if (!name.trim() || !prompt.trim()) return;
    onAddCustomSkill({
      id: `custom-${Date.now()}`,
      name: name.trim(),
      category: '커스텀 스킬',
      description: desc.trim() || '사용자 정의 글쓰기 스킬',
      modes: ['admin', 'novel', 'academic', 'community'],
      builtIn: false,
      systemPrompt: prompt.trim(),
      userTemplate: '{{content}}',
    });
    setName('');
    setDesc('');
    setPrompt('');
    setCreating(false);
  };

  return (
    <div className="fixed inset-0 z-50 bg-black/70 backdrop-blur-sm flex items-center justify-center p-4">
      <div className="w-full max-w-2xl rounded-2xl bg-slate-900 border border-slate-700 shadow-2xl overflow-hidden flex flex-col max-h-[85vh]">
        <div className="flex items-center justify-between px-5 py-3.5 border-b border-slate-800">
          <div className="flex items-center gap-2 text-sm font-semibold text-white">
            <Sparkles className="w-4 h-4 text-amber-400" />
            <span>에이전트 스킬 라이브러리 (내장 6종 + Markdown 스킬)</span>
          </div>
          <button onClick={onClose} className="p-1 rounded hover:bg-slate-800 text-slate-400">
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-4 border-b border-slate-800 flex flex-wrap items-center gap-2 text-xs">
          <input
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="스킬 검색 (행안부, 휴머나이저, 회의록, 카피에디팅...)"
            className="flex-1 min-w-[200px] px-3 py-1.5 rounded-lg bg-slate-950 border border-slate-700 text-slate-100"
          />
          <label className="px-3 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-200 cursor-pointer flex items-center gap-1">
            <Upload className="w-3.5 h-3.5" /> .md 스킬 가져오기
            <input type="file" accept=".md,.txt" onChange={(e) => void handleImportMd(e)} className="hidden" />
          </label>
          <button
            onClick={() => setCreating((v) => !v)}
            className="px-3 py-1.5 rounded-lg bg-indigo-600 hover:bg-indigo-500 text-white flex items-center gap-1"
          >
            <Plus className="w-3.5 h-3.5" /> 새 스킬 만들기
          </button>
        </div>

        <div className="p-4 overflow-y-auto space-y-3 text-xs">
          {creating && (
            <div className="p-4 rounded-xl bg-slate-950 border border-indigo-500/50 space-y-2.5">
              <input
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="스킬 이름 (예: 웹소설 대사 윤문기)"
                className="w-full px-3 py-1.5 rounded bg-slate-900 border border-slate-700 text-slate-100"
              />
              <input
                value={desc}
                onChange={(e) => setDesc(e.target.value)}
                placeholder="짧은 설명"
                className="w-full px-3 py-1.5 rounded bg-slate-900 border border-slate-700 text-slate-100"
              />
              <textarea
                value={prompt}
                onChange={(e) => setPrompt(e.target.value)}
                rows={4}
                placeholder="시스템 프롬프트 (스킬 지침)"
                className="w-full px-3 py-2 rounded bg-slate-900 border border-slate-700 text-slate-100"
              />
              <div className="flex justify-end gap-2">
                <button onClick={() => setCreating(false)} className="px-3 py-1 rounded bg-slate-800 text-slate-300">
                  취소
                </button>
                <button onClick={handleCreate} className="px-3 py-1 rounded bg-indigo-600 text-white">
                  저장
                </button>
              </div>
            </div>
          )}

          {filtered.map((s) => (
            <div
              key={s.id}
              className="p-3.5 rounded-xl bg-slate-950/70 border border-slate-800 hover:border-slate-700 flex items-start justify-between gap-3"
            >
              <div className="space-y-1">
                <div className="flex items-center gap-2">
                  <span className="font-semibold text-slate-100">{s.name}</span>
                  <span className="text-[10px] px-1.5 py-0.5 rounded bg-slate-800 text-slate-400">
                    {s.category}
                  </span>
                </div>
                <p className="text-slate-400">{s.description}</p>
              </div>
              <div className="flex items-center gap-1.5 shrink-0">
                <button
                  onClick={() => {
                    onRunSkill(s);
                    onClose();
                  }}
                  className="px-3 py-1.5 rounded-lg bg-indigo-600 hover:bg-indigo-500 text-white font-medium"
                >
                  실행
                </button>
                <button
                  title="Markdown 스킬 내보내기"
                  onClick={() =>
                    triggerDownload(
                      new Blob([exportSkillToMarkdown(s)], { type: 'text/markdown;charset=utf-8' }),
                      `${s.id}.skill.md`
                    )
                  }
                  className="p-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-300"
                >
                  <Download className="w-3.5 h-3.5" />
                </button>
                {!s.builtIn && (
                  <button
                    onClick={() => onDeleteCustomSkill(s.id)}
                    className="p-1.5 rounded-lg bg-slate-800 hover:bg-rose-900/60 text-slate-400 hover:text-rose-300"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                )}
              </div>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
};
