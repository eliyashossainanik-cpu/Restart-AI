import {
  SKETCH_CANVAS_HEIGHT,
  SKETCH_CANVAS_WIDTH,
  type SketchPrimitive,
} from '../types/liveSketch';
import { samplePrimitivePoint } from './liveSketchLogic';

export function easeOutCubic(t: number): number {
  const c = Math.max(0, Math.min(1, t));
  return 1 - (1 - c) ** 3;
}

// Lightweight cache for measuring & sampling SVG path strings without recreating DOM nodes per frame
const svgPathCache = new Map<string, { path: SVGPathElement; totalLength: number; path2d: Path2D }>();

function getSvgPathInfo(d: string) {
  const cached = svgPathCache.get(d);
  if (cached) return cached;
  if (typeof document === 'undefined') return null;
  try {
    const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
    const path = document.createElementNS('http://www.w3.org/2000/svg', 'path');
    path.setAttribute('d', d);
    svg.appendChild(path);
    const totalLength = path.getTotalLength();
    const path2d = new Path2D(d);
    const info = { path, totalLength, path2d };
    if (svgPathCache.size > 120) svgPathCache.clear();
    svgPathCache.set(d, info);
    return info;
  } catch {
    return null;
  }
}

export function samplePathNib(p: SketchPrimitive, progress: number): { x: number; y: number } | null {
  if (p.kind === 'path' && p.d) {
    const info = getSvgPathInfo(p.d);
    if (!info || info.totalLength <= 0) return null;
    try {
      const pt = info.path.getPointAtLength(Math.max(0, Math.min(1, progress)) * info.totalLength);
      return { x: pt.x, y: pt.y };
    } catch {
      return null;
    }
  }
  return samplePrimitivePoint(p, progress);
}

export type SketchBoardTheme = 'dark' | 'light';

const DARK_INK_MAP: Record<string, string> = {
  '#1d4ed8': '#38BDF8',
  '#1e3a8a': '#7DD3FC',
  '#1e40af': '#60A5FA',
  '#2563eb': '#60A5FA',
  '#0284c7': '#38BDF8',
  '#0369a1': '#7DD3FC',
  '#0ea5e9': '#38BDF8',
  '#15803d': '#34D399',
  '#14532d': '#6EE7B7',
  '#b45309': '#FBBF24',
  '#92400e': '#FCD34D',
  '#d97706': '#FBBF24',
  '#ea580c': '#FB923C',
  '#dc2626': '#FB7185',
  '#9d174d': '#F472B6',
  '#7c3aed': '#A78BFA',
  '#6d28d9': '#C4B5FD',
  '#4f46e5': '#818CF8',
  '#312e81': '#E0E7FF',
  '#1e293b': '#F1F5F9',
  '#334155': '#CBD5E1',
  '#475569': '#CBD5E1',
  '#64748b': '#94A3B8',
};

function mapInk(hex: string, theme: SketchBoardTheme): string {
  if (theme === 'light') return hex;
  return DARK_INK_MAP[hex.toLowerCase()] ?? hex;
}

export function drawGraphPaperBackground(
  ctx: CanvasRenderingContext2D,
  w: number,
  h: number,
  theme: SketchBoardTheme = 'dark'
) {
  const grad = ctx.createLinearGradient(0, 0, 0, h);
  if (theme === 'dark') {
    grad.addColorStop(0, '#0C1018');
    grad.addColorStop(1, '#080B11');
  } else {
    grad.addColorStop(0, '#FDFBF6');
    grad.addColorStop(1, '#F5EFE1');
  }
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, w, h);

  const minor = 24;
  ctx.strokeStyle =
    theme === 'dark' ? 'rgba(56, 189, 248, 0.065)' : 'rgba(182, 168, 141, 0.34)';
  ctx.lineWidth = 1;
  ctx.beginPath();
  for (let x = minor; x < w; x += minor) {
    ctx.moveTo(x + 0.5, 0);
    ctx.lineTo(x + 0.5, h);
  }
  for (let y = minor; y < h; y += minor) {
    ctx.moveTo(0, y + 0.5);
    ctx.lineTo(w, y + 0.5);
  }
  ctx.stroke();

  const major = 120;
  ctx.strokeStyle =
    theme === 'dark' ? 'rgba(56, 189, 248, 0.14)' : 'rgba(166, 56, 44, 0.16)';
  ctx.lineWidth = 1;
  ctx.beginPath();
  for (let x = major; x < w; x += major) {
    ctx.moveTo(x + 0.5, 0);
    ctx.lineTo(x + 0.5, h);
  }
  for (let y = major; y < h; y += major) {
    ctx.moveTo(0, y + 0.5);
    ctx.lineTo(w, y + 0.5);
  }
  ctx.stroke();
}

function drawArrowHead(
  ctx: CanvasRenderingContext2D,
  x1: number,
  y1: number,
  x2: number,
  y2: number,
  color: string,
  width: number,
  alpha: number
) {
  const angle = Math.atan2(y2 - y1, x2 - x1);
  const headLen = Math.max(10, width * 3.9);
  ctx.save();
  ctx.globalAlpha = alpha;
  ctx.fillStyle = color;
  ctx.beginPath();
  ctx.moveTo(x2, y2);
  ctx.lineTo(x2 - headLen * Math.cos(angle - Math.PI / 6.5), y2 - headLen * Math.sin(angle - Math.PI / 6.5));
  ctx.lineTo(x2 - headLen * 0.72 * Math.cos(angle), y2 - headLen * 0.72 * Math.sin(angle));
  ctx.lineTo(x2 - headLen * Math.cos(angle + Math.PI / 6.5), y2 - headLen * Math.sin(angle + Math.PI / 6.5));
  ctx.closePath();
  ctx.fill();
  ctx.restore();
}

function drawPartialRect(ctx: CanvasRenderingContext2D, p: SketchPrimitive, t: number) {
  const x = p.x ?? 0;
  const y = p.y ?? 0;
  const w = p.width ?? 0;
  const h = p.height ?? 0;
  const rx = Math.min(p.rx ?? 0, w / 2, h / 2);

  if (t >= 0.999) {
    ctx.beginPath();
    ctx.roundRect(x, y, w, h, rx);
    if (p.fill) {
      ctx.save();
      ctx.shadowColor = 'rgba(24,24,27,0.06)';
      ctx.shadowBlur = 8;
      ctx.shadowOffsetY = 2;
      ctx.fillStyle = p.fill;
      ctx.fill();
      ctx.restore();
    }
    ctx.stroke();
    return;
  }

  const perim = 2 * (w + h);
  let rem = t * perim;
  ctx.beginPath();
  ctx.moveTo(x, y);
  if (rem > 0) {
    const seg = Math.min(w, rem);
    ctx.lineTo(x + seg, y);
    rem -= seg;
  }
  if (rem > 0) {
    const seg = Math.min(h, rem);
    ctx.lineTo(x + w, y + seg);
    rem -= seg;
  }
  if (rem > 0) {
    const seg = Math.min(w, rem);
    ctx.lineTo(x + w - seg, y + h);
    rem -= seg;
  }
  if (rem > 0) {
    const seg = Math.min(h, rem);
    ctx.lineTo(x, y + h - seg);
  }
  ctx.stroke();
}

function drawPartialPolyline(
  ctx: CanvasRenderingContext2D,
  points: [number, number][],
  close: boolean,
  t: number,
  fill?: string
) {
  if (points.length < 2) return;
  const seq = close && points.length > 2 ? [...points, points[0]] : points;

  if (t >= 0.999) {
    ctx.beginPath();
    ctx.moveTo(seq[0][0], seq[0][1]);
    for (let i = 1; i < seq.length; i++) ctx.lineTo(seq[i][0], seq[i][1]);
    if (close) ctx.closePath();
    if (fill && close) {
      ctx.save();
      ctx.shadowColor = 'rgba(24,24,27,0.06)';
      ctx.shadowBlur = 6;
      ctx.shadowOffsetY = 2;
      ctx.fillStyle = fill;
      ctx.fill();
      ctx.restore();
    }
    ctx.stroke();
    return;
  }

  let total = 0;
  const lens: number[] = [];
  for (let i = 1; i < seq.length; i++) {
    const l = Math.hypot(seq[i][0] - seq[i - 1][0], seq[i][1] - seq[i - 1][1]);
    lens.push(l);
    total += l;
  }
  let target = t * total;
  ctx.beginPath();
  ctx.moveTo(seq[0][0], seq[0][1]);
  for (let i = 0; i < lens.length; i++) {
    if (target <= 0) break;
    if (target >= lens[i]) {
      ctx.lineTo(seq[i + 1][0], seq[i + 1][1]);
      target -= lens[i];
    } else {
      const f = lens[i] > 0 ? target / lens[i] : 1;
      ctx.lineTo(
        seq[i][0] + (seq[i + 1][0] - seq[i][0]) * f,
        seq[i][1] + (seq[i + 1][1] - seq[i][1]) * f
      );
      break;
    }
  }
  ctx.stroke();
}

export function drawPrimitive(
  ctx: CanvasRenderingContext2D,
  p: SketchPrimitive,
  rawProgress: number,
  clockSec = 0,
  theme: SketchBoardTheme = 'dark'
) {
  const t = Math.max(0, Math.min(1, rawProgress));
  if (t <= 0) return;

  const inkColor = mapInk(p.color, theme);
  ctx.save();
  ctx.strokeStyle = inkColor;
  ctx.lineWidth = p.strokeWidth ?? 2.6;
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';

  if (p.dashed || p.flow) {
    ctx.setLineDash([8, 6]);
    if (p.flow && t >= 0.98) {
      ctx.lineDashOffset = -(clockSec * 28);
    }
  }

  switch (p.kind) {
    case 'line': {
      const x1 = p.x1 ?? 0;
      const y1 = p.y1 ?? 0;
      const x2 = p.x2 ?? 0;
      const y2 = p.y2 ?? 0;
      ctx.beginPath();
      ctx.moveTo(x1, y1);
      ctx.lineTo(x1 + (x2 - x1) * t, y1 + (y2 - y1) * t);
      ctx.stroke();
      break;
    }
    case 'arrow': {
      const x1 = p.x1 ?? 0;
      const y1 = p.y1 ?? 0;
      const x2 = p.x2 ?? 0;
      const y2 = p.y2 ?? 0;
      const shaftT = Math.min(1, t / 0.84);
      const curX = x1 + (x2 - x1) * shaftT;
      const curY = y1 + (y2 - y1) * shaftT;
      ctx.beginPath();
      ctx.moveTo(x1, y1);
      ctx.lineTo(curX, curY);
      ctx.stroke();
      if (t > 0.72) {
        const headAlpha = Math.min(1, (t - 0.72) / 0.28);
        drawArrowHead(ctx, x1, y1, x2, y2, inkColor, p.strokeWidth ?? 2.6, headAlpha);
      }
      break;
    }
    case 'curve': {
      const x1 = p.x1 ?? 0;
      const y1 = p.y1 ?? 0;
      const cx = p.cx ?? 0;
      const cy = p.cy ?? 0;
      const x2 = p.x2 ?? 0;
      const y2 = p.y2 ?? 0;
      const segs = 32;
      const count = Math.max(1, Math.ceil(segs * t));
      ctx.beginPath();
      ctx.moveTo(x1, y1);
      for (let i = 1; i <= count; i++) {
        const s = (i / segs) * t;
        const u = 1 - s;
        ctx.lineTo(
          u * u * x1 + 2 * u * s * cx + s * s * x2,
          u * u * y1 + 2 * u * s * cy + s * s * y2
        );
      }
      ctx.stroke();
      break;
    }
    case 'rect':
      drawPartialRect(ctx, p, t);
      break;
    case 'circle': {
      const cx = p.cx ?? 0;
      const cy = p.cy ?? 0;
      const r = p.r ?? 0;
      ctx.beginPath();
      ctx.arc(cx, cy, r, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * t);
      if (t >= 0.99 && p.fill) {
        ctx.save();
        ctx.shadowColor = 'rgba(24,24,27,0.08)';
        ctx.shadowBlur = 10;
        ctx.shadowOffsetY = 2;
        ctx.fillStyle = p.fill;
        ctx.fill();
        ctx.restore();
      }
      ctx.stroke();
      break;
    }
    case 'ellipse': {
      const cx = p.cx ?? 0;
      const cy = p.cy ?? 0;
      const rx = p.r ?? 0;
      const ry = p.ry ?? rx;
      ctx.beginPath();
      ctx.ellipse(cx, cy, rx, ry, 0, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * t);
      if (t >= 0.99 && p.fill) {
        ctx.save();
        ctx.shadowColor = 'rgba(24,24,27,0.07)';
        ctx.shadowBlur = 8;
        ctx.shadowOffsetY = 2;
        ctx.fillStyle = p.fill;
        ctx.fill();
        ctx.restore();
      }
      ctx.stroke();
      break;
    }
    case 'polyline':
      drawPartialPolyline(ctx, p.points ?? [], false, t);
      break;
    case 'polygon':
      drawPartialPolyline(ctx, p.points ?? [], true, t, p.fill);
      break;
    case 'path': {
      if (!p.d) break;
      const info = getSvgPathInfo(p.d);
      if (!info) break;
      if (t >= 0.995) {
        if (p.fill) {
          ctx.fillStyle = p.fill;
          ctx.fill(info.path2d);
        }
        ctx.stroke(info.path2d);
      } else {
        const len = Math.max(1, info.totalLength);
        ctx.setLineDash([len * t, len]);
        ctx.lineDashOffset = 0;
        ctx.stroke(info.path2d);
      }
      break;
    }
    case 'label': {
      const alpha = easeOutCubic(t);
      ctx.globalAlpha = alpha;
      const text = p.text ?? '';
      const fsize = p.fontSize ?? 16;
      ctx.font = `700 ${fsize}px "Hind Siliguri", "Bricolage Grotesque", sans-serif`;
      const align = p.align ?? 'center';
      ctx.textAlign = align;
      ctx.textBaseline = 'middle';

      const x = p.x ?? 0;
      const y = p.y ?? 0;
      const metrics = ctx.measureText(text);
      const padX = 8;
      const boxW = metrics.width + padX * 2;
      const boxH = fsize + 10;
      const boxX =
        align === 'left' ? x - padX : align === 'right' ? x - metrics.width - padX : x - boxW / 2;

      // Crisp high-contrast label backing matched to active board theme
      ctx.fillStyle =
        theme === 'dark' ? 'rgba(15, 20, 32, 0.94)' : 'rgba(255, 253, 248, 0.94)';
      ctx.strokeStyle =
        theme === 'dark' ? 'rgba(71, 85, 105, 0.78)' : 'rgba(214, 206, 189, 0.85)';
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.roundRect(boxX, y - boxH / 2, boxW, boxH, 7);
      ctx.fill();
      ctx.stroke();

      ctx.fillStyle = inkColor;
      ctx.fillText(text, x, y + 0.5);
      break;
    }
  }
  ctx.restore();
}

export function drawPenNib(ctx: CanvasRenderingContext2D, p: SketchPrimitive, progress: number) {
  if (p.kind === 'label' || progress <= 0.015 || progress >= 0.985) return;
  const pt = samplePathNib(p, progress);
  if (!pt) return;

  ctx.save();
  // Soft active ink glow
  ctx.fillStyle = 'rgba(79, 70, 229, 0.22)';
  ctx.beginPath();
  ctx.arc(pt.x, pt.y, 11, 0, Math.PI * 2);
  ctx.fill();

  // Miniature stylized drawing stylus angled naturally from upper-right
  ctx.translate(pt.x, pt.y);
  ctx.rotate(-Math.PI / 4);
  ctx.fillStyle = '#1E1B2E';
  ctx.beginPath();
  ctx.moveTo(0, 0);
  ctx.lineTo(14, -4.5);
  ctx.lineTo(14, 4.5);
  ctx.closePath();
  ctx.fill();

  ctx.fillStyle = p.color;
  ctx.beginPath();
  ctx.roundRect(13, -4.5, 22, 9, 3);
  ctx.fill();

  ctx.fillStyle = '#FFFFFF';
  ctx.beginPath();
  ctx.arc(0, 0, 2.2, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
}

export function fitSketchTransform(canvasW: number, canvasH: number) {
  const scale = Math.min(canvasW / SKETCH_CANVAS_WIDTH, canvasH / SKETCH_CANVAS_HEIGHT);
  const offsetX = (canvasW - SKETCH_CANVAS_WIDTH * scale) / 2;
  const offsetY = (canvasH - SKETCH_CANVAS_HEIGHT * scale) / 2;
  return { scale, offsetX, offsetY };
}
