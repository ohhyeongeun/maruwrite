import React, { useState } from 'react';
import { Combine, X } from 'lucide-react';
import type { WorkspaceDoc, WritingMode } from '../types';
import { combineDocumentsToMarkdown, markdownToSlides } from '../formats/officeFormats';

interface Props {
  open: boolean;
  onClose: () => void;
  docs: WorkspaceDoc[];
  onCreateCombinedDoc: (title: string, content: string, mode: WritingMode) => void;
  onCreateCombinedSlides: (title: string, slides: ReturnType<typeof markdownToSlides>) => void;
}

export const CombineModal: React.FC<Props> = ({
  open,
  onClose,
  docs,
  onCreateCombinedDoc,
  onCreateCombinedSlides,
}) => {
  const [selectedIds, setSelectedIds] = useState<string[]>(() => docs.slice(0, 3).map((d) => d.id));
  const [title, setTitle] = useState('통합 마스터 문서');
  const [target, setTarget] = useState<'admin' | 'novel' | 'academic' | 'community' | 'slides'>('admin');

  if (!open) return null;

  const toggle = (id: string) => {
    setSelectedIds((prev) =>
      prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]
    );
  };

  const handleMerge = () => {
    const picked = docs.filter((d) => selectedIds.includes(d.id));
    if (picked.length === 0) return;
    const mergedMd = combineDocumentsToMarkdown(picked, title);
    if (target === 'slides') {
      onCreateCombinedSlides(title, markdownToSlides(title, mergedMd));
    } else {
      onCreateCombinedDoc(title, mergedMd, target);
    }
    onClose();
  };

  return (
    <div className="fixed inset-0 z-50 bg-black/70 backdrop-blur-sm flex items-center justify-center p-4">
      <div className="w-full max-w-lg rounded-2xl bg-slate-900 border border-slate-700 shadow-2xl overflow-hidden">
        <div className="flex items-center justify-between px-5 py-3.5 border-b border-slate-800">
          <div className="flex items-center gap-2 text-sm font-semibold text-white">
            <Combine className="w-4 h-4 text-indigo-400" />
            <span>다중 파일 → 단일 문서 · 매체 통합</span>
          </div>
          <button onClick={onClose} className="p-1 rounded hover:bg-slate-800 text-slate-400">
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-5 space-y-4 text-xs">
          <div>
            <label className="block text-slate-400 mb-1">생성할 통합 결과 제목</label>
            <input
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              className="w-full px-3 py-2 rounded-lg bg-slate-950 border border-slate-700 text-slate-100"
            />
          </div>

          <div>
            <label className="block text-slate-400 mb-1.5">합칠 로컬 문서/시트/슬라이드/마인드맵/다이어그램 선택</label>
            <div className="max-h-52 overflow-y-auto space-y-1.5 pr-1">
              {docs.map((d) => (
                <label
                  key={d.id}
                  className="flex items-center justify-between p-2.5 rounded-lg bg-slate-950 border border-slate-800 cursor-pointer hover:border-slate-700"
                >
                  <div className="flex items-center gap-2">
                    <input
                      type="checkbox"
                      checked={selectedIds.includes(d.id)}
                      onChange={() => toggle(d.id)}
                      className="accent-indigo-500"
                    />
                    <span className="text-slate-200">{d.title}</span>
                  </div>
                  <span className="text-[10px] uppercase px-1.5 py-0.5 rounded bg-slate-800 text-slate-400">
                    {d.kind}
                  </span>
                </label>
              ))}
            </div>
          </div>

          <div>
            <label className="block text-slate-400 mb-1">변환할 목표 매체</label>
            <select
              value={target}
              onChange={(e) => setTarget(e.target.value as typeof target)}
              className="w-full px-3 py-2 rounded-lg bg-slate-950 border border-slate-700 text-slate-100"
            >
              <option value="admin">행안부 공문서 / 행정 보고서 (MD · HWPX · DOCX)</option>
              <option value="academic">논문 / 학술 보고서</option>
              <option value="novel">웹소설 / 창작 원고</option>
              <option value="community">커뮤니티 / 블로그 아티클</option>
              <option value="slides">프레젠테이션 슬라이드 (.pptx)</option>
            </select>
          </div>
        </div>

        <div className="flex justify-end gap-2 px-5 py-3 border-t border-slate-800 bg-slate-950/60">
          <button onClick={onClose} className="px-3 py-1.5 rounded-lg bg-slate-800 text-xs text-slate-200">
            취소
          </button>
          <button
            disabled={selectedIds.length === 0}
            onClick={handleMerge}
            className="px-4 py-1.5 rounded-lg bg-indigo-600 hover:bg-indigo-500 disabled:opacity-40 text-xs font-medium text-white"
          >
            {selectedIds.length}개 파일 통합 생성
          </button>
        </div>
      </div>
    </div>
  );
};
