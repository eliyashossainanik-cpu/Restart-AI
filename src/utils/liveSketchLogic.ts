import {
  SKETCH_CANVAS_HEIGHT,
  SKETCH_CANVAS_WIDTH,
  type LiveSketchLesson,
  type SketchPrimitive,
  type SketchPrimitiveKind,
  type SketchStep,
} from '../types/liveSketch';
import type { Language } from '../types/studio';
import { sanitizeVideoLesson } from './videoBlueprint';

const VALID_KINDS = new Set<SketchPrimitiveKind>([
  'line',
  'arrow',
  'rect',
  'circle',
  'ellipse',
  'polyline',
  'polygon',
  'curve',
  'path',
  'label',
]);

const DEFAULT_INK = '#1D4ED8';
const HEX_COLOR_RE = /^#(?:[0-9a-fA-F]{3}|[0-9a-fA-F]{6})$/;

function clampNum(value: unknown, min: number, max: number, fallback: number): number {
  const n = typeof value === 'number' && Number.isFinite(value) ? value : fallback;
  return Math.max(min, Math.min(max, n));
}

function safeColor(value: unknown, fallback = DEFAULT_INK): string {
  if (typeof value === 'string' && HEX_COLOR_RE.test(value.trim())) return value.trim();
  return fallback;
}

function safePoints(raw: unknown): [number, number][] {
  if (!Array.isArray(raw)) return [];
  const out: [number, number][] = [];
  for (const pt of raw) {
    if (Array.isArray(pt) && pt.length >= 2) {
      out.push([
        clampNum(pt[0], 14, SKETCH_CANVAS_WIDTH - 14, 300),
        clampNum(pt[1], 14, SKETCH_CANVAS_HEIGHT - 14, 220),
      ]);
    }
  }
  return out.slice(0, 24);
}

export function sanitizePrimitive(raw: unknown, idx: number): SketchPrimitive | null {
  if (!raw || typeof raw !== 'object') return null;
  const obj = raw as Record<string, unknown>;
  const kind = VALID_KINDS.has(obj.kind as SketchPrimitiveKind)
    ? (obj.kind as SketchPrimitiveKind)
    : null;
  if (!kind) return null;

  const base: SketchPrimitive = {
    id: typeof obj.id === 'string' && obj.id.trim() ? obj.id.trim() : `p-${idx}`,
    kind,
    color: safeColor(obj.color, kind === 'label' ? '#1E293B' : DEFAULT_INK),
    strokeWidth: clampNum(obj.strokeWidth, 1.2, 6, 2.6),
    dashed: Boolean(obj.dashed),
    flow: Boolean(obj.flow),
    durationMs: clampNum(obj.durationMs, 160, 1600, kind === 'label' ? 280 : 520),
  };

  if (typeof obj.fill === 'string' && obj.fill.trim()) {
    const f = obj.fill.trim();
    if (HEX_COLOR_RE.test(f) || f.startsWith('rgba(')) {
      base.fill = f;
    }
  }

  switch (kind) {
    case 'line':
    case 'arrow':
      base.x1 = clampNum(obj.x1, 14, SKETCH_CANVAS_WIDTH - 14, 200);
      base.y1 = clampNum(obj.y1, 14, SKETCH_CANVAS_HEIGHT - 14, 200);
      base.x2 = clampNum(obj.x2, 14, SKETCH_CANVAS_WIDTH - 14, 360);
      base.y2 = clampNum(obj.y2, 14, SKETCH_CANVAS_HEIGHT - 14, 200);
      return base;
    case 'curve':
      base.x1 = clampNum(obj.x1, 14, SKETCH_CANVAS_WIDTH - 14, 180);
      base.y1 = clampNum(obj.y1, 14, SKETCH_CANVAS_HEIGHT - 14, 240);
      base.cx = clampNum(obj.cx, 14, SKETCH_CANVAS_WIDTH - 14, 300);
      base.cy = clampNum(obj.cy, 14, SKETCH_CANVAS_HEIGHT - 14, 160);
      base.x2 = clampNum(obj.x2, 14, SKETCH_CANVAS_WIDTH - 14, 420);
      base.y2 = clampNum(obj.y2, 14, SKETCH_CANVAS_HEIGHT - 14, 240);
      return base;
    case 'rect':
      base.x = clampNum(obj.x, 14, SKETCH_CANVAS_WIDTH - 40, 220);
      base.y = clampNum(obj.y, 14, SKETCH_CANVAS_HEIGHT - 40, 140);
      base.width = clampNum(obj.width, 16, SKETCH_CANVAS_WIDTH - 40, 100);
      base.height = clampNum(obj.height, 14, SKETCH_CANVAS_HEIGHT - 40, 60);
      base.rx = clampNum(obj.rx, 0, 24, 4);
      return base;
    case 'circle':
      base.cx = clampNum(obj.cx, 24, SKETCH_CANVAS_WIDTH - 24, 300);
      base.cy = clampNum(obj.cy, 24, SKETCH_CANVAS_HEIGHT - 24, 220);
      base.r = clampNum(obj.r, 6, 170, 42);
      return base;
    case 'ellipse':
      base.cx = clampNum(obj.cx, 24, SKETCH_CANVAS_WIDTH - 24, 300);
      base.cy = clampNum(obj.cy, 24, SKETCH_CANVAS_HEIGHT - 24, 220);
      base.r = clampNum(obj.r, 8, 220, 56);
      base.ry = clampNum(obj.ry, 8, 160, 34);
      return base;
    case 'polyline':
    case 'polygon': {
      const pts = safePoints(obj.points);
      if (pts.length < 2) return null;
      base.points = pts;
      return base;
    }
    case 'path': {
      const rawD = typeof obj.d === 'string' ? obj.d.trim().slice(0, 1200) : '';
      if (!rawD || !/^[MLCQZHVSTmlcqzhvst0-9.,\s+-]+$/.test(rawD)) return null;
      base.d = rawD;
      return base;
    }
    case 'label': {
      const text = typeof obj.text === 'string' ? obj.text.trim().slice(0, 64) : '';
      if (!text) return null;
      base.text = text;
      base.x = clampNum(obj.x, 16, SKETCH_CANVAS_WIDTH - 16, 300);
      base.y = clampNum(obj.y, 20, SKETCH_CANVAS_HEIGHT - 16, 220);
      base.fontSize = clampNum(obj.fontSize, 13, 28, 17);
      base.align =
        obj.align === 'left' || obj.align === 'right' || obj.align === 'center'
          ? obj.align
          : 'center';
      return base;
    }
  }
}

export function sanitizeLiveSketchLesson(
  raw: unknown,
  fallbackQuestion: string,
  language: Language
): LiveSketchLesson {
  const data = raw && typeof raw === 'object' ? (raw as Record<string, unknown>) : {};
  const rawSteps = Array.isArray(data.steps) ? data.steps : [];

  const steps: SketchStep[] = [];
  rawSteps.slice(0, 8).forEach((stepRaw, sIdx) => {
    if (!stepRaw || typeof stepRaw !== 'object') return;
    const sObj = stepRaw as Record<string, unknown>;
    const rawStrokes = Array.isArray(sObj.strokes) ? sObj.strokes : [];
    const strokes: SketchPrimitive[] = [];
    rawStrokes.slice(0, 28).forEach((st, pIdx) => {
      const clean = sanitizePrimitive(st, pIdx);
      if (clean) strokes.push(clean);
    });

    const beats = Array.isArray(sObj.captionBeats)
      ? sObj.captionBeats
          .filter((b): b is string => typeof b === 'string' && b.trim().length > 0)
          .map((b) => b.trim())
          .slice(0, 4)
      : [];

    if (beats.length === 0 && typeof sObj.caption === 'string' && sObj.caption.trim()) {
      beats.push(sObj.caption.trim());
    }

    let safeScene3d;
    if (sObj.scene3d && typeof sObj.scene3d === 'object') {
      const wrapped = sanitizeVideoLesson(
        {
          title: sObj.stepTitle ?? fallbackQuestion,
          scenes: [sObj.scene3d],
        },
        fallbackQuestion,
        language
      );
      safeScene3d = wrapped.scenes[0];
    }

    steps.push({
      id: typeof sObj.id === 'string' && sObj.id.trim() ? sObj.id.trim() : `step-${sIdx + 1}`,
      stepTitle:
        typeof sObj.stepTitle === 'string' && sObj.stepTitle.trim()
          ? sObj.stepTitle.trim()
          : language === 'bn'
            ? `ধাপ ${sIdx + 1}`
            : `Step ${sIdx + 1}`,
      captionBeats:
        beats.length > 0
          ? beats
          : [
              language === 'bn'
                ? 'এই ধাপটি মনোযোগ দিয়ে লক্ষ্য করো।'
                : 'Observe this step carefully on the board.',
            ],
      noteText: typeof sObj.noteText === 'string' ? sObj.noteText.trim() : undefined,
      keyConcept: typeof sObj.keyConcept === 'string' ? sObj.keyConcept.trim() : undefined,
      detailText: typeof sObj.detailText === 'string' ? sObj.detailText.trim() : undefined,
      exampleText: typeof sObj.exampleText === 'string' ? sObj.exampleText.trim() : undefined,
      formula: typeof sObj.formula === 'string' ? sObj.formula.trim() : undefined,
      teacherTip: typeof sObj.teacherTip === 'string' ? sObj.teacherTip.trim() : undefined,
      durationSec:
        typeof sObj.durationSec === 'number' && Number.isFinite(sObj.durationSec)
          ? Math.max(4, Math.min(20, Math.round(sObj.durationSec)))
          : undefined,
      scene3d: safeScene3d,
      clearPrevious: Boolean(sObj.clearPrevious),
      strokes,
    });
  });

  if (steps.length === 0) {
    steps.push({
      id: 'step-1',
      stepTitle: language === 'bn' ? 'মূল ধারণা' : 'Core Idea',
      captionBeats: [
        language === 'bn'
          ? `${fallbackQuestion} — ধাপে ধাপে বোঝানো হচ্ছে।`
          : `Breaking down "${fallbackQuestion}" step by step.`,
      ],
      strokes: [
        { id: 'fb-box', kind: 'rect', x: 180, y: 150, width: 240, height: 110, rx: 10, color: '#1D4ED8' },
        {
          id: 'fb-lbl',
          kind: 'label',
          x: 300,
          y: 210,
          text: fallbackQuestion.slice(0, 28),
          color: '#1E293B',
          fontSize: 18,
          align: 'center',
        },
      ],
    });
  }

  const cleanSteps = resolveLessonLabelCollisions(steps);

  return {
    id: `sketch-${Date.now()}`,
    question: fallbackQuestion.trim(),
    title:
      typeof data.title === 'string' && data.title.trim()
        ? data.title.trim()
        : fallbackQuestion.trim(),
    subjectTag:
      typeof data.subjectTag === 'string' && data.subjectTag.trim()
        ? data.subjectTag.trim()
        : language === 'bn'
          ? 'প্রশ্ন ও উত্তর'
          : 'Q & A',
    language,
    summary: typeof data.summary === 'string' ? data.summary.trim() : '',
    steps: cleanSteps,
    noteBullets: Array.isArray(data.noteBullets)
      ? data.noteBullets.filter((b): b is string => typeof b === 'string' && b.trim().length > 0).slice(0, 8)
      : [],
    formulas: Array.isArray(data.formulas)
      ? data.formulas
          .filter(
            (f): f is { expression: string; meaning: string } =>
              Boolean(f && typeof f === 'object' && typeof (f as Record<string, unknown>).expression === 'string')
          )
          .slice(0, 5)
      : [],
    flashcards: Array.isArray(data.flashcards)
      ? data.flashcards
          .filter(
            (c): c is { front: string; back: string } =>
              Boolean(c && typeof c === 'object' && typeof (c as Record<string, unknown>).front === 'string')
          )
          .slice(0, 6)
      : [],
  };
}

export interface StepTimingEntry {
  primitive: SketchPrimitive;
  startMs: number;
  endMs: number;
}

export interface StepTimeline {
  entries: StepTimingEntry[];
  totalDrawMs: number;
  totalDurationMs: number;
  beatRanges: { text: string; startMs: number; endMs: number }[];
}

export function computeStepTimeline(step: SketchStep): StepTimeline {
  let cursor = 150;
  const entries: StepTimingEntry[] = [];
  for (const primitive of step.strokes) {
    const dur = primitive.durationMs ?? (primitive.kind === 'label' ? 320 : 620);
    entries.push({
      primitive,
      startMs: cursor,
      endMs: cursor + dur,
    });
    cursor += dur + (primitive.kind === 'label' ? 90 : 120);
  }
  const totalDrawMs = cursor;

  // Reading pace: allow generous time so voiceover + caption feel calm and clear
  const minBeatReadMs = step.captionBeats.reduce(
    (sum, beat) => sum + Math.max(2400, beat.length * 68),
    0
  );
  const totalDurationMs = Math.max(totalDrawMs + 950, minBeatReadMs);

  const totalChars = step.captionBeats.reduce((acc, b) => acc + Math.max(10, b.length), 0);
  let beatCursor = 0;
  const beatRanges = step.captionBeats.map((text, idx) => {
    const share = Math.max(10, text.length) / Math.max(1, totalChars);
    const startMs = beatCursor;
    const endMs =
      idx === step.captionBeats.length - 1
        ? totalDurationMs
        : Math.round(beatCursor + share * totalDurationMs);
    beatCursor = endMs;
    return { text, startMs, endMs };
  });

  return { entries, totalDrawMs, totalDurationMs, beatRanges };
}

export function getActiveCaptionBeat(timeline: StepTimeline, elapsedMs: number): string {
  for (const range of timeline.beatRanges) {
    if (elapsedMs >= range.startMs && elapsedMs < range.endMs) {
      return range.text;
    }
  }
  return timeline.beatRanges[timeline.beatRanges.length - 1]?.text ?? '';
}

export function getCumulativeStaticStrokes(
  lesson: LiveSketchLesson,
  stepIndex: number
): SketchPrimitive[] {
  const safeIdx = Math.max(0, Math.min(lesson.steps.length - 1, stepIndex));
  if (lesson.steps[safeIdx]?.clearPrevious) return [];

  let start = 0;
  for (let i = safeIdx; i >= 0; i--) {
    if (lesson.steps[i]?.clearPrevious) {
      start = i;
      break;
    }
  }

  const out: SketchPrimitive[] = [];
  for (let i = start; i < safeIdx; i++) {
    out.push(...lesson.steps[i].strokes);
  }
  return out;
}

export function getPrimitiveLength(p: SketchPrimitive): number {
  switch (p.kind) {
    case 'line':
    case 'arrow':
      return Math.hypot((p.x2 ?? 0) - (p.x1 ?? 0), (p.y2 ?? 0) - (p.y1 ?? 0));
    case 'rect':
      return 2 * ((p.width ?? 0) + (p.height ?? 0));
    case 'circle':
      return 2 * Math.PI * (p.r ?? 0);
    case 'ellipse': {
      const a = p.r ?? 0;
      const b = p.ry ?? a;
      return Math.PI * (3 * (a + b) - Math.sqrt((3 * a + b) * (a + 3 * b)));
    }
    case 'curve': {
      const x1 = p.x1 ?? 0;
      const y1 = p.y1 ?? 0;
      const cx = p.cx ?? 0;
      const cy = p.cy ?? 0;
      const x2 = p.x2 ?? 0;
      const y2 = p.y2 ?? 0;
      return Math.hypot(cx - x1, cy - y1) + Math.hypot(x2 - cx, y2 - cy);
    }
    case 'polyline':
    case 'polygon': {
      const pts = p.points ?? [];
      if (pts.length < 2) return 0;
      let total = 0;
      for (let i = 1; i < pts.length; i++) {
        total += Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]);
      }
      if (p.kind === 'polygon' && pts.length > 2) {
        total += Math.hypot(pts[0][0] - pts[pts.length - 1][0], pts[0][1] - pts[pts.length - 1][1]);
      }
      return total;
    }
    case 'path':
      return Math.max(80, (p.d?.length ?? 0) * 3);
    case 'label':
      return (p.text?.length ?? 0) * 8;
  }
}

export function samplePrimitivePoint(
  p: SketchPrimitive,
  progress: number
): { x: number; y: number } | null {
  const t = Math.max(0, Math.min(1, progress));
  switch (p.kind) {
    case 'line':
    case 'arrow':
      return {
        x: (p.x1 ?? 0) + ((p.x2 ?? 0) - (p.x1 ?? 0)) * t,
        y: (p.y1 ?? 0) + ((p.y2 ?? 0) - (p.y1 ?? 0)) * t,
      };
    case 'curve': {
      const u = 1 - t;
      return {
        x: u * u * (p.x1 ?? 0) + 2 * u * t * (p.cx ?? 0) + t * t * (p.x2 ?? 0),
        y: u * u * (p.y1 ?? 0) + 2 * u * t * (p.cy ?? 0) + t * t * (p.y2 ?? 0),
      };
    }
    case 'circle': {
      const angle = -Math.PI / 2 + t * Math.PI * 2;
      return {
        x: (p.cx ?? 0) + Math.cos(angle) * (p.r ?? 0),
        y: (p.cy ?? 0) + Math.sin(angle) * (p.r ?? 0),
      };
    }
    case 'ellipse': {
      const angle = -Math.PI / 2 + t * Math.PI * 2;
      return {
        x: (p.cx ?? 0) + Math.cos(angle) * (p.r ?? 0),
        y: (p.cy ?? 0) + Math.sin(angle) * (p.ry ?? p.r ?? 0),
      };
    }
    case 'rect': {
      const x = p.x ?? 0;
      const y = p.y ?? 0;
      const w = p.width ?? 0;
      const h = p.height ?? 0;
      const perim = 2 * (w + h);
      let d = t * perim;
      if (d <= w) return { x: x + d, y };
      d -= w;
      if (d <= h) return { x: x + w, y: y + d };
      d -= h;
      if (d <= w) return { x: x + w - d, y: y + h };
      d -= w;
      return { x, y: y + h - d };
    }
    case 'polyline':
    case 'polygon': {
      const pts = p.points ?? [];
      if (pts.length === 0) return null;
      const seq = p.kind === 'polygon' && pts.length > 2 ? [...pts, pts[0]] : pts;
      const segLengths: number[] = [];
      let total = 0;
      for (let i = 1; i < seq.length; i++) {
        const len = Math.hypot(seq[i][0] - seq[i - 1][0], seq[i][1] - seq[i - 1][1]);
        segLengths.push(len);
        total += len;
      }
      if (total <= 0) return { x: seq[0][0], y: seq[0][1] };
      let dist = t * total;
      for (let i = 0; i < segLengths.length; i++) {
        if (dist <= segLengths[i] || i === segLengths.length - 1) {
          const frac = segLengths[i] > 0 ? dist / segLengths[i] : 1;
          return {
            x: seq[i][0] + (seq[i + 1][0] - seq[i][0]) * frac,
            y: seq[i][1] + (seq[i + 1][1] - seq[i][1]) * frac,
          };
        }
        dist -= segLengths[i];
      }
      return { x: seq[seq.length - 1][0], y: seq[seq.length - 1][1] };
    }
    case 'path':
    case 'label':
      return null;
  }
}

export interface LabelBox {
  x1: number;
  y1: number;
  x2: number;
  y2: number;
}

export function estimateLabelBox(p: SketchPrimitive): LabelBox {
  const text = p.text ?? '';
  const fsize = p.fontSize ?? 15;
  // Slightly wider multiplier for Bengali glyphs so pills never underestimate real width
  const hasBengali = /[\u0980-\u09FF]/.test(text);
  const avgCharW = fsize * (hasBengali ? 0.62 : 0.58);
  const textW = Math.max(24, text.length * avgCharW);
  const padX = 9;
  const boxW = textW + padX * 2;
  const boxH = fsize + 12;
  const x = p.x ?? 300;
  const y = p.y ?? 220;
  const align = p.align ?? 'center';
  const x1 = align === 'left' ? x - padX : align === 'right' ? x - textW - padX : x - boxW / 2;
  return {
    x1,
    y1: y - boxH / 2,
    x2: x1 + boxW,
    y2: y + boxH / 2,
  };
}

function boxesOverlap(a: LabelBox, b: LabelBox, gapX = 10, gapY = 8): boolean {
  return !(
    a.x2 + gapX <= b.x1 ||
    b.x2 + gapX <= a.x1 ||
    a.y2 + gapY <= b.y1 ||
    b.y2 + gapY <= a.y1
  );
}

/**
 * Prevents "hizbizi" overlapping labels across cumulative whiteboard layers by gently clamping
 * edges inside safe margins and pushing colliding labels vertically/outward to open space.
 */
export function resolveLessonLabelCollisions(steps: SketchStep[]): SketchStep[] {
  const placedBoxes: LabelBox[] = [];
  const MIN_X = 14;
  const MAX_X = SKETCH_CANVAS_WIDTH - 14;
  const MIN_Y = 26;
  const MAX_Y = SKETCH_CANVAS_HEIGHT - 22;

  return steps.map((step) => {
    if (step.clearPrevious) {
      placedBoxes.length = 0;
    }
    const strokes = step.strokes.map((p) => {
      if (p.kind !== 'label') return p;
      let next: SketchPrimitive = { ...p };
      let box = estimateLabelBox(next);

      // Keep inside horizontal safe margins first
      if (box.x1 < MIN_X) {
        next = { ...next, x: (next.x ?? 0) + (MIN_X - box.x1) };
        box = estimateLabelBox(next);
      } else if (box.x2 > MAX_X) {
        next = { ...next, x: (next.x ?? 0) - (box.x2 - MAX_X) };
        box = estimateLabelBox(next);
      }
      if (box.y1 < MIN_Y) {
        next = { ...next, y: (next.y ?? 0) + (MIN_Y - box.y1) };
        box = estimateLabelBox(next);
      } else if (box.y2 > MAX_Y) {
        next = { ...next, y: (next.y ?? 0) - (box.y2 - MAX_Y) };
        box = estimateLabelBox(next);
      }

      // Check collisions against every previously placed label (earlier steps + current step)
      const collides = (candidate: LabelBox) =>
        placedBoxes.some((existing) => boxesOverlap(candidate, existing, 10, 8));

      if (collides(box)) {
        const origX = next.x ?? 300;
        const origY = next.y ?? 220;
        const shifts: [number, number][] = [];
        for (let stepIdx = 1; stepIdx <= 7; stepIdx += 1) {
          const dy = stepIdx * 28;
          shifts.push([0, dy], [0, -dy]);
        }
        // Also try sliding toward the spacious left/right margins if center is crowded
        const sideSign = origX >= SKETCH_CANVAS_WIDTH / 2 ? 1 : -1;
        for (const dx of [sideSign * 110, sideSign * 165, -sideSign * 120, -sideSign * 175]) {
          shifts.push([dx, 0], [dx, -28], [dx, 28], [dx, -56], [dx, 56]);
        }

        for (const [dx, dy] of shifts) {
          const trial: SketchPrimitive = {
            ...next,
            x: origX + dx,
            y: origY + dy,
          };
          const tb = estimateLabelBox(trial);
          if (tb.x1 < MIN_X || tb.x2 > MAX_X || tb.y1 < MIN_Y || tb.y2 > MAX_Y) continue;
          if (!collides(tb)) {
            next = trial;
            box = tb;
            break;
          }
        }
      }

      placedBoxes.push(box);
      return next;
    });

    return { ...step, strokes };
  });
}

export function formatLessonMarkdown(lesson: LiveSketchLesson): string {
  const lines: string[] = [`# ${lesson.title}`, ''];
  if (lesson.summary) {
    lines.push(lesson.summary, '');
  }
  lines.push(lesson.language === 'bn' ? '## ধাপে ধাপে ব্যাখ্যা' : '## Step-by-Step Breakdown');
  lesson.steps.forEach((step, idx) => {
    lines.push(`**${idx + 1}. ${step.stepTitle}**`);
    lines.push(step.detailText || step.noteText || step.captionBeats.join(' '));
    if (step.exampleText) {
      lines.push(`> ${lesson.language === 'bn' ? 'উদাহরণ' : 'Example'}: ${step.exampleText}`);
    }
    if (step.teacherTip) {
      lines.push(`> ${lesson.language === 'bn' ? 'টিপস' : 'Tip'}: ${step.teacherTip}`);
    }
    lines.push('');
  });
  if (lesson.formulas.length > 0) {
    lines.push(lesson.language === 'bn' ? '## সূত্রাবলি' : '## Key Formulas');
    lesson.formulas.forEach((f) => lines.push(`- \`${f.expression}\` — ${f.meaning}`));
  }
  return lines.join('\n');
}
