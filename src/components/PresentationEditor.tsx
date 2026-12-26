import React, { useState } from 'react';
import { Download, Play, Plus, Presentation, Trash2, X } from 'lucide-react';
import type { SlideItem } from '../types';
import { exportPptx, triggerDownload } from '../formats/officeFormats';

interface Props {
  title: string;
  slides: SlideItem[];
  onChange: (slides: SlideItem[]) => void;
}

const THEME_CLASSES: Record<SlideItem['theme'], string> = {
  indigo: 'bg-gradient-to-br from-indigo-950 via-slate-900 to-slate-950 text-white border-indigo-500/30',
  slate: 'bg-gradient-to-br from-slate-900 to-slate-950 text-slate-100 border-slate-700',
  emerald: 'bg-gradient-to-br from-emerald-950 via-slate-900 to-slate-950 text-emerald-50 border-emerald-500/30',
  amber: 'bg-gradient-to-br from-amber-950 via-slate-900 to-slate-950 text-amber-50 border-amber-500/30',
  paper: 'bg-white text-slate-900 border-slate-300',
};

export const PresentationEditor: React.FC<Props> = ({ title, slides, onChange }) => {
  const [idx, setIdx] = useState(0);
  const [presenting, setPresenting] = useState(false);

  const safeSlides =
    slides.length > 0
      ? slides
      : [{ id: 's1', title: '새 슬라이드', bullets: ['핵심 내용을 입력하세요.'], notes: '', theme: 'indigo' as const }];
  const cur = safeSlides[Math.min(idx, safeSlides.length - 1)];

  const updateCurrent = (patch: Partial<SlideItem>) => {
    const next = safeSlides.map((s, i) => (i === idx ? { ...s, ...patch } : s));
    onChange(next);
  };

  const addSlide = () => {
    const next: SlideItem = {
      id: `sl-${Date.now()}`,
      title: `슬라이드 ${safeSlides.length + 1}`,
      bullets: ['핵심 포인트 1', '핵심 포인트 2'],
      notes: '',
      theme: cur.theme,
    };
    onChange([...safeSlides, next]);
    setIdx(safeSlides.length);
  };

  const removeSlide = (removeIdx: number) => {
    if (safeSlides.length <= 1) return;
    const next = safeSlides.filter((_, i) => i !== removeIdx);
    onChange(next);
    setIdx(Math.max(0, removeIdx - 1));
  };

  const handleExportPptx = async () => {
    const blob = await exportPptx(safeSlides);
    triggerDownload(blob, `${title.replace(/\.pptx$/i, '')}.pptx`);
  };

  if (presenting) {
    return (
      <div className={`fixed inset-0 z-50 flex flex-col justify-between p-12 ${THEME_CLASSES[cur.theme]}`}>
        <div className="flex justify-between items-center opacity-70 text-sm">
          <span>
            {title} — {idx + 1} / {safeSlides.length}
          </span>
          <button
            onClick={() => setPresenting(false)}
            className="px-3 py-1 rounded bg-black/30 hover:bg-black/50 flex items-center gap-1"
          >
            <X className="w-4 h-4" /> 발표 종료
          </button>
        </div>
        <div className="max-w-4xl mx-auto w-full space-y-6">
          <h1 className="text-5xl font-bold tracking-tight">{cur.title}</h1>
          {cur.subtitle && <p className="text-xl opacity-80">{cur.subtitle}</p>}
          <ul className="space-y-4 text-2xl list-disc pl-8">
            {cur.bullets.map((b, bi) => (
              <li key={bi}>{b}</li>
            ))}
          </ul>
        </div>
        <div className="flex justify-center gap-4">
          <button
            disabled={idx === 0}
            onClick={() => setIdx((i) => Math.max(0, i - 1))}
            className="px-4 py-2 rounded bg-black/30 disabled:opacity-30"
          >
            이전
          </button>
          <button
            disabled={idx >= safeSlides.length - 1}
            onClick={() => setIdx((i) => Math.min(safeSlides.length - 1, i + 1))}
            className="px-4 py-2 rounded bg-black/30 disabled:opacity-30"
          >
            다음
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="flex flex-col h-full bg-slate-950">
      <div className="flex items-center justify-between px-4 py-2 border-b border-slate-800 bg-slate-900/70">
        <div className="flex items-center gap-2 text-xs text-slate-300">
          <Presentation className="w-4 h-4 text-amber-400" />
          <span>총 {safeSlides.length}장</span>
          <select
            value={cur.theme}
            onChange={(e) => updateCurrent({ theme: e.target.value as SlideItem['theme'] })}
            className="ml-2 px-2 py-1 rounded bg-slate-950 border border-slate-700 text-xs text-slate-200"
          >
            <option value="indigo">테마: 인디고</option>
            <option value="slate">테마: 다크 슬레이트</option>
            <option value="emerald">테마: 에메랄드</option>
            <option value="amber">테마: 앰버</option>
            <option value="paper">테마: 화이트 페이퍼</option>
          </select>
        </div>
        <div className="flex items-center gap-1.5">
          <button onClick={addSlide} className="px-2.5 py-1 text-xs rounded bg-slate-800 hover:bg-slate-700 text-slate-200 flex items-center gap-1">
            <Plus className="w-3.5 h-3.5" /> 슬라이드 추가
          </button>
          <button onClick={() => setPresenting(true)} className="px-2.5 py-1 text-xs rounded bg-indigo-600 hover:bg-indigo-500 text-white flex items-center gap-1">
            <Play className="w-3.5 h-3.5" /> 발표 모드
          </button>
          <button onClick={handleExportPptx} className="px-2.5 py-1 text-xs rounded bg-amber-600/80 hover:bg-amber-500 text-white flex items-center gap-1">
            <Download className="w-3.5 h-3.5" /> .pptx
          </button>
        </div>
      </div>

      <div className="flex flex-1 min-h-0">
        {/* Slide thumbnails */}
        <div className="w-48 border-r border-slate-800 p-2 overflow-y-auto space-y-2 bg-slate-900/40">
          {safeSlides.map((s, i) => (
            <div
              key={s.id}
              onClick={() => setIdx(i)}
              className={`group relative p-2.5 rounded-lg border cursor-pointer transition ${
                i === idx ? 'border-indigo-500 bg-indigo-950/40' : 'border-slate-800 bg-slate-900/60 hover:border-slate-700'
              }`}
            >
              <div className="text-[10px] text-slate-500 mb-1">#{i + 1}</div>
              <div className="text-xs font-medium text-slate-200 truncate">{s.title}</div>
              <div className="text-[10px] text-slate-400 truncate mt-0.5">{s.bullets.length}개 항목</div>
              {safeSlides.length > 1 && (
                <button
                  onClick={(e) => {
                    e.stopPropagation();
                    removeSlide(i);
                  }}
                  className="hidden group-hover:block absolute top-1.5 right-1.5 p-1 text-slate-400 hover:text-rose-400"
                >
                  <Trash2 className="w-3 h-3" />
                </button>
              )}
            </div>
          ))}
        </div>

        {/* Slide canvas + editor */}
        <div className="flex-1 p-5 overflow-y-auto flex flex-col gap-4">
          <div className={`aspect-video w-full max-w-3xl mx-auto rounded-xl border p-8 flex flex-col justify-center shadow-xl ${THEME_CLASSES[cur.theme]}`}>
            <input
              value={cur.title}
              onChange={(e) => updateCurrent({ title: e.target.value })}
              className="text-3xl font-bold bg-transparent focus:outline-none border-b border-transparent focus:border-current/30 pb-1"
              placeholder="슬라이드 제목"
            />
            <input
              value={cur.subtitle ?? ''}
              onChange={(e) => updateCurrent({ subtitle: e.target.value })}
              className="mt-2 text-sm opacity-75 bg-transparent focus:outline-none"
              placeholder="부제목 (선택)"
            />
            <textarea
              value={cur.bullets.join('\n')}
              onChange={(e) =>
                updateCurrent({
                  bullets: e.target.value.split('\n'),
                })
              }
              rows={6}
              className="mt-6 text-base leading-relaxed bg-transparent focus:outline-none resize-none"
              placeholder="한 줄에 하나씩 핵심 항목을 입력하세요..."
            />
          </div>

          <div className="max-w-3xl mx-auto w-full">
            <label className="text-xs text-slate-400 block mb-1">발표자 노트</label>
            <textarea
              value={cur.notes}
              onChange={(e) => updateCurrent({ notes: e.target.value })}
              rows={2}
              className="w-full rounded-lg bg-slate-900 border border-slate-800 p-2.5 text-xs text-slate-200 focus:outline-none focus:border-indigo-500"
              placeholder="발표 시 참고할 메모를 입력하세요..."
            />
          </div>
        </div>
      </div>
    </div>
  );
};
