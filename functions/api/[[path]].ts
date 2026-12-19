/**
 * RESTART AI — Cloudflare Pages Edge API Proxy
 *
 * Web-standard Worker handler (zero Node-only imports) that serves:
 *  - GET  /api/health
 *  - POST /api/teach
 *  - POST /api/generate-lesson-video
 *  - POST /api/generate-live-sketch
 *  - POST /api/tts-speech
 *
 * Configure GEMINI_API_KEY as an encrypted secret in Cloudflare Pages:
 *   npx wrangler pages secret put GEMINI_API_KEY
 */

interface Env {
  GEMINI_API_KEY?: string;
}

interface PagesContext {
  request: Request;
  env: Env;
  params: { path?: string[] | string };
}

const GEMINI_INTERACTIONS_URL = 'https://generativelanguage.googleapis.com/v1beta/interactions';

const VALID_MODELS = new Set([
  'solar_system',
  'dna_helix',
  'human_heart',
  'bohr_atom',
  'plant_cell',
  'earth_layers',
]);
const VALID_CAMERAS = new Set(['default', 'top', 'closeup', 'side']);
const VALID_VIEWS = new Set(['studio', 'whiteboard', 'split', 'notes']);

// Per-isolate LRU caches reduce Gemini API quota usage across repeated popular prompts
const sketchCache = new Map<string, Record<string, unknown>>();
const videoCache = new Map<string, Record<string, unknown>>();
const ttsCache = new Map<string, { audioBase64: string; mimeType: string; provider: 'gemini' | 'standard' }>();
let ttsBlockedUntil = 0;

function jsonResponse(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: {
      'Content-Type': 'application/json; charset=utf-8',
      'Cache-Control': 'no-store',
    },
  });
}

function lruSet<V>(map: Map<string, V>, key: string, value: V, maxSize: number): void {
  if (map.has(key)) map.delete(key);
  if (map.size >= maxSize) {
    const oldest = map.keys().next().value;
    if (oldest !== undefined) map.delete(oldest);
  }
  map.set(key, value);
}

function sanitizeBase64Image(dataUrl?: unknown): { mimeType: string; data: string } | null {
  if (!dataUrl || typeof dataUrl !== 'string') return null;
  const match = dataUrl.match(/^data:(image\/(?:png|jpeg|webp));base64,([A-Za-z0-9+/=]+)$/);
  if (!match || match[2].length > 6_000_000) return null;
  return { mimeType: match[1], data: match[2] };
}

function extractInteractionText(payload: Record<string, unknown>): string {
  if (typeof payload.output_text === 'string' && payload.output_text.trim()) {
    return payload.output_text.trim();
  }
  const outputs = Array.isArray(payload.outputs) ? payload.outputs : [];
  for (const item of outputs) {
    if (item && typeof item === 'object') {
      const rec = item as Record<string, unknown>;
      if (rec.type === 'text' && typeof rec.text === 'string' && rec.text.trim()) {
        return rec.text.trim();
      }
    }
  }
  return '';
}

function extractInteractionAudio(payload: Record<string, unknown>): { data: string; mimeType: string } | null {
  const outAudio = payload.output_audio as Record<string, unknown> | undefined;
  if (outAudio && typeof outAudio.data === 'string' && outAudio.data) {
    return {
      data: outAudio.data,
      mimeType: typeof outAudio.mime_type === 'string' ? outAudio.mime_type : 'audio/wav',
    };
  }
  const outputs = Array.isArray(payload.outputs) ? payload.outputs : [];
  for (const item of outputs) {
    if (item && typeof item === 'object') {
      const rec = item as Record<string, unknown>;
      if (rec.type === 'audio' && typeof rec.data === 'string' && rec.data) {
        return {
          data: rec.data,
          mimeType: typeof rec.mime_type === 'string' ? rec.mime_type : 'audio/wav',
        };
      }
    }
  }
  return null;
}

function arrayBufferToBase64(buffer: ArrayBuffer): string {
  const bytes = new Uint8Array(buffer);
  const chunkSize = 0x8000;
  let binary = '';
  for (let i = 0; i < bytes.length; i += chunkSize) {
    binary += String.fromCharCode(...bytes.subarray(i, i + chunkSize));
  }
  return btoa(binary);
}

function splitSpeechChunks(input: string, maxLen = 170): string[] {
  const cleaned = input.replace(/\s+/g, ' ').trim();
  if (!cleaned) return [];
  if (cleaned.length <= maxLen) return [cleaned];

  const parts = cleaned.split(/(?<=[।.!?,;:])\s+/);
  const chunks: string[] = [];
  let current = '';
  for (const part of parts) {
    if ((current + ' ' + part).trim().length <= maxLen) {
      current = (current + ' ' + part).trim();
    } else {
      if (current) chunks.push(current);
      if (part.length <= maxLen) {
        current = part;
      } else {
        const words = part.split(' ');
        let line = '';
        for (const w of words) {
          if ((line + ' ' + w).trim().length <= maxLen) {
            line = (line + ' ' + w).trim();
          } else {
            if (line) chunks.push(line);
            line = w.slice(0, maxLen);
          }
        }
        current = line;
      }
    }
  }
  if (current) chunks.push(current);
  return chunks.slice(0, 6);
}

async function fetchStandardTtsMp3(
  text: string,
  lang: 'bn' | 'en'
): Promise<{ audioBase64: string; mimeType: string; provider: 'standard' } | null> {
  try {
    const chunks = splitSpeechChunks(text, 170);
    if (chunks.length === 0) return null;
    const buffers: Uint8Array[] = [];
    let totalLen = 0;
    for (const chunk of chunks) {
      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), 4500);
      try {
        const url = `https://translate.googleapis.com/translate_tts?ie=UTF-8&q=${encodeURIComponent(chunk)}&tl=${lang}&client=tw-ob`;
        const resp = await fetch(url, {
          signal: controller.signal,
          headers: { 'User-Agent': 'Mozilla/5.0 (compatible; RestartAI/1.0)' },
        });
        if (!resp.ok) return null;
        const arr = await resp.arrayBuffer();
        if (arr.byteLength < 256) return null;
        const view = new Uint8Array(arr);
        buffers.push(view);
        totalLen += view.byteLength;
      } finally {
        clearTimeout(timer);
      }
    }
    const merged = new Uint8Array(totalLen);
    let offset = 0;
    for (const b of buffers) {
      merged.set(b, offset);
      offset += b.byteLength;
    }
    return {
      audioBase64: arrayBufferToBase64(merged.buffer),
      mimeType: 'audio/mpeg',
      provider: 'standard',
    };
  } catch {
    return null;
  }
}

async function callGeminiInteraction(
  apiKey: string,
  body: Record<string, unknown>,
  timeoutMs = 28000
): Promise<{ ok: boolean; status: number; data: Record<string, unknown>; error?: string }> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const resp = await fetch(GEMINI_INTERACTIONS_URL, {
      method: 'POST',
      signal: controller.signal,
      headers: {
        'Content-Type': 'application/json',
        'x-goog-api-key': apiKey,
      },
      body: JSON.stringify(body),
    });
    const text = await resp.text();
    let parsed: Record<string, unknown> = {};
    try {
      parsed = JSON.parse(text) as Record<string, unknown>;
    } catch {
      parsed = {};
    }
    if (!resp.ok) {
      const errMsg =
        (parsed.error && typeof (parsed.error as Record<string, unknown>).message === 'string'
          ? ((parsed.error as Record<string, unknown>).message as string)
          : text.slice(0, 240)) || `Gemini API error (${resp.status})`;
      return { ok: false, status: resp.status, data: parsed, error: errMsg };
    }
    return { ok: true, status: resp.status, data: parsed };
  } catch (err) {
    return {
      ok: false,
      status: 504,
      data: {},
      error: err instanceof Error ? err.message : 'Upstream timeout',
    };
  } finally {
    clearTimeout(timer);
  }
}

const TUTOR_RESPONSE_SCHEMA = {
  type: 'object',
  properties: {
    title: { type: 'string' },
    reply: { type: 'string' },
    suggestedModel: { type: 'string' },
    explodeAmount: { type: 'number' },
    cameraPreset: { type: 'string' },
    switchView: { type: 'string' },
    boardCommands: {
      type: 'array',
      items: {
        type: 'object',
        properties: {
          type: { type: 'string' },
          id: { type: 'string' },
          text: { type: 'string' },
          subtext: { type: 'string' },
          color: { type: 'string' },
          fromId: { type: 'string' },
          toId: { type: 'string' },
        },
        required: ['type', 'id'],
      },
    },
    noteTitle: { type: 'string' },
    noteBullets: { type: 'array', items: { type: 'string' } },
    formulas: {
      type: 'array',
      items: {
        type: 'object',
        properties: { expression: { type: 'string' }, meaning: { type: 'string' } },
        required: ['expression', 'meaning'],
      },
    },
    flashcards: {
      type: 'array',
      items: {
        type: 'object',
        properties: { front: { type: 'string' }, back: { type: 'string' } },
        required: ['front', 'back'],
      },
    },
  },
  required: ['title', 'reply', 'boardCommands', 'noteBullets', 'formulas', 'flashcards'],
};

const SCENE_3D_OBJECT_SCHEMA = {
  type: 'object',
  properties: {
    id: { type: 'string' },
    label: { type: 'string' },
    shape: {
      type: 'string',
      description:
        'earth | sun | satellite | rocket | station | orbit_ring | leaf | atom | sphere | box | cylinder | cone | torus | capsule | octahedron | cloud | ring | wave',
    },
    color: { type: 'string' },
    position: { type: 'array', items: { type: 'number' } },
    scale: { type: 'array', items: { type: 'number' } },
    rotation: { type: 'array', items: { type: 'number' } },
    animation: { type: 'string' },
    animSpeed: { type: 'number' },
    emissive: { type: 'boolean' },
    opacity: { type: 'number' },
  },
  required: ['id', 'label', 'shape', 'color', 'position', 'scale', 'animation'],
};

const VIDEO_LESSON_SCHEMA = {
  type: 'object',
  properties: {
    title: { type: 'string' },
    summary: { type: 'string' },
    scenes: {
      type: 'array',
      items: {
        type: 'object',
        properties: {
          id: { type: 'string' },
          title: { type: 'string' },
          narration: { type: 'string' },
          durationSec: { type: 'number' },
          backdropColor: { type: 'string' },
          cameraAngle: { type: 'string' },
          equation: { type: 'string' },
          keyPoints: { type: 'array', items: { type: 'string' } },
          objects: { type: 'array', items: SCENE_3D_OBJECT_SCHEMA },
          flows: {
            type: 'array',
            items: {
              type: 'object',
              properties: {
                id: { type: 'string' },
                fromId: { type: 'string' },
                toId: { type: 'string' },
                color: { type: 'string' },
                particleCount: { type: 'number' },
                speed: { type: 'number' },
                arcHeight: { type: 'number' },
              },
              required: ['id', 'fromId', 'toId', 'color'],
            },
          },
        },
        required: ['id', 'title', 'narration', 'durationSec', 'backdropColor', 'cameraAngle', 'keyPoints', 'objects', 'flows'],
      },
    },
    noteBullets: { type: 'array', items: { type: 'string' } },
    formulas: {
      type: 'array',
      items: {
        type: 'object',
        properties: { expression: { type: 'string' }, meaning: { type: 'string' } },
        required: ['expression', 'meaning'],
      },
    },
    flashcards: {
      type: 'array',
      items: {
        type: 'object',
        properties: { front: { type: 'string' }, back: { type: 'string' } },
        required: ['front', 'back'],
      },
    },
  },
  required: ['title', 'summary', 'scenes', 'noteBullets', 'formulas', 'flashcards'],
};

const LIVE_SKETCH_SCHEMA = {
  type: 'object',
  properties: {
    title: { type: 'string' },
    subjectTag: { type: 'string' },
    summary: { type: 'string' },
    steps: {
      type: 'array',
      items: {
        type: 'object',
        properties: {
          id: { type: 'string' },
          stepTitle: { type: 'string' },
          captionBeats: { type: 'array', items: { type: 'string' } },
          noteText: { type: 'string' },
          keyConcept: { type: 'string' },
          detailText: { type: 'string' },
          exampleText: { type: 'string' },
          formula: { type: 'string' },
          teacherTip: { type: 'string' },
          clearPrevious: { type: 'boolean' },
          scene3d: {
            type: 'object',
            properties: {
              id: { type: 'string' },
              title: { type: 'string' },
              narration: { type: 'string' },
              durationSec: { type: 'number' },
              backdropColor: { type: 'string' },
              cameraAngle: { type: 'string' },
              equation: { type: 'string' },
              keyPoints: { type: 'array', items: { type: 'string' } },
              objects: { type: 'array', items: SCENE_3D_OBJECT_SCHEMA },
              flows: {
                type: 'array',
                items: {
                  type: 'object',
                  properties: {
                    id: { type: 'string' },
                    fromId: { type: 'string' },
                    toId: { type: 'string' },
                    color: { type: 'string' },
                    arcHeight: { type: 'number' },
                  },
                  required: ['id', 'fromId', 'toId', 'color'],
                },
              },
            },
            required: ['id', 'title', 'backdropColor', 'cameraAngle', 'objects', 'flows'],
          },
          strokes: {
            type: 'array',
            items: {
              type: 'object',
              properties: {
                id: { type: 'string' },
                kind: { type: 'string' },
                color: { type: 'string' },
                fill: { type: 'string' },
                dashed: { type: 'boolean' },
                flow: { type: 'boolean' },
                strokeWidth: { type: 'number' },
                x1: { type: 'number' },
                y1: { type: 'number' },
                x2: { type: 'number' },
                y2: { type: 'number' },
                cx: { type: 'number' },
                cy: { type: 'number' },
                x: { type: 'number' },
                y: { type: 'number' },
                width: { type: 'number' },
                height: { type: 'number' },
                rx: { type: 'number' },
                r: { type: 'number' },
                ry: { type: 'number' },
                points: { type: 'array', items: { type: 'array', items: { type: 'number' } } },
                d: { type: 'string' },
                text: { type: 'string' },
                fontSize: { type: 'number' },
                align: { type: 'string' },
              },
              required: ['id', 'kind', 'color'],
            },
          },
        },
        required: ['id', 'stepTitle', 'captionBeats', 'strokes'],
      },
    },
    noteBullets: { type: 'array', items: { type: 'string' } },
    formulas: {
      type: 'array',
      items: {
        type: 'object',
        properties: { expression: { type: 'string' }, meaning: { type: 'string' } },
        required: ['expression', 'meaning'],
      },
    },
    flashcards: {
      type: 'array',
      items: {
        type: 'object',
        properties: { front: { type: 'string' }, back: { type: 'string' } },
        required: ['front', 'back'],
      },
    },
  },
  required: ['title', 'subjectTag', 'summary', 'steps', 'noteBullets', 'formulas', 'flashcards'],
};

export async function onRequest(context: PagesContext): Promise<Response> {
  const { request, env } = context;
  const url = new URL(request.url);
  const subPath = url.pathname.replace(/^\/api\/?/, '');
  const apiKey = env.GEMINI_API_KEY;

  if (request.method === 'GET' && subPath === 'health') {
    return jsonResponse({ ok: true, hasApiKey: Boolean(apiKey), runtime: 'cloudflare-pages' });
  }

  if (request.method !== 'POST') {
    return jsonResponse({ error: 'Not found' }, 404);
  }

  let body: Record<string, unknown> = {};
  try {
    body = (await request.json()) as Record<string, unknown>;
  } catch {
    return jsonResponse({ error: 'Invalid JSON body' }, 400);
  }

  if (subPath === 'teach') {
    const cleanPrompt = typeof body.prompt === 'string' ? body.prompt.trim().slice(0, 2000) : '';
    const language = body.language === 'bn' ? 'bn' : 'en';
    if (!cleanPrompt) return jsonResponse({ error: 'Please provide a question or topic.' }, 400);
    if (!apiKey) {
      return jsonResponse(
        {
          error:
            language === 'bn'
              ? 'Cloudflare Pages-এ GEMINI_API_KEY সেট করা নেই।'
              : 'GEMINI_API_KEY is not configured in Cloudflare Pages secrets.',
        },
        503
      );
    }

    const langLabel = language === 'bn' ? 'Bengali (বাংলা)' : 'English';
    const contextSnippet =
      typeof body.studyContext === 'string' && body.studyContext.trim()
        ? `\n\nStudent Study Material Context:\n${body.studyContext.trim().slice(0, 4000)}`
        : '';
    const systemInstruction = [
      `You are RESTART AI, a warm, crystal-clear interactive 3D tutor and whiteboard teacher.`,
      `Respond strictly in ${langLabel} for all text fields. Keep formulas symbolic.`,
      `Available 3D models: solar_system, dna_helix, human_heart, bohr_atom, plant_cell, earth_layers. Active: ${String(body.activeModel || 'solar_system')}.`,
      `Include 1 heading, 3 connected nodes (n1, n2, n3) with arrows (n1->n2, n2->n3), note bullets, formulas, and flashcards.`,
    ].join(' ');

    const imagePayload = sanitizeBase64Image(body.boardImage);
    const inputContent = imagePayload
      ? [
          { type: 'image', mime_type: imagePayload.mimeType, data: imagePayload.data },
          { type: 'text', text: `${cleanPrompt}${contextSnippet}` },
        ]
      : `${cleanPrompt}${contextSnippet}`;

    const res = await callGeminiInteraction(apiKey, {
      model: 'gemini-helium',
      input: inputContent,
      system_instruction: systemInstruction,
      generation_config: { thinking_level: 'low' },
      store: false,
      response_format: { type: 'text', mime_type: 'application/json', schema: TUTOR_RESPONSE_SCHEMA },
    });

    if (!res.ok) return jsonResponse({ error: res.error }, res.status === 429 ? 429 : 500);
    const rawText = extractInteractionText(res.data);
    if (!rawText) return jsonResponse({ error: 'Empty tutor response.' }, 502);

    const parsed = JSON.parse(rawText) as Record<string, unknown>;
    return jsonResponse({
      title: typeof parsed.title === 'string' ? parsed.title : cleanPrompt.slice(0, 60),
      reply: typeof parsed.reply === 'string' ? parsed.reply : '',
      suggestedModel: VALID_MODELS.has(String(parsed.suggestedModel)) ? parsed.suggestedModel : undefined,
      explodeAmount:
        typeof parsed.explodeAmount === 'number' ? Math.max(0, Math.min(1, parsed.explodeAmount)) : undefined,
      cameraPreset: VALID_CAMERAS.has(String(parsed.cameraPreset)) ? parsed.cameraPreset : undefined,
      switchView: VALID_VIEWS.has(String(parsed.switchView)) ? parsed.switchView : undefined,
      boardCommands: Array.isArray(parsed.boardCommands) ? parsed.boardCommands.slice(0, 14) : [],
      noteTitle: typeof parsed.noteTitle === 'string' ? parsed.noteTitle : parsed.title,
      noteBullets: Array.isArray(parsed.noteBullets)
        ? parsed.noteBullets.filter((b) => typeof b === 'string').slice(0, 8)
        : [],
      formulas: Array.isArray(parsed.formulas) ? parsed.formulas.slice(0, 5) : [],
      flashcards: Array.isArray(parsed.flashcards) ? parsed.flashcards.slice(0, 5) : [],
    });
  }

  if (subPath === 'generate-lesson-video') {
    const cleanPrompt = typeof body.prompt === 'string' ? body.prompt.trim().slice(0, 1500) : '';
    const language = body.language === 'bn' ? 'bn' : 'en';
    if (!cleanPrompt) return jsonResponse({ error: 'Please enter a question.' }, 400);
    const hasContext = typeof body.studyContext === 'string' && body.studyContext.trim().length > 0;
    const cacheKey = `${language}:${cleanPrompt.toLowerCase().replace(/\s+/g, ' ')}`;
    if (!hasContext && videoCache.has(cacheKey)) {
      return jsonResponse({ ...videoCache.get(cacheKey)!, cached: true });
    }
    if (!apiKey) {
      return jsonResponse(
        { error: language === 'bn' ? 'GEMINI_API_KEY সেট করা নেই।' : 'GEMINI_API_KEY is not configured.' },
        503
      );
    }

    const langLabel = language === 'bn' ? 'Bengali (বাংলা)' : 'English';
    const systemInstruction = [
      `You are RESTART AI, an elite 3D educational video director.`,
      `Create a 4-scene animated 3D lesson in ${langLabel}.`,
      `Prefer realistic composite shapes (earth, sun, satellite, rocket, station, orbit_ring, leaf, atom) and sleek dark space backdrops (#090D16).`,
    ].join(' ');

    const res = await callGeminiInteraction(apiKey, {
      model: 'gemini-helium',
      input: `Create a 4-scene animated 3D video lesson answering: "${cleanPrompt}"`,
      system_instruction: systemInstruction,
      generation_config: { thinking_level: 'low' },
      store: false,
      response_format: { type: 'text', mime_type: 'application/json', schema: VIDEO_LESSON_SCHEMA },
    });

    if (!res.ok) return jsonResponse({ error: res.error }, res.status === 429 ? 429 : 500);
    const rawText = extractInteractionText(res.data);
    if (!rawText) return jsonResponse({ error: 'Empty video blueprint.' }, 502);
    const parsed = JSON.parse(rawText) as Record<string, unknown>;
    if (!hasContext) lruSet(videoCache, cacheKey, parsed, 40);
    return jsonResponse(parsed);
  }

  if (subPath === 'generate-live-sketch') {
    const cleanPrompt = typeof body.prompt === 'string' ? body.prompt.trim().slice(0, 1500) : '';
    const language = body.language === 'bn' ? 'bn' : 'en';
    if (!cleanPrompt) return jsonResponse({ error: 'Please ask a question to sketch.' }, 400);
    const hasContext = typeof body.studyContext === 'string' && body.studyContext.trim().length > 0;
    const cacheKey = `${language}:${cleanPrompt.toLowerCase().replace(/\s+/g, ' ')}`;
    if (!hasContext && sketchCache.has(cacheKey)) {
      return jsonResponse({ ...sketchCache.get(cacheKey)!, cached: true });
    }
    if (!apiKey) {
      return jsonResponse(
        { error: language === 'bn' ? 'GEMINI_API_KEY সেট করা নেই।' : 'GEMINI_API_KEY is not configured.' },
        503
      );
    }

    const langLabel = language === 'bn' ? 'Bengali (বাংলা)' : 'English';
    const contextText = hasContext ? `\n\nStudent notes/context:\n${String(body.studyContext).trim().slice(0, 3500)}` : '';
    const systemInstruction = [
      `You are RESTART AI — a beloved, crystal-clear Bangladeshi master classroom teacher.`,
      `Respond STRICTLY in ${langLabel} for all text. Keep math formulas symbolic.`,
      `3-column anti-clutter whiteboard layout (600x440): LEFT margin labels (x:24..160, align:'right'), CENTER diagram (x:200..400, y:74..342), RIGHT margin labels (x:440..576, align:'left'). Max 2 labels per step, spaced >=44px vertically. Horizontal orbits (r > ry).`,
      `Include 5 sequential teacher steps with captionBeats, keyConcept, detailText, exampleText, teacherTip, formula, strokes, and realistic scene3d using earth | sun | satellite | rocket | station | orbit_ring | leaf | atom with backdrop #090D16 for space/physics.`,
    ].join(' ');

    const res = await callGeminiInteraction(apiKey, {
      model: 'gemini-helium',
      input: `Teach and draw a clean step-by-step whiteboard & 3D lesson answering:\n"${cleanPrompt}"${contextText}`,
      system_instruction: systemInstruction,
      generation_config: { thinking_level: 'medium' },
      store: false,
      response_format: { type: 'text', mime_type: 'application/json', schema: LIVE_SKETCH_SCHEMA },
    });

    if (!res.ok) return jsonResponse({ error: res.error }, res.status === 429 ? 429 : 500);
    const rawText = extractInteractionText(res.data);
    if (!rawText) return jsonResponse({ error: 'Empty whiteboard sketch returned.' }, 502);
    const parsed = JSON.parse(rawText) as Record<string, unknown>;
    if (!hasContext) lruSet(sketchCache, cacheKey, parsed, 80);
    return jsonResponse(parsed);
  }

  if (subPath === 'tts-speech') {
    const cleanText = typeof body.text === 'string' ? body.text.trim().slice(0, 600) : '';
    if (!cleanText) return jsonResponse({ error: 'Text is required.' }, 400);
    const langKey: 'bn' | 'en' = body.language === 'bn' ? 'bn' : 'en';
    const langCode = langKey === 'bn' ? 'bn-BD' : 'en-US';
    const cacheKey = `${langCode}:${cleanText}`;

    const cached = ttsCache.get(cacheKey);
    if (cached) {
      return jsonResponse({
        ...cached,
        geminiQuotaLimited: Date.now() < ttsBlockedUntil,
        cached: true,
      });
    }

    if (apiKey && Date.now() >= ttsBlockedUntil) {
      const stylePrompt =
        langKey === 'bn'
          ? 'Warm, friendly, clear Bangladeshi teacher speaking naturally in crisp standard Bengali'
          : 'Warm, engaging, crystal-clear teacher explaining step by step';
      const gemRes = await callGeminiInteraction(
        apiKey,
        {
          model: 'gemini-3.8-flash-lite-tts',
          input: [{ type: 'text', text: cleanText, annotations: [{ type: 'speech_metadata', style: stylePrompt }] }],
          response_format: { type: 'audio' },
          generation_config: { speech_config: [{ language: langCode, voice: 'Kore' }] },
          store: false,
        },
        2800
      );
      if (gemRes.ok) {
        const audio = extractInteractionAudio(gemRes.data);
        if (audio) {
          const item = { audioBase64: audio.data, mimeType: audio.mimeType, provider: 'gemini' as const };
          lruSet(ttsCache, cacheKey, item, 120);
          return jsonResponse({ ...item, geminiQuotaLimited: false });
        }
      } else if (/per day|daily|limit:\s*10/i.test(gemRes.error || '')) {
        ttsBlockedUntil = Date.now() + 60 * 60 * 1000;
      } else if (gemRes.status === 429 || gemRes.status === 504) {
        ttsBlockedUntil = Date.now() + 10 * 60 * 1000;
      }
    }

    const fallback = await fetchStandardTtsMp3(cleanText, langKey);
    if (fallback) {
      lruSet(ttsCache, cacheKey, fallback, 120);
      return jsonResponse({ ...fallback, geminiQuotaLimited: Date.now() < ttsBlockedUntil });
    }

    return jsonResponse({
      audioBase64: null,
      mimeType: null,
      provider: 'none',
      geminiQuotaLimited: Date.now() < ttsBlockedUntil,
    });
  }

  return jsonResponse({ error: 'Unknown API endpoint' }, 404);
}
