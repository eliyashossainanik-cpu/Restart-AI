import { useEffect, useMemo, useRef, useState } from 'react';
import {
  Download,
  Eraser,
  Highlighter,
  PenLine,
  Send,
  Sparkles,
  Trash2,
} from 'lucide-react';
import type { BoardCommand, Language } from '../types/studio';
import { computeBoardLayout } from '../utils/boardLayout';

interface WhiteboardCanvasProps {
  language: Language;
  commands: BoardCommand[];
  onAskAboutBoard: (imageDataUrl: string) => void;
  onTriggerAutoDraw: () => void;
  compact?: boolean;
}

type ToolMode = 'pen' | 'highlighter' | 'eraser';

const PEN_COLORS = ['#231F1B', '#A6382C', '#2D6E4E', '#B88625', '#1F5673', '#6B5D4D'];

export function WhiteboardCanvas({
  language,
  commands,
  onAskAboutBoard,
  onTriggerAutoDraw,
  compact = false,
}: WhiteboardCanvasProps) {
  const wrapperRef = useRef<HTMLDivElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const [boardWidth, setBoardWidth] = useState(760);
  const [tool, setTool] = useState<ToolMode>('pen');
  const [color, setColor] = useState('#231F1B');
  const [revealedCount, setRevealedCount] = useState(commands.length);
  const isDrawingRef = useRef(false);
  const lastPointRef = useRef<{ x: number; y: number } | null>(null);

  // Track container width for auto-layout diagram
  useEffect(() => {
    const el = wrapperRef.current;
    if (!el) return;
    const updateSize = () => {
      setBoardWidth(Math.max(360, el.clientWidth));
    };
    updateSize();
    const ro = new ResizeObserver(updateSize);
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  // Sync canvas pixel resolution cleanly on mount/resize without wiping unnecessarily
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const rect = canvas.getBoundingClientRect();
    const targetW = Math.max(320, Math.floor(rect.width));
    const targetH = Math.max(320, Math.floor(rect.height));
    if (canvas.width === targetW && canvas.height === targetH) return;

    const snapshot = document.createElement('canvas');
    snapshot.width = canvas.width;
    snapshot.height = canvas.height;
    const sCtx = snapshot.getContext('2d');
    if (sCtx && canvas.width > 0 && canvas.height > 0) {
      sCtx.drawImage(canvas, 0, 0);
    }

    canvas.width = targetW;
    canvas.height = targetH;
    const ctx = canvas.getContext('2d');
    if (ctx && snapshot.width > 0 && snapshot.height > 0) {
      ctx.drawImage(snapshot, 0, 0);
    }
  }, [boardWidth, compact]);

  // Animate AI diagram auto-draw reveal whenever commands change
  useEffect(() => {
    setRevealedCount(0);
    if (commands.length === 0) return;
    let current = 0;
    const timer = window.setInterval(() => {
      current += 1;
      setRevealedCount(current);
      if (current >= commands.length) {
        window.clearInterval(timer);
      }
    }, 180);
    return () => window.clearInterval(timer);
  }, [commands]);

  const layout = useMemo(() => computeBoardLayout(commands, boardWidth), [commands, boardWidth]);

  const getCanvasPoint = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const canvas = canvasRef.current!;
    const rect = canvas.getBoundingClientRect();
    return {
      x: ((e.clientX - rect.left) / rect.width) * canvas.width,
      y: ((e.clientY - rect.top) / rect.height) * canvas.height,
    };
  };

  const handlePointerDown = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    canvas.setPointerCapture(e.pointerId);
    isDrawingRef.current = true;
    lastPointRef.current = getCanvasPoint(e);
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (!isDrawingRef.current || !lastPointRef.current) return;
    const canvas = canvasRef.current;
    const ctx = canvas?.getContext('2d');
    if (!canvas || !ctx) return;

    const pt = getCanvasPoint(e);
    ctx.save();
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';

    if (tool === 'eraser') {
      ctx.globalCompositeOperation = 'destination-out';
      ctx.lineWidth = 22;
      ctx.strokeStyle = 'rgba(0,0,0,1)';
    } else if (tool === 'highlighter') {
      ctx.globalCompositeOperation = 'source-over';
      ctx.globalAlpha = 0.28;
      ctx.lineWidth = 14;
      ctx.strokeStyle = color;
    } else {
      ctx.globalCompositeOperation = 'source-over';
      ctx.globalAlpha = 1;
      ctx.lineWidth = 2.6;
      ctx.strokeStyle = color;
    }

    ctx.beginPath();
    ctx.moveTo(lastPointRef.current.x, lastPointRef.current.y);
    ctx.lineTo(pt.x, pt.y);
    ctx.stroke();
    ctx.restore();

    lastPointRef.current = pt;
  };

  const handlePointerUp = () => {
    isDrawingRef.current = false;
    lastPointRef.current = null;
  };

  const clearDrawing = () => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    ctx?.clearRect(0, 0, canvas.width, canvas.height);
  };

  const exportBoardPng = (): string | null => {
    const drawCanvas = canvasRef.current;
    if (!drawCanvas) return null;

    const out = document.createElement('canvas');
    out.width = Math.max(boardWidth, drawCanvas.width);
    out.height = Math.max(520, layout.contentHeight, drawCanvas.height);
    const ctx = out.getContext('2d');
    if (!ctx) return null;

    // Warm parchment background + subtle graph dots
    ctx.fillStyle = '#FBF8F1';
    ctx.fillRect(0, 0, out.width, out.height);
    ctx.fillStyle = '#D8CEBB';
    for (let x = 16; x < out.width; x += 24) {
      for (let y = 16; y < out.height; y += 24) {
        ctx.fillRect(x, y, 2, 2);
      }
    }

    // Render auto-draw diagram items
    for (const arr of layout.arrows) {
      ctx.strokeStyle = arr.color || '#A6382C';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(arr.x1, arr.y1);
      ctx.lineTo(arr.x2, arr.y2);
      ctx.stroke();
    }
    for (const item of layout.items) {
      const cmd = item.command;
      if (cmd.type === 'heading') {
        ctx.fillStyle = '#231F1B';
        ctx.font = 'bold 20px sans-serif';
        ctx.fillText(cmd.text || '', item.x, item.y + 26);
      } else if (cmd.type === 'node') {
        ctx.fillStyle = '#FBF8F1';
        ctx.strokeStyle = cmd.color || '#A6382C';
        ctx.lineWidth = 2;
        ctx.fillRect(item.x, item.y, item.width, item.height);
        ctx.strokeRect(item.x, item.y, item.width, item.height);
        ctx.fillStyle = '#231F1B';
        ctx.font = 'bold 14px sans-serif';
        ctx.fillText(cmd.text || '', item.x + 12, item.y + 32);
        if (cmd.subtext) {
          ctx.fillStyle = '#6B5D4D';
          ctx.font = '12px sans-serif';
          ctx.fillText(cmd.subtext, item.x + 12, item.y + 54);
        }
      } else if (cmd.type === 'formula') {
        ctx.fillStyle = '#F5EACF';
        ctx.fillRect(item.x, item.y, item.width, item.height);
        ctx.fillStyle = '#882C22';
        ctx.font = 'bold 15px monospace';
        ctx.fillText(cmd.text || '', item.x + 16, item.y + 34);
      } else if (cmd.type === 'bullet' || cmd.type === 'callout') {
        ctx.fillStyle = '#4E453B';
        ctx.font = '13px sans-serif';
        ctx.fillText(cmd.text || '', item.x + 12, item.y + 26);
      }
    }

    ctx.drawImage(drawCanvas, 0, 0);
    return out.toDataURL('image/png');
  };

  const handleDownload = () => {
    const url = exportBoardPng();
    if (!url) return;
    const a = document.createElement('a');
    a.href = url;
    a.download = 'restart-ai-whiteboard.png';
    a.click();
  };

  const handleAskBoard = () => {
    const url = exportBoardPng();
    if (url) onAskAboutBoard(url);
  };

  const visibleItems = layout.items.slice(0, revealedCount);
  const visibleNodeIds = new Set(visibleItems.map((i) => i.command.id));

  return (
    <div className="flex h-full flex-col overflow-hidden rounded-xl border border-[#D8CEBB] bg-[#FDFBF6]">
      {/* Toolbar */}
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#D8CEBB] bg-[#ECE5D5] px-4 py-2.5">
        <div className="flex flex-wrap items-center gap-1.5">
          <button
            type="button"
            onClick={() => setTool('pen')}
            aria-label="Pen tool"
            aria-pressed={tool === 'pen'}
            className={`inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1.5 text-xs font-semibold whitespace-nowrap shrink-0 ${
              tool === 'pen' ? 'bg-[#231F1B] text-[#FBF8F1]' : 'text-[#5B4F40] hover:bg-[#DFD7C6]'
            }`}
          >
            <PenLine className="h-3.5 w-3.5" />
            <span>{language === 'bn' ? 'কলম' : 'Pen'}</span>
          </button>
          <button
            type="button"
            onClick={() => setTool('highlighter')}
            aria-label="Highlighter tool"
            aria-pressed={tool === 'highlighter'}
            className={`inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1.5 text-xs font-semibold whitespace-nowrap shrink-0 ${
              tool === 'highlighter' ? 'bg-[#231F1B] text-[#FBF8F1]' : 'text-[#5B4F40] hover:bg-[#DFD7C6]'
            }`}
          >
            <Highlighter className="h-3.5 w-3.5" />
            <span>{language === 'bn' ? 'মার্কার' : 'Highlight'}</span>
          </button>
          <button
            type="button"
            onClick={() => setTool('eraser')}
            aria-label="Eraser tool"
            aria-pressed={tool === 'eraser'}
            className={`inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1.5 text-xs font-semibold whitespace-nowrap shrink-0 ${
              tool === 'eraser' ? 'bg-[#231F1B] text-[#FBF8F1]' : 'text-[#5B4F40] hover:bg-[#DFD7C6]'
            }`}
          >
            <Eraser className="h-3.5 w-3.5" />
            <span>{language === 'bn' ? 'রাবার' : 'Erase'}</span>
          </button>

          <div className="mx-1 hidden h-5 w-px bg-[#C6B9A0] sm:block" aria-hidden="true" />

          <div className="flex items-center gap-1">
            {PEN_COLORS.map((swatch) => (
              <button
                key={swatch}
                type="button"
                onClick={() => {
                  setColor(swatch);
                  if (tool === 'eraser') setTool('pen');
                }}
                aria-label={`Select color ${swatch}`}
                className={`h-5 w-5 rounded-full border transition-transform ${
                  color === swatch && tool !== 'eraser'
                    ? 'scale-110 border-[#231F1B] ring-2 ring-[#A6382C]/35'
                    : 'border-black/20'
                }`}
                style={{ backgroundColor: swatch }}
              />
            ))}
          </div>
        </div>

        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={onTriggerAutoDraw}
            className="inline-flex items-center gap-1.5 rounded-lg border border-[#D4B876] bg-[#F5EACF] px-2.5 py-1.5 text-xs font-semibold text-[#882C22] hover:bg-[#EEDFB9] whitespace-nowrap shrink-0"
          >
            <Sparkles className="h-3.5 w-3.5" />
            <span>{language === 'bn' ? 'অটো-আঁকুন' : 'Auto-Draw'}</span>
          </button>
          <button
            type="button"
            onClick={handleAskBoard}
            className="inline-flex items-center gap-1.5 rounded-lg bg-[#231F1B] px-2.5 py-1.5 text-xs font-semibold text-[#FBF8F1] hover:bg-[#3A332C] whitespace-nowrap shrink-0"
          >
            <Send className="h-3.5 w-3.5 text-[#F5C77E]" />
            <span>{language === 'bn' ? 'বোর্ড যাচাই' : 'Ask AI'}</span>
          </button>
          <button
            type="button"
            onClick={handleDownload}
            aria-label="Download whiteboard PNG"
            className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-[#C6B9A0] bg-[#FBF8F1] text-[#5B4F40] hover:text-[#231F1B]"
          >
            <Download className="h-3.5 w-3.5" />
          </button>
          <button
            type="button"
            onClick={clearDrawing}
            aria-label="Clear freehand ink"
            className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-[#C6B9A0] bg-[#FBF8F1] text-[#5B4F40] hover:text-[#A6382C]"
          >
            <Trash2 className="h-3.5 w-3.5" />
          </button>
        </div>
      </div>

      {/* Board Area */}
      <div
        ref={wrapperRef}
        className={`academic-grid relative w-full overflow-y-auto bg-[#FDFBF6] ${
          compact ? 'min-h-[360px] h-[520px]' : 'min-h-[460px] h-[560px]'
        }`}
      >
        {/* AI Auto-drawn Vector Diagram Layer */}
        <svg
          className="pointer-events-none absolute inset-x-0 top-0"
          width="100%"
          height={Math.max(520, layout.contentHeight)}
          aria-hidden="true"
        >
          <defs>
            <marker
              id="boardArrowHead"
              markerWidth="8"
              markerHeight="8"
              refX="6"
              refY="4"
              orient="auto"
            >
              <path d="M0,0 L8,4 L0,8 Z" fill="#A6382C" />
            </marker>
          </defs>

          {layout.arrows.map((arr) => {
            const fromCmd = commands.find((c) => c.id === arr.id);
            const ready =
              fromCmd?.fromId &&
              fromCmd?.toId &&
              visibleNodeIds.has(fromCmd.fromId) &&
              visibleNodeIds.has(fromCmd.toId);
            if (!ready) return null;
            const dx = arr.x2 - arr.x1;
            const dy = arr.y2 - arr.y1;
            const len = Math.hypot(dx, dy) || 1;
            const pad = 4;
            return (
              <line
                key={arr.id}
                x1={arr.x1 + (dx / len) * pad}
                y1={arr.y1 + (dy / len) * pad}
                x2={arr.x2 - (dx / len) * pad}
                y2={arr.y2 - (dy / len) * pad}
                stroke={arr.color || '#A6382C'}
                strokeWidth="2.2"
                strokeDasharray="6 4"
                markerEnd="url(#boardArrowHead)"
              />
            );
          })}
        </svg>

        <div
          className="pointer-events-none relative w-full"
          style={{ height: Math.max(520, layout.contentHeight) }}
        >
          {visibleItems.map((item) => {
            const cmd = item.command;
            if (cmd.type === 'heading') {
              return (
                <div
                  key={cmd.id}
                  className="absolute transition-opacity duration-300"
                  style={{ left: item.x, top: item.y, width: item.width }}
                >
                  <h3 className="font-display text-lg font-bold text-[#231F1B]">
                    {cmd.text}
                  </h3>
                  <div className="mt-1 h-0.5 w-16 rounded-full bg-[#A6382C]" />
                </div>
              );
            }
            if (cmd.type === 'node') {
              return (
                <div
                  key={cmd.id}
                  className="absolute flex flex-col justify-center rounded-xl border bg-[#FBF8F1] px-4 py-2.5 shadow-sm transition-all duration-300"
                  style={{
                    left: item.x,
                    top: item.y,
                    width: item.width,
                    height: item.height,
                    borderColor: cmd.color || '#A6382C',
                  }}
                >
                  <div className="text-sm font-bold text-[#231F1B] truncate">{cmd.text}</div>
                  {cmd.subtext && (
                    <div className="mt-0.5 text-xs text-[#6B5D4D] line-clamp-2">{cmd.subtext}</div>
                  )}
                </div>
              );
            }
            if (cmd.type === 'formula') {
              return (
                <div
                  key={cmd.id}
                  className="absolute flex items-center justify-center rounded-xl border border-[#D4B876] bg-[#F5EACF] px-4 py-3 font-mono text-sm font-bold text-[#882C22] tabular-nums"
                  style={{ left: item.x, top: item.y, width: item.width, minHeight: item.height }}
                >
                  {cmd.text}
                </div>
              );
            }
            if (cmd.type === 'bullet') {
              return (
                <div
                  key={cmd.id}
                  className="absolute flex items-start gap-2 text-sm text-[#4E453B]"
                  style={{ left: item.x, top: item.y, width: item.width }}
                >
                  <span className="mt-1.5 h-1.5 w-1.5 rounded-full bg-[#A6382C] shrink-0" />
                  <span>{cmd.text}</span>
                </div>
              );
            }
            if (cmd.type === 'callout') {
              return (
                <div
                  key={cmd.id}
                  className="absolute rounded-xl border border-[#D4B876] bg-[#F5EACF] px-4 py-3 text-xs font-semibold text-[#5B4F40]"
                  style={{ left: item.x, top: item.y, width: item.width }}
                >
                  {cmd.text}
                </div>
              );
            }
            return null;
          })}
        </div>

        {/* Freehand Interactive HTML5 Drawing Layer */}
        <canvas
          ref={canvasRef}
          data-testid="whiteboard-draw-canvas"
          onPointerDown={handlePointerDown}
          onPointerMove={handlePointerMove}
          onPointerUp={handlePointerUp}
          onPointerLeave={handlePointerUp}
          className="absolute inset-0 h-full w-full touch-none cursor-crosshair"
          aria-label={language === 'bn' ? 'হাতে আঁকার বোর্ড' : 'Freehand drawing board'}
        />
      </div>
    </div>
  );
}
