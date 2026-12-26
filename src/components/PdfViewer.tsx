import React from 'react';
import { FileText, FileType2 } from 'lucide-react';
import type { PdfData } from '../types';

interface Props {
  title: string;
  pdf: PdfData;
  onUpdateText: (text: string) => void;
  onConvertToDoc: (markdown: string, title: string) => void;
}

export const PdfViewer: React.FC<Props> = ({
  title,
  pdf,
  onUpdateText,
  onConvertToDoc,
}) => {
  return (
    <div className="flex flex-col h-full bg-slate-950">
      <div className="flex items-center justify-between px-4 py-2 border-b border-slate-800 bg-slate-900/70">
        <div className="flex items-center gap-2 text-xs text-slate-300">
          <FileType2 className="w-4 h-4 text-rose-400" />
          <span>로컬 PDF 뷰어 · 메모/추출 ({pdf.fileName})</span>
        </div>
        <button
          onClick={() => onConvertToDoc(`# ${title}\n\n${pdf.extractedText}`, `${title} (텍스트 문서)`)}
          className="px-2.5 py-1 text-xs rounded bg-indigo-600 hover:bg-indigo-500 text-white flex items-center gap-1"
        >
          <FileText className="w-3.5 h-3.5" /> 편집 문서로 변환
        </button>
      </div>

      <div className="flex-1 grid grid-cols-1 lg:grid-cols-2 min-h-0">
        <div className="border-r border-slate-800 bg-slate-900/50 flex items-center justify-center">
          {pdf.dataUrl ? (
            <iframe
              src={pdf.dataUrl}
              title={title}
              className="w-full h-full border-0"
            />
          ) : (
            <div className="text-center p-6 text-slate-400 text-xs space-y-2">
              <p>PDF 파일은 로컬 브라우저 세션에서 미리보기됩니다.</p>
              <p>새로고침 후에는 상단 &quot;로컬 파일 열기&quot;로 다시 불러오세요.</p>
            </div>
          )}
        </div>
        <div className="flex flex-col p-4">
          <label className="text-xs text-slate-400 mb-2">
            PDF 추출 텍스트 / 요약 노트 (AI 스킬 및 문서 통합에 바로 사용 가능)
          </label>
          <textarea
            value={pdf.extractedText}
            onChange={(e) => onUpdateText(e.target.value)}
            className="flex-1 rounded-lg bg-slate-900 border border-slate-800 p-3 text-xs text-slate-200 leading-relaxed focus:outline-none focus:border-indigo-500 resize-none"
            placeholder="PDF에서 복사하거나 요약한 텍스트를 기록해 두면 다른 문서와 하나로 합치거나 AI 스킬을 실행할 수 있습니다."
          />
        </div>
      </div>
    </div>
  );
};
