import type { Language } from './studio';

export type DynamicShape =
  | 'sphere'
  | 'box'
  | 'cylinder'
  | 'cone'
  | 'torus'
  | 'capsule'
  | 'octahedron'
  | 'cloud'
  | 'ring'
  | 'wave'
  | 'earth'
  | 'sun'
  | 'satellite'
  | 'rocket'
  | 'station'
  | 'orbit_ring'
  | 'leaf'
  | 'atom';

export type DynamicAnimation =
  | 'none'
  | 'spin'
  | 'float'
  | 'bounce'
  | 'pulse'
  | 'rise'
  | 'orbit'
  | 'slide'
  | 'expand';

export type DynamicCameraAngle = 'hero' | 'orbit' | 'top' | 'closeup' | 'side';

export interface VideoSceneObject {
  id: string;
  label: string;
  shape: DynamicShape;
  color: string;
  position: [number, number, number];
  scale: [number, number, number];
  rotation?: [number, number, number];
  animation: DynamicAnimation;
  animSpeed?: number;
  emissive?: boolean;
  opacity?: number;
}

export interface VideoFlowPath {
  id: string;
  fromId: string;
  toId: string;
  color: string;
  particleCount?: number;
  speed?: number;
  arcHeight?: number;
  label?: string;
}

export interface VideoScene {
  id: string;
  title: string;
  narration: string;
  durationSec: number;
  backdropColor: string;
  cameraAngle: DynamicCameraAngle;
  equation?: string;
  keyPoints: string[];
  objects: VideoSceneObject[];
  flows: VideoFlowPath[];
}

export interface GeneratedVideoLesson {
  id: string;
  question: string;
  title: string;
  summary: string;
  language: Language;
  scenes: VideoScene[];
  noteBullets: string[];
  formulas: { expression: string; meaning: string }[];
  flashcards: { front: string; back: string }[];
}
