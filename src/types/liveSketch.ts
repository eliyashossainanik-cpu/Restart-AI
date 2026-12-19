import type { Language } from './studio';
import type { VideoScene } from './videoLesson';

export type SketchPrimitiveKind =
  | 'line'
  | 'arrow'
  | 'rect'
  | 'circle'
  | 'ellipse'
  | 'polyline'
  | 'polygon'
  | 'curve'
  | 'path'
  | 'label';

export interface SketchPrimitive {
  id: string;
  kind: SketchPrimitiveKind;
  color: string;
  strokeWidth?: number;
  fill?: string;
  dashed?: boolean;
  flow?: boolean;
  durationMs?: number;
  // Line / Arrow / Curve
  x1?: number;
  y1?: number;
  x2?: number;
  y2?: number;
  // Curve quadratic control point
  cx?: number;
  cy?: number;
  // Rect
  x?: number;
  y?: number;
  width?: number;
  height?: number;
  rx?: number;
  // Circle / Ellipse
  r?: number;
  ry?: number;
  // Polyline / Polygon: array of [x, y] pairs in 600x440 canvas space
  points?: [number, number][];
  // SVG Path data in 600x440 canvas space
  d?: string;
  // Label
  text?: string;
  fontSize?: number;
  align?: 'left' | 'center' | 'right';
}

export interface SketchStep {
  id: string;
  stepTitle: string;
  captionBeats: string[];
  noteText?: string;
  keyConcept?: string;
  detailText?: string;
  exampleText?: string;
  formula?: string;
  teacherTip?: string;
  durationSec?: number;
  scene3d?: VideoScene;
  clearPrevious?: boolean;
  strokes: SketchPrimitive[];
}

export interface LiveSketchLesson {
  id: string;
  question: string;
  title: string;
  subjectTag: string;
  language: Language;
  summary: string;
  steps: SketchStep[];
  noteBullets: string[];
  formulas: { expression: string; meaning: string }[];
  flashcards: { front: string; back: string }[];
}

export const SKETCH_CANVAS_WIDTH = 600;
export const SKETCH_CANVAS_HEIGHT = 440;
