import React, { useMemo } from 'react';
import { Download, GitBranch } from 'lucide-react';
import {
  exportDrawio,
  parseDiagramSyntax,
  triggerDownload,
} from '../formats/officeFormats';

interface Props {
  title: string;
  syntax: string;
  onChange: (syntax: string) => void;
}

export const DiagramEditor: React.FC<Props> = ({ title, syntax, onChange }) => {
  const graph = useMemo(() => parseDiagramSyntax(syntax), [syntax]);

  const layout = useMemo(() => {
    const positions = new Map<string, { x: number; y: number }>();
    graph.nodes.forEach((n, idx) => {
      const col = idx % 3;
      const row = Math.floor(idx / 3);
      positions.set(n.id, { x: 40 + col * 240, y: 40 + row * 120 });
    });
    return positions;
  }, [graph]);

  const handleExportDrawio = () => {
    const xml = exportDrawio(title, syntax);
    triggerDownload(
      new Blob([xml], { type: 'application/xml;charset=utf-8' }),
      `${title.replace(/\.drawio$/i, '')}.drawio`
    );
  };

  return (
    <div className="flex flex-col h-full bg-slate-950">
      <div className="flex items-center justify-between px-4 py-2 border-b border-slate-800 bg-slate-900/70">
        <div className="flex items-center gap-2 text-xs text-slate-300">
          <GitBranch className="w-4 h-4 text-violet-400" />
          <span>Draw.io / Mermaid 호환 로컬 다이어그램 (서버 전송 없음)</span>
        </div>
        <button
          onClick={handleExportDrawio}
          className="px-2.5 py-1 text-xs rounded bg-violet-600/80 hover:bg-violet-500 text-white flex items-center gap-1"
        >
          <Download className="w-3.5 h-3.5" /> .drawio 내보내기
        </button>
      </div>

      <div className="flex-1 grid grid-cols-1 lg:grid-cols-2 min-h-0">
        <div className="border-r border-slate-800 flex flex-col p-3">
          <div className="text-[11px] text-slate-400 mb-1.5">
            문법: <code className="text-indigo-300">A[시작] --&gt;|설명| B[다음 단계]</code>
          </div>
          <textarea
            value={syntax}
            onChange={(e) => onChange(e.target.value)}
            className="flex-1 w-full rounded-lg bg-slate-900 border border-slate-800 p-3 font-mono text-xs text-slate-200 focus:outline-none focus:border-indigo-500 resize-none"
          />
        </div>

        <div className="overflow-auto p-4 bg-[radial-gradient(#1e293b_1px,transparent_1px)] [background-size:18px_18px]">
          <svg width="780" height={Math.max(420, Math.ceil(graph.nodes.length / 3) * 140 + 80)} className="w-full">
            <defs>
              <marker id="arrow" markerWidth="10" markerHeight="7" refX="9" refY="3.5" orient="auto">
                <polygon points="0 0, 10 3.5, 0 7" fill="#818cf8" />
              </marker>
            </defs>

            {graph.edges.map((e, idx) => {
              const p1 = layout.get(e.from);
              const p2 = layout.get(e.to);
              if (!p1 || !p2) return null;
              const x1 = p1.x + 90;
              const y1 = p1.y + 28;
              const x2 = p2.x + 90;
              const y2 = p2.y + 28;
              const mx = (x1 + x2) / 2;
              const my = (y1 + y2) / 2 - 8;
              return (
                <g key={idx}>
                  <line
                    x1={x1}
                    y1={y1}
                    x2={x2}
                    y2={y2}
                    stroke="#6366f1"
                    strokeWidth="2"
                    markerEnd="url(#arrow)"
                  />
                  {e.label && (
                    <text x={mx} y={my} textAnchor="middle" fill="#cbd5e1" fontSize="11">
                      {e.label}
                    </text>
                  )}
                </g>
              );
            })}

            {graph.nodes.map((n) => {
              const pos = layout.get(n.id);
              if (!pos) return null;
              return (
                <g key={n.id} transform={`translate(${pos.x}, ${pos.y})`}>
                  <rect
                    width="180"
                    height="56"
                    rx="10"
                    fill="#1e1b4b"
                    stroke="#818cf8"
                    strokeWidth="1.5"
                  />
                  <text
                    x="90"
                    y="32"
                    textAnchor="middle"
                    fill="#f8fafc"
                    fontSize="12"
                    fontWeight="500"
                  >
                    {n.label.length > 22 ? `${n.label.slice(0, 21)}…` : n.label}
                  </text>
                </g>
              );
            })}
          </svg>
        </div>
      </div>
    </div>
  );
};
