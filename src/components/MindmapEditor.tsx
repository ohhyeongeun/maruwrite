import React from 'react';
import { Download, FileText, Network, Plus, Presentation, Trash2 } from 'lucide-react';
import type { MindmapNode, SlideItem } from '../types';
import {
  exportXmind,
  mindmapToMarkdown,
  mindmapToSlides,
  triggerDownload,
} from '../formats/officeFormats';

interface Props {
  title: string;
  root: MindmapNode;
  onChange: (root: MindmapNode) => void;
  onConvertToDoc: (markdown: string, title: string) => void;
  onConvertToSlides: (slides: SlideItem[], title: string) => void;
}

function updateNodeInTree(
  node: MindmapNode,
  targetId: string,
  updater: (n: MindmapNode) => MindmapNode
): MindmapNode {
  if (node.id === targetId) return updater(node);
  return { ...node, children: node.children.map((c) => updateNodeInTree(c, targetId, updater)) };
}

function deleteNodeInTree(node: MindmapNode, targetId: string): MindmapNode {
  return {
    ...node,
    children: node.children
      .filter((c) => c.id !== targetId)
      .map((c) => deleteNodeInTree(c, targetId)),
  };
}

const BRANCH_COLORS = [
  'border-indigo-500/60 bg-indigo-950/40',
  'border-emerald-500/60 bg-emerald-950/40',
  'border-amber-500/60 bg-amber-950/40',
  'border-sky-500/60 bg-sky-950/40',
  'border-rose-500/60 bg-rose-950/40',
];

export const MindmapEditor: React.FC<Props> = ({
  title,
  root,
  onChange,
  onConvertToDoc,
  onConvertToSlides,
}) => {
  const addChild = (parentId: string) => {
    const newChild: MindmapNode = {
      id: `mm-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      text: '새 아이디어',
      children: [],
    };
    onChange(updateNodeInTree(root, parentId, (n) => ({ ...n, children: [...n.children, newChild] })));
  };

  const renameNode = (id: string, text: string) => {
    onChange(updateNodeInTree(root, id, (n) => ({ ...n, text })));
  };

  const removeNode = (id: string) => {
    if (id === root.id) return;
    onChange(deleteNodeInTree(root, id));
  };

  const handleExportXmind = async () => {
    const blob = await exportXmind(root);
    triggerDownload(blob, `${title.replace(/\.xmind$/i, '')}.xmind`);
  };

  const renderNode = (node: MindmapNode, depth: number, colorIdx: number) => {
    const style =
      depth === 0
        ? 'border-indigo-400 bg-indigo-600/30 text-white font-bold text-sm'
        : BRANCH_COLORS[colorIdx % BRANCH_COLORS.length];

    return (
      <div key={node.id} className="flex items-start gap-3">
        <div className={`group flex items-center gap-1.5 px-3 py-2 rounded-xl border ${style} min-w-[160px] shadow`}>
          <input
            value={node.text}
            onChange={(e) => renameNode(node.id, e.target.value)}
            className="bg-transparent focus:outline-none text-xs w-full text-slate-100"
          />
          <button
            onClick={() => addChild(node.id)}
            title="하위 가지 추가"
            className="p-0.5 rounded hover:bg-white/10 text-slate-300"
          >
            <Plus className="w-3.5 h-3.5" />
          </button>
          {depth > 0 && (
            <button
              onClick={() => removeNode(node.id)}
              title="삭제"
              className="p-0.5 rounded hover:bg-white/10 text-slate-400 hover:text-rose-400"
            >
              <Trash2 className="w-3.5 h-3.5" />
            </button>
          )}
        </div>

        {node.children.length > 0 && (
          <div className="flex flex-col gap-2.5 pl-4 border-l border-slate-700/80">
            {node.children.map((child, idx) =>
              renderNode(child, depth + 1, depth === 0 ? idx : colorIdx)
            )}
          </div>
        )}
      </div>
    );
  };

  return (
    <div className="flex flex-col h-full bg-slate-950">
      <div className="flex flex-wrap items-center justify-between gap-2 px-4 py-2 border-b border-slate-800 bg-slate-900/70">
        <div className="flex items-center gap-2 text-xs text-slate-300">
          <Network className="w-4 h-4 text-sky-400" />
          <span>XMind 호환 마인드맵 (노드를 클릭해 수정 · + 버튼으로 가지 추가)</span>
        </div>
        <div className="flex items-center gap-1.5">
          <button
            onClick={() => onConvertToDoc(mindmapToMarkdown(root), `${root.text} (문서)`)}
            className="px-2.5 py-1 text-xs rounded bg-indigo-600/80 hover:bg-indigo-500 text-white flex items-center gap-1"
          >
            <FileText className="w-3.5 h-3.5" /> 문서로 변환
          </button>
          <button
            onClick={() => onConvertToSlides(mindmapToSlides(root), `${root.text} (발표)`)}
            className="px-2.5 py-1 text-xs rounded bg-amber-600/80 hover:bg-amber-500 text-white flex items-center gap-1"
          >
            <Presentation className="w-3.5 h-3.5" /> 슬라이드로 변환
          </button>
          <button
            onClick={handleExportXmind}
            className="px-2.5 py-1 text-xs rounded bg-sky-600/80 hover:bg-sky-500 text-white flex items-center gap-1"
          >
            <Download className="w-3.5 h-3.5" /> .xmind
          </button>
        </div>
      </div>

      <div className="flex-1 overflow-auto p-6 bg-[radial-gradient(#1e293b_1px,transparent_1px)] [background-size:20px_20px]">
        {renderNode(root, 0, 0)}
      </div>
    </div>
  );
};
