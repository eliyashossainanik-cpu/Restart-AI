import type {
  DynamicAnimation,
  DynamicCameraAngle,
  DynamicShape,
  GeneratedVideoLesson,
  VideoFlowPath,
  VideoScene,
  VideoSceneObject,
} from '../types/videoLesson';
import type { Language } from '../types/studio';

const VALID_SHAPES = new Set<DynamicShape>([
  'sphere',
  'box',
  'cylinder',
  'cone',
  'torus',
  'capsule',
  'octahedron',
  'cloud',
  'ring',
  'wave',
  'earth',
  'sun',
  'satellite',
  'rocket',
  'station',
  'orbit_ring',
  'leaf',
  'atom',
]);

const VALID_ANIMS = new Set<DynamicAnimation>([
  'none',
  'spin',
  'float',
  'bounce',
  'pulse',
  'rise',
  'orbit',
  'slide',
  'expand',
]);

const VALID_CAMERAS = new Set<DynamicCameraAngle>([
  'hero',
  'orbit',
  'top',
  'closeup',
  'side',
]);

function clamp(n: number, min: number, max: number, fallback: number): number {
  if (typeof n !== 'number' || !Number.isFinite(n)) return fallback;
  return Math.max(min, Math.min(max, n));
}

function sanitizeHexColor(raw: unknown, fallback: string): string {
  if (typeof raw === 'string' && /^#[0-9a-fA-F]{6}$/.test(raw.trim())) {
    return raw.trim();
  }
  return fallback;
}

function sanitizeTuple3(
  raw: unknown,
  min: number,
  max: number,
  fallback: [number, number, number]
): [number, number, number] {
  if (!Array.isArray(raw) || raw.length < 3) return fallback;
  return [
    clamp(Number(raw[0]), min, max, fallback[0]),
    clamp(Number(raw[1]), min, max, fallback[1]),
    clamp(Number(raw[2]), min, max, fallback[2]),
  ];
}

export function sanitizeVideoLesson(
  raw: unknown,
  fallbackQuestion: string,
  language: Language
): GeneratedVideoLesson {
  const input = (raw && typeof raw === 'object' ? raw : {}) as Record<string, unknown>;
  const rawScenes = Array.isArray(input.scenes) ? input.scenes : [];

  const scenes: VideoScene[] = rawScenes
    .slice(0, 6)
    .map((s, sIdx): VideoScene => {
      const sc = (s && typeof s === 'object' ? s : {}) as Record<string, unknown>;
      const rawObjects = Array.isArray(sc.objects) ? sc.objects : [];
      const objects: VideoSceneObject[] = rawObjects.slice(0, 10).map((o, oIdx) => {
        const obj = (o && typeof o === 'object' ? o : {}) as Record<string, unknown>;
        const shapeRaw = String(obj.shape ?? 'sphere') as DynamicShape;
        const animRaw = String(obj.animation ?? 'float') as DynamicAnimation;
        const spreadX = (oIdx - Math.min(rawObjects.length - 1, 9) / 2) * 2.2;
        return {
          id: typeof obj.id === 'string' && obj.id.trim() ? obj.id.trim() : `o${oIdx + 1}`,
          label: typeof obj.label === 'string' ? obj.label.trim().slice(0, 42) : `Part ${oIdx + 1}`,
          shape: VALID_SHAPES.has(shapeRaw) ? shapeRaw : 'sphere',
          color: sanitizeHexColor(obj.color, '#4F46E5'),
          position: sanitizeTuple3(obj.position, -6, 6, [clamp(spreadX, -5, 5, 0), 0, 0]),
          scale: sanitizeTuple3(obj.scale, 0.25, 3.2, [1, 1, 1]),
          rotation: obj.rotation ? sanitizeTuple3(obj.rotation, -Math.PI * 2, Math.PI * 2, [0, 0, 0]) : undefined,
          animation: VALID_ANIMS.has(animRaw) ? animRaw : 'float',
          animSpeed: clamp(Number(obj.animSpeed), 0.2, 3.5, 1),
          emissive: Boolean(obj.emissive),
          opacity: clamp(Number(obj.opacity), 0.2, 1, 1),
        };
      });

      const validObjectIds = new Set(objects.map((o) => o.id));
      const rawFlows = Array.isArray(sc.flows) ? sc.flows : [];
      const flows: VideoFlowPath[] = rawFlows
        .slice(0, 6)
        .map((f, fIdx): VideoFlowPath | null => {
          const fl = (f && typeof f === 'object' ? f : {}) as Record<string, unknown>;
          const fromId = typeof fl.fromId === 'string' ? fl.fromId.trim() : '';
          const toId = typeof fl.toId === 'string' ? fl.toId.trim() : '';
          if (!validObjectIds.has(fromId) || !validObjectIds.has(toId) || fromId === toId) {
            return null;
          }
          return {
            id: typeof fl.id === 'string' && fl.id.trim() ? fl.id.trim() : `f${fIdx + 1}`,
            fromId,
            toId,
            color: sanitizeHexColor(fl.color, '#0284C7'),
            particleCount: Math.round(clamp(Number(fl.particleCount), 3, 18, 9)),
            speed: clamp(Number(fl.speed), 0.2, 2.5, 0.85),
            arcHeight: clamp(Number(fl.arcHeight), -3, 4, 1.1),
            label: typeof fl.label === 'string' ? fl.label.trim().slice(0, 32) : undefined,
          };
        })
        .filter((item): item is VideoFlowPath => item !== null);

      const camRaw = String(sc.cameraAngle ?? 'hero') as DynamicCameraAngle;

      return {
        id: typeof sc.id === 'string' && sc.id.trim() ? sc.id.trim() : `scene-${sIdx + 1}`,
        title:
          typeof sc.title === 'string' && sc.title.trim()
            ? sc.title.trim().slice(0, 72)
            : `Scene ${sIdx + 1}`,
        narration:
          typeof sc.narration === 'string' && sc.narration.trim()
            ? sc.narration.trim()
            : fallbackQuestion,
        durationSec: Math.round(clamp(Number(sc.durationSec), 4, 16, 7)),
        backdropColor: sanitizeHexColor(sc.backdropColor, '#F2F0EA'),
        cameraAngle: VALID_CAMERAS.has(camRaw) ? camRaw : 'hero',
        equation: typeof sc.equation === 'string' && sc.equation.trim() ? sc.equation.trim().slice(0, 64) : undefined,
        keyPoints: Array.isArray(sc.keyPoints)
          ? sc.keyPoints.filter((k): k is string => typeof k === 'string' && Boolean(k.trim())).slice(0, 4)
          : [],
        objects:
          objects.length > 0
            ? objects
            : [
                {
                  id: 'core',
                  label: typeof sc.title === 'string' ? sc.title.slice(0, 24) : 'Concept',
                  shape: 'sphere',
                  color: '#4F46E5',
                  position: [0, 0, 0],
                  scale: [1.3, 1.3, 1.3],
                  animation: 'pulse',
                },
              ],
        flows,
      };
    });

  return {
    id: `vid-${Date.now()}`,
    question: fallbackQuestion,
    title:
      typeof input.title === 'string' && input.title.trim()
        ? input.title.trim().slice(0, 90)
        : fallbackQuestion.slice(0, 72),
    summary: typeof input.summary === 'string' ? input.summary.trim() : '',
    language,
    scenes,
    noteBullets: Array.isArray(input.noteBullets)
      ? input.noteBullets.filter((b): b is string => typeof b === 'string' && Boolean(b.trim())).slice(0, 8)
      : [],
    formulas: Array.isArray(input.formulas)
      ? input.formulas
          .filter(
            (f): f is { expression: string; meaning: string } =>
              Boolean(f && typeof f === 'object' && typeof (f as { expression?: unknown }).expression === 'string')
          )
          .map((f) => ({ expression: f.expression, meaning: String(f.meaning ?? '') }))
          .slice(0, 6)
      : [],
    flashcards: Array.isArray(input.flashcards)
      ? input.flashcards
          .filter(
            (c): c is { front: string; back: string } =>
              Boolean(c && typeof c === 'object' && typeof (c as { front?: unknown }).front === 'string')
          )
          .map((c) => ({ front: c.front, back: String(c.back ?? '') }))
          .slice(0, 6)
      : [],
  };
}

export function getTotalVideoDuration(lesson: GeneratedVideoLesson): number {
  return lesson.scenes.reduce((sum, scene) => sum + Math.max(1, scene.durationSec), 0);
}

export function resolveSceneAtTime(
  lesson: GeneratedVideoLesson,
  timeSec: number
): { sceneIndex: number; scene: VideoScene; sceneElapsedSec: number; sceneProgress: number } {
  const total = getTotalVideoDuration(lesson);
  const clampedTime = Math.max(0, Math.min(total, timeSec));
  let acc = 0;

  for (let i = 0; i < lesson.scenes.length; i += 1) {
    const scene = lesson.scenes[i];
    const dur = Math.max(1, scene.durationSec);
    if (clampedTime < acc + dur || i === lesson.scenes.length - 1) {
      const elapsed = Math.min(dur, Math.max(0, clampedTime - acc));
      return {
        sceneIndex: i,
        scene,
        sceneElapsedSec: elapsed,
        sceneProgress: elapsed / dur,
      };
    }
    acc += dur;
  }

  const last = lesson.scenes[lesson.scenes.length - 1];
  return {
    sceneIndex: lesson.scenes.length - 1,
    scene: last,
    sceneElapsedSec: last.durationSec,
    sceneProgress: 1,
  };
}

export function formatTimeMMSS(seconds: number): string {
  const total = Math.max(0, Math.floor(seconds));
  const m = Math.floor(total / 60);
  const s = total % 60;
  return `${m}:${String(s).padStart(2, '0')}`;
}
