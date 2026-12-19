import 'dotenv/config';
import express, { type Request, type Response, type NextFunction } from 'express';
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { GoogleGenAI } from '@google/genai';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const PORT = Number(process.env.PORT || 3000);
const isProduction = process.env.NODE_ENV === 'production';

// Rate limits: generous daily limit (120 fresh AI calls) + burst protection.
// Shared cache hits do NOT consume daily generation quota.
const DAILY_GEN_LIMIT = Number(process.env.DAILY_GEN_LIMIT || 120);
const BURST_WINDOW_MS = 60_000;
const BURST_LIMIT_AI = 24;
const BURST_LIMIT_TTS = 60;
const MAX_RATE_BUCKETS = 5000;

type BurstBucket = { count: number; resetAt: number };
type DailyBucket = { count: number; dateKey: string };

const burstBuckets = new Map<string, BurstBucket>();
const dailyBuckets = new Map<string, DailyBucket>();

function getUtcDateKey(): string {
  return new Date().toISOString().slice(0, 10);
}

function getClientIp(req: Request): string {
  const cfIp = req.headers['cf-connecting-ip'];
  if (typeof cfIp === 'string' && cfIp.trim()) return cfIp.trim().slice(0, 64);
  const xff = req.headers['x-forwarded-for'];
  if (typeof xff === 'string' && xff.trim()) {
    return xff.split(',')[0].trim().slice(0, 64);
  }
  return (req.ip || req.socket.remoteAddress || 'unknown').slice(0, 64);
}

// Extracts a hashed rate-limit bucket key from a well-formed Bearer JWT's subject claim.
// This is strictly for fair rate-limit partitioning (never used to grant admin privileges).
function getRateLimitIdentity(req: Request): string {
  const ip = getClientIp(req);
  const auth = req.headers.authorization;
  if (typeof auth === 'string' && auth.startsWith('Bearer ')) {
    const token = auth.slice(7).trim();
    const parts = token.split('.');
    if (parts.length === 3 && token.length < 4096) {
      try {
        const payload = JSON.parse(Buffer.from(parts[1], 'base64url').toString('utf8')) as {
          sub?: unknown;
          exp?: unknown;
        };
        if (
          typeof payload.sub === 'string' &&
          payload.sub.length >= 6 &&
          payload.sub.length <= 128 &&
          typeof payload.exp === 'number' &&
          payload.exp * 1000 > Date.now()
        ) {
          const digest = crypto.createHash('sha256').update(payload.sub).digest('hex').slice(0, 16);
          return `u:${digest}`;
        }
      } catch {
        // Malformed token — fall back to IP bucket silently without logging token
      }
    }
  }
  return `ip:${crypto.createHash('sha256').update(ip).digest('hex').slice(0, 16)}`;
}

function pruneMap<K, V>(map: Map<K, V>, maxEntries: number): void {
  if (map.size <= maxEntries) return;
  const toDelete = map.size - maxEntries;
  let removed = 0;
  for (const key of map.keys()) {
    map.delete(key);
    removed++;
    if (removed >= toDelete) break;
  }
}

function checkBurstLimit(key: string, maxRequests: number): { allowed: boolean; remaining: number; retryAfterSec: number } {
  const now = Date.now();
  const existing = burstBuckets.get(key);
  if (!existing || now >= existing.resetAt) {
    burstBuckets.set(key, { count: 1, resetAt: now + BURST_WINDOW_MS });
    pruneMap(burstBuckets, MAX_RATE_BUCKETS);
    return { allowed: true, remaining: maxRequests - 1, retryAfterSec: 0 };
  }
  if (existing.count >= maxRequests) {
    return {
      allowed: false,
      remaining: 0,
      retryAfterSec: Math.max(1, Math.ceil((existing.resetAt - now) / 1000)),
    };
  }
  existing.count += 1;
  return { allowed: true, remaining: maxRequests - existing.count, retryAfterSec: 0 };
}

function checkDailyQuota(identity: string, consume = false): { allowed: boolean; used: number; remaining: number } {
  const dateKey = getUtcDateKey();
  const existing = dailyBuckets.get(identity);
  if (!existing || existing.dateKey !== dateKey) {
    const used = consume ? 1 : 0;
    if (consume) {
      dailyBuckets.set(identity, { count: 1, dateKey });
      pruneMap(dailyBuckets, MAX_RATE_BUCKETS);
    }
    return { allowed: true, used, remaining: Math.max(0, DAILY_GEN_LIMIT - used) };
  }
  if (existing.count >= DAILY_GEN_LIMIT) {
    return { allowed: false, used: existing.count, remaining: 0 };
  }
  if (consume) existing.count += 1;
  return {
    allowed: true,
    used: existing.count,
    remaining: Math.max(0, DAILY_GEN_LIMIT - existing.count),
  };
}

function isAllowedOrigin(req: Request): boolean {
  const origin = req.headers.origin;
  if (!origin) return true; // Same-origin curl / server-to-server / native clients
  try {
    const parsed = new URL(origin);
    const forwardedHost = req.headers['x-forwarded-host'];
    const host = (typeof forwardedHost === 'string' ? forwardedHost.split(',')[0] : req.headers.host || '').trim();
    if (!host) return true;
    return parsed.host === host || parsed.hostname === 'localhost' || parsed.hostname === '127.0.0.1';
  } catch {
    return false;
  }
}

const ai = new GoogleGenAI({
  apiKey: process.env.GEMINI_API_KEY,
  httpOptions: {
    headers: { 'User-Agent': 'aistudio-build' },
  },
});

// Dedicated v1beta client for Gemini 3.8 TTS (natural Bengali & English voiceover)
const audioAi = new GoogleGenAI({
  apiKey: process.env.GEMINI_API_KEY,
  apiVersion: 'v1beta',
  httpOptions: {
    headers: { 'User-Agent': 'aistudio-build' },
  },
});

// Note: TTS caching & daily quota circuit breaker live next to /api/tts-speech.

const TUTOR_RESPONSE_SCHEMA = {
  type: 'object',
  properties: {
    title: { type: 'string', description: 'Short lesson headline' },
    reply: {
      type: 'string',
      description: 'Clear step-by-step explanation as a skilled warm teacher (2-4 concise sentences)',
    },
    suggestedModel: {
      type: 'string',
      description:
        'Optional 3D model id: solar_system | dna_helix | human_heart | bohr_atom | plant_cell | earth_layers',
    },
    explodeAmount: {
      type: 'number',
      description: 'Optional exploded-view factor between 0 and 1',
    },
    cameraPreset: {
      type: 'string',
      description: 'Optional camera preset: default | top | closeup | side',
    },
    switchView: {
      type: 'string',
      description: 'Optional workspace tab to focus: studio | whiteboard | split | notes',
    },
    boardCommands: {
      type: 'array',
      description: 'Structured whiteboard drawing commands to illustrate the answer',
      items: {
        type: 'object',
        properties: {
          type: { type: 'string', description: 'heading | node | arrow | formula | bullet | callout' },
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
    noteBullets: {
      type: 'array',
      items: { type: 'string' },
    },
    formulas: {
      type: 'array',
      items: {
        type: 'object',
        properties: {
          expression: { type: 'string' },
          meaning: { type: 'string' },
        },
        required: ['expression', 'meaning'],
      },
    },
    flashcards: {
      type: 'array',
      items: {
        type: 'object',
        properties: {
          front: { type: 'string' },
          back: { type: 'string' },
        },
        required: ['front', 'back'],
      },
    },
  },
  required: ['title', 'reply', 'boardCommands', 'noteBullets', 'formulas', 'flashcards'],
};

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

function sanitizeBase64Image(dataUrl?: string): { mimeType: string; data: string } | null {
  if (!dataUrl || typeof dataUrl !== 'string') return null;
  const match = dataUrl.match(/^data:(image\/(?:png|jpeg|webp));base64,([A-Za-z0-9+/=]+)$/);
  if (!match) return null;
  if (match[2].length > 6_000_000) return null;
  return { mimeType: match[1], data: match[2] };
}

async function startServer() {
  const app = express();
  app.disable('x-powered-by');
  app.set('trust proxy', 1);

  // Baseline security headers (no X-Frame-Options so AI Studio preview iframe works properly)
  app.use((_req: Request, res: Response, next: NextFunction) => {
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
    res.setHeader('Permissions-Policy', 'microphone=(self), camera=(), geolocation=()');
    res.setHeader('X-DNS-Prefetch-Control', 'off');
    res.setHeader('Cross-Origin-Opener-Policy', 'same-origin-allow-popups');
    next();
  });

  // API-specific hardening: strict non-framing CSP, no-store cache, same-origin guard
  app.use('/api', (req: Request, res: Response, next: NextFunction) => {
    res.setHeader('Cache-Control', 'no-store');
    res.setHeader('Content-Security-Policy', "default-src 'none'; frame-ancestors 'none'");
    if (req.method !== 'GET' && req.method !== 'HEAD' && !isAllowedOrigin(req)) {
      res.status(403).json({ error: 'Cross-origin API request rejected.' });
      return;
    }
    next();
  });

  app.use(express.json({ limit: '8mb' }));

  // Clean JSON parse / size error handling without exposing stack traces
  app.use((err: Error & { status?: number; type?: string }, _req: Request, res: Response, next: NextFunction) => {
    if (err?.type === 'entity.too.large') {
      res.status(413).json({ error: 'Request payload is too large.' });
      return;
    }
    if (err instanceof SyntaxError && 'status' in err && err.status === 400) {
      res.status(400).json({ error: 'Invalid JSON request body.' });
      return;
    }
    next(err);
  });

  app.get('/api/health', (_req: Request, res: Response) => {
    res.json({
      ok: true,
      hasApiKey: Boolean(process.env.GEMINI_API_KEY),
      dailyLimit: DAILY_GEN_LIMIT,
    });
  });

  app.post('/api/teach', async (req: Request, res: Response) => {
    try {
      const { prompt, language, activeModel, studyContext, boardImage } = req.body ?? {};
      const identity = getRateLimitIdentity(req);
      const burst = checkBurstLimit(`teach:${identity}`, BURST_LIMIT_AI);
      res.setHeader('X-RateLimit-Remaining', String(burst.remaining));
      if (!burst.allowed) {
        res.setHeader('Retry-After', String(burst.retryAfterSec));
        res.status(429).json({
          error:
            language === 'bn'
              ? 'অনেক দ্রুত প্রশ্ন পাঠানো হয়েছে। অনুগ্রহ করে কয়েক সেকেন্ড পরে আবার চেষ্টা করুন।'
              : 'Too many requests in a minute. Please wait a few seconds and try again.',
        });
        return;
      }
      const daily = checkDailyQuota(identity, false);
      if (!daily.allowed) {
        res.status(429).json({
          error:
            language === 'bn'
              ? `আজকের দৈনিক লিমিট (${DAILY_GEN_LIMIT}টি) পূর্ণ হয়েছে। আগামীকাল আবার নতুন লিমিট চালু হবে।`
              : `Daily limit (${DAILY_GEN_LIMIT}) reached. Your quota resets tomorrow.`,
        });
        return;
      }

      const cleanPrompt = typeof prompt === 'string' ? prompt.trim().slice(0, 2000) : '';
      if (!cleanPrompt) {
        res.status(400).json({ error: 'Please provide a question or topic.' });
        return;
      }

      if (!process.env.GEMINI_API_KEY) {
        res.status(503).json({
          error:
            language === 'bn'
              ? 'GEMINI_API_KEY সেট করা নেই। Settings > Secrets প্যানেলে API key যাচাই করুন।'
              : 'GEMINI_API_KEY is not configured. Please check your key in Settings > Secrets.',
        });
        return;
      }

      const langLabel = language === 'bn' ? 'Bengali (বাংলা)' : 'English';
      const contextSnippet =
        typeof studyContext === 'string' && studyContext.trim()
          ? `\n\nStudent Study Material Context:\n${studyContext.trim().slice(0, 4000)}`
          : '';

      const systemInstruction = [
        `You are RESTART AI, a warm, crystal-clear interactive 3D tutor and whiteboard teacher.`,
        `Respond strictly in ${langLabel} for all text fields (title, reply, boardCommands text/subtext, noteTitle, noteBullets, formula meanings, flashcards). Keep math/scientific formulas in clean symbolic notation.`,
        `Available 3D models: solar_system, dna_helix, human_heart, bohr_atom, plant_cell, earth_layers. Currently active model: ${String(activeModel || 'solar_system')}.`,
        `Choose suggestedModel if the user's question matches one of those 6 models. Set explodeAmount (0..1) and cameraPreset (default/top/closeup/side) when helpful.`,
        `Always build 1 heading, 3 concise connected diagram nodes (ids n1, n2, n3) with 2 arrows (n1->n2, n2->n3), optionally 1 formula, 1-2 bullets, and 1 callout in boardCommands so the live whiteboard draws a helpful visual diagram automatically.`,
        `Also include 2-3 concise study note bullets, 1-2 formulas if relevant, and 1-2 flashcards.`,
      ].join(' ');

      const userPromptText = `${cleanPrompt}${contextSnippet}`;
      const imagePayload = sanitizeBase64Image(boardImage);

      const inputContent = imagePayload
        ? [
            {
              type: 'image' as const,
              mime_type: imagePayload.mimeType,
              data: imagePayload.data,
            },
            {
              type: 'text' as const,
              text: `${userPromptText}\n(The attached image shows the student's current whiteboard sketch—read and respond to it directly.)`,
            },
          ]
        : userPromptText;

      const interaction = await ai.interactions.create({
        model: 'gemini-helium',
        input: inputContent,
        system_instruction: systemInstruction,
        generation_config: {
          thinking_level: 'low',
        },
        store: false,
        response_format: {
          type: 'text',
          mime_type: 'application/json',
          schema: TUTOR_RESPONSE_SCHEMA,
        },
      });
      const updatedDaily = checkDailyQuota(identity, true);
      res.setHeader('X-DailyLimit-Remaining', String(updatedDaily.remaining));

      const rawText = interaction.output_text?.trim();
      if (!rawText) {
        res.status(502).json({ error: 'The tutor returned an empty response. Please try again.' });
        return;
      }

      const parsed = JSON.parse(rawText);
      const safeResponse = {
        title: typeof parsed.title === 'string' ? parsed.title : cleanPrompt.slice(0, 60),
        reply: typeof parsed.reply === 'string' ? parsed.reply : '',
        suggestedModel: VALID_MODELS.has(parsed.suggestedModel) ? parsed.suggestedModel : undefined,
        explodeAmount:
          typeof parsed.explodeAmount === 'number'
            ? Math.max(0, Math.min(1, parsed.explodeAmount))
            : undefined,
        cameraPreset: VALID_CAMERAS.has(parsed.cameraPreset) ? parsed.cameraPreset : undefined,
        switchView: VALID_VIEWS.has(parsed.switchView) ? parsed.switchView : undefined,
        boardCommands: Array.isArray(parsed.boardCommands) ? parsed.boardCommands.slice(0, 14) : [],
        noteTitle: typeof parsed.noteTitle === 'string' ? parsed.noteTitle : parsed.title,
        noteBullets: Array.isArray(parsed.noteBullets)
          ? parsed.noteBullets.filter((b: unknown) => typeof b === 'string').slice(0, 8)
          : [],
        formulas: Array.isArray(parsed.formulas) ? parsed.formulas.slice(0, 5) : [],
        flashcards: Array.isArray(parsed.flashcards) ? parsed.flashcards.slice(0, 5) : [],
      };

      res.json(safeResponse);
    } catch (err: unknown) {
      console.error('/api/teach error:', err);
      const message = err instanceof Error ? err.message : 'Tutor request failed.';
      const status =
        message.includes('429') || message.includes('RESOURCE_EXHAUSTED')
          ? 429
          : message.includes('403') || message.includes('API_KEY_INVALID')
            ? 403
            : 500;
      const safeError =
        status === 429
          ? 'AI quota temporarily reached. Please try again shortly.'
          : status === 403
            ? 'AI service authorization failed.'
            : 'Unable to process tutor request right now.';
      res.status(status).json({ error: safeError });
    }
  });

  const VIDEO_LESSON_SCHEMA = {
    type: 'object',
    properties: {
      title: { type: 'string', description: 'Short engaging title for the explainer video' },
      summary: { type: 'string', description: '1-2 sentence overview of the concept' },
      scenes: {
        type: 'array',
        description: '3 to 5 sequential animated 3D video scenes explaining the random question step by step',
        items: {
          type: 'object',
          properties: {
            id: { type: 'string' },
            title: { type: 'string', description: 'Scene heading (e.g. 1. Evaporation)' },
            narration: {
              type: 'string',
              description: 'Natural warm teacher voiceover narration (2-3 clear sentences spoken aloud)',
            },
            durationSec: { type: 'number', description: '6 to 10 seconds' },
            backdropColor: {
              type: 'string',
              description: 'Hex color matching mood (#EFF6FF, #EEF2FF, #F0FDF4, #FFF7ED, #F2F0EA, or #0F172A for space)',
            },
            cameraAngle: { type: 'string', description: 'hero | orbit | top | closeup | side' },
            equation: { type: 'string', description: 'Optional concise math/science equation' },
            keyPoints: { type: 'array', items: { type: 'string' } },
            objects: {
              type: 'array',
              description: '3 to 6 distinct 3D objects placed clearly across x in [-3.5..3.5], y in [-2..2.2], z in [-1.5..1.5]',
              items: {
                type: 'object',
                properties: {
                  id: { type: 'string' },
                  label: { type: 'string', description: 'Short visible 3D label for this object' },
                  shape: {
                    type: 'string',
                    description:
                      'earth | sun | satellite | rocket | station | orbit_ring | leaf | atom | sphere | box | cylinder | cone | torus | capsule | octahedron | cloud | ring | wave',
                  },
                  color: { type: 'string', description: 'Vibrant readable hex color like #0284C7' },
                  position: { type: 'array', items: { type: 'number' } },
                  scale: { type: 'array', items: { type: 'number' } },
                  rotation: { type: 'array', items: { type: 'number' } },
                  animation: {
                    type: 'string',
                    description: 'none | spin | float | bounce | pulse | rise | orbit | slide | expand',
                  },
                  animSpeed: { type: 'number' },
                  emissive: { type: 'boolean' },
                  opacity: { type: 'number' },
                },
                required: ['id', 'label', 'shape', 'color', 'position', 'scale', 'animation'],
              },
            },
            flows: {
              type: 'array',
              description: '1 to 4 animated glowing particle streams connecting objects (fromId -> toId)',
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
          properties: {
            expression: { type: 'string' },
            meaning: { type: 'string' },
          },
          required: ['expression', 'meaning'],
        },
      },
      flashcards: {
        type: 'array',
        items: {
          type: 'object',
          properties: {
            front: { type: 'string' },
            back: { type: 'string' },
          },
          required: ['front', 'back'],
        },
      },
    },
    required: ['title', 'summary', 'scenes', 'noteBullets', 'formulas', 'flashcards'],
  };

  const videoLessonCache = new Map<string, Record<string, unknown>>();

  app.post('/api/generate-lesson-video', async (req: Request, res: Response) => {
    try {
      const { prompt, language, studyContext } = req.body ?? {};
      const identity = getRateLimitIdentity(req);
      const burst = checkBurstLimit(`video:${identity}`, BURST_LIMIT_AI);
      res.setHeader('X-RateLimit-Remaining', String(burst.remaining));
      if (!burst.allowed) {
        res.setHeader('Retry-After', String(burst.retryAfterSec));
        res.status(429).json({
          error:
            language === 'bn'
              ? 'অনেক দ্রুত রিকোয়েস্ট পাঠানো হয়েছে। কয়েক সেকেন্ড পরে আবার চেষ্টা করুন।'
              : 'Too many requests in a minute. Please wait a few seconds.',
        });
        return;
      }

      const cleanPrompt = typeof prompt === 'string' ? prompt.trim().slice(0, 1500) : '';
      if (!cleanPrompt) {
        res.status(400).json({ error: 'Please enter a question to generate a video lesson.' });
        return;
      }

      const hasContext = typeof studyContext === 'string' && studyContext.trim().length > 0;
      const cacheKey = `${language === 'bn' ? 'bn' : 'en'}:${cleanPrompt.toLowerCase().replace(/\s+/g, ' ')}`;
      if (!hasContext && videoLessonCache.has(cacheKey)) {
        const hit = videoLessonCache.get(cacheKey)!;
        // Refresh LRU order — cache hits do NOT consume daily quota
        videoLessonCache.delete(cacheKey);
        videoLessonCache.set(cacheKey, hit);
        res.json({ ...hit, cached: true });
        return;
      }

      const daily = checkDailyQuota(identity, false);
      if (!daily.allowed) {
        res.status(429).json({
          error:
            language === 'bn'
              ? `আজকের দৈনিক লিমিট (${DAILY_GEN_LIMIT}টি) পূর্ণ হয়েছে। আগামীকাল আবার নতুন লিমিট চালু হবে।`
              : `Daily limit (${DAILY_GEN_LIMIT}) reached. Your quota resets tomorrow.`,
        });
        return;
      }

      if (!process.env.GEMINI_API_KEY) {
        res.status(503).json({
          error:
            language === 'bn'
              ? 'GEMINI_API_KEY সেট করা নেই। Settings > Secrets প্যানেলে API key যাচাই করুন।'
              : 'GEMINI_API_KEY is not configured. Please check your key in Settings > Secrets.',
        });
        return;
      }

      const langLabel = language === 'bn' ? 'Bengali (বাংলা)' : 'English';
      const contextText =
        typeof studyContext === 'string' && studyContext.trim()
          ? `\n\nExtra study context:\n${studyContext.trim().slice(0, 3500)}`
          : '';

      const systemInstruction = [
        `You are RESTART AI, an elite 3D educational video director like 3Blue1Brown and Kurzgesagt.`,
        `For ANY random question asked by the student, design a completely original, crystal-clear 4-scene animated 3D explainer video blueprint.`,
        `Write ALL titles, narration, object labels, keyPoints, summary, noteBullets, formula meanings, and flashcards in ${langLabel}. Keep equations symbolic.`,
        `Use creative spatial layouts: place 3 to 5 clear 3D objects spaced well apart (x in [-3.2, 3.2], y in [-1.8, 2.2], z in [-0.8, 0.8]) so labels never overlap. Prefer realistic composite shapes (earth, sun, satellite, rocket, station, orbit_ring, leaf, atom) whenever matching space/physics/biology, and primitives (cloud, wave, cone, cylinder, capsule, sphere, box) for other concepts! Always use orbit_ring for horizontal orbital paths.`,
        `Connect objects with glowing particle flows showing cause-and-effect motion. Use vibrant readable colors and sleek backdrops (#090D16 for space/astronomy/physics, #EFF6FF, #EEF2FF, #F0FDF4, #FFF7ED).`,
      ].join(' ');

      const interaction = await ai.interactions.create({
        model: 'gemini-helium',
        input: `Create a 4-scene animated 3D video lesson answering this exact question:\n"${cleanPrompt}"${contextText}`,
        system_instruction: systemInstruction,
        generation_config: {
          thinking_level: 'low',
        },
        store: false,
        response_format: {
          type: 'text',
          mime_type: 'application/json',
          schema: VIDEO_LESSON_SCHEMA,
        },
      });

      const rawText = interaction.output_text?.trim();
      if (!rawText) {
        res.status(502).json({ error: 'The video director returned an empty blueprint.' });
        return;
      }

      const parsed = JSON.parse(rawText);
      const updatedDaily = checkDailyQuota(identity, true);
      res.setHeader('X-DailyLimit-Remaining', String(updatedDaily.remaining));
      if (!hasContext) {
        if (videoLessonCache.size >= 40) {
          const oldest = videoLessonCache.keys().next().value;
          if (oldest) videoLessonCache.delete(oldest);
        }
        videoLessonCache.set(cacheKey, parsed);
      }
      res.json(parsed);
    } catch (err: unknown) {
      console.error('/api/generate-lesson-video error:', err);
      const message = err instanceof Error ? err.message : 'Failed to generate video lesson.';
      const status =
        message.includes('429') || message.includes('RESOURCE_EXHAUSTED')
          ? 429
          : message.includes('403') || message.includes('API_KEY_INVALID')
            ? 403
            : 500;
      const safeError =
        status === 429
          ? 'AI quota temporarily reached. Please try again shortly.'
          : status === 403
            ? 'AI service authorization failed.'
            : 'Unable to generate video lesson right now.';
      res.status(status).json({ error: safeError });
    }
  });

  const LIVE_SKETCH_SCHEMA = {
    type: 'object',
    properties: {
      title: { type: 'string', description: 'Short engaging question/topic headline' },
      subjectTag: { type: 'string', description: 'Short category label like প্রশ্ন ও উত্তর or Physics' },
      summary: { type: 'string', description: '1-2 sentence overview' },
      steps: {
        type: 'array',
        description:
          '5 to 6 sequential drawing steps on a 600x440 graph-paper whiteboard. Keep clearPrevious false so each step cumulatively adds labeled parts to the same clean diagram!',
        items: {
          type: 'object',
          properties: {
            id: { type: 'string' },
            stepTitle: { type: 'string', description: 'Short 2-3 word step name shown next to LIVE SKETCH badge' },
            captionBeats: {
              type: 'array',
              description: '2 to 3 clear, natural spoken teacher sentences (what it is -> why/how it happens -> quick takeaway)',
              items: { type: 'string' },
            },
            noteText: { type: 'string' },
            keyConcept: { type: 'string', description: 'Crisp 1-line core principle for this step' },
            detailText: { type: 'string', description: 'Clear structured 2-3 sentence textbook explanation' },
            exampleText: { type: 'string', description: 'Short relatable real-world example (everyday or Bangladesh context)' },
            formula: { type: 'string', description: 'Optional clean symbolic formula' },
            teacherTip: { type: 'string', description: 'Short memorable teacher tip or exam shortcut in conversational tone' },
            clearPrevious: { type: 'boolean' },
            scene3d: {
              type: 'object',
              description: 'Matching interactive 3D Three.js visualization for this exact step',
              properties: {
                id: { type: 'string' },
                title: { type: 'string' },
                narration: { type: 'string' },
                durationSec: { type: 'number' },
                backdropColor: { type: 'string', description: 'Deep space hex #090D16 for astronomy/physics/orbits, or sleek #0F172A, #111827, #F2F0EA, #EFF6FF, #F0FDF4, #FFF7ED' },
                cameraAngle: { type: 'string', description: 'hero | orbit | top | closeup | side' },
                equation: { type: 'string' },
                keyPoints: { type: 'array', items: { type: 'string' } },
                objects: {
                  type: 'array',
                  items: {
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
                      animation: { type: 'string', description: 'none | spin | float | bounce | pulse | rise | orbit | slide | expand' },
                      emissive: { type: 'boolean' },
                      opacity: { type: 'number' },
                    },
                    required: ['id', 'label', 'shape', 'color', 'position', 'scale', 'animation'],
                  },
                },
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
              description:
                '4 to 7 clean, spacious vector strokes per step in 600x440 space. Keep the center diagram clean (x:195..405, y:72..348) and place labels neatly in LEFT column (x:28..162, align:"right") or RIGHT column (x:438..572, align:"left") with thin leader arrows so nothing EVER overlaps or looks messy! MAX 2-3 short labels per step.',
              items: {
                type: 'object',
                properties: {
                  id: { type: 'string' },
                  kind: {
                    type: 'string',
                    description: 'line | arrow | rect | circle | ellipse | polyline | polygon | curve | path | label',
                  },
                  color: {
                    type: 'string',
                    description: 'Semantic hex ink: #1D4ED8 (main frame), #0284C7 (water/sky/orbit), #B45309 (energy/fuel/sun), #DC2626 (force/heat/blood), #9D174D (core/chamber/satellite), #15803D (thrust/earth land/output), #7C3AED (waves/orbit/field), #1E293B (text)',
                  },
                  fill: { type: 'string', description: 'Soft pastel rgba fill like rgba(29,78,216,0.10)' },
                  dashed: { type: 'boolean' },
                  flow: { type: 'boolean', description: 'True to animate moving dashes along orbits, radio waves, currents, or arrows after drawing' },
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
                  points: {
                    type: 'array',
                    items: { type: 'array', items: { type: 'number' } },
                  },
                  d: {
                    type: 'string',
                    description: 'Valid SVG path string (M, L, Q, C, H, V, Z) inside 600x440 for organic shapes like continents, parabolic dish, radio waves, clouds, gears, or flames',
                  },
                  text: { type: 'string' },
                  fontSize: { type: 'number' },
                  align: { type: 'string', description: 'left | center | right' },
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
          properties: {
            expression: { type: 'string' },
            meaning: { type: 'string' },
          },
          required: ['expression', 'meaning'],
        },
      },
      flashcards: {
        type: 'array',
        items: {
          type: 'object',
          properties: {
            front: { type: 'string' },
            back: { type: 'string' },
          },
          required: ['front', 'back'],
        },
      },
    },
    required: ['title', 'subjectTag', 'summary', 'steps', 'noteBullets', 'formulas', 'flashcards'],
  };

  // Shared LRU lesson cache (max 80) — slashes API calls per user for popular topics
  const sketchCache = new Map<string, Record<string, unknown>>();

  app.post('/api/generate-live-sketch', async (req: Request, res: Response) => {
    try {
      const { prompt, language, studyContext } = req.body ?? {};
      const identity = getRateLimitIdentity(req);
      const burst = checkBurstLimit(`sketch:${identity}`, BURST_LIMIT_AI);
      res.setHeader('X-RateLimit-Remaining', String(burst.remaining));
      if (!burst.allowed) {
        res.setHeader('Retry-After', String(burst.retryAfterSec));
        res.status(429).json({
          error:
            language === 'bn'
              ? 'অনেক দ্রুত রিকোয়েস্ট পাঠানো হয়েছে। কয়েক সেকেন্ড পরে আবার চেষ্টা করুন।'
              : 'Too many requests in a minute. Please wait a few seconds.',
        });
        return;
      }

      const cleanPrompt = typeof prompt === 'string' ? prompt.trim().slice(0, 1500) : '';
      if (!cleanPrompt) {
        res.status(400).json({ error: 'Please ask a question to sketch.' });
        return;
      }

      const langKey = language === 'bn' ? 'bn' : 'en';
      const hasContext = typeof studyContext === 'string' && studyContext.trim().length > 0;
      const cacheKey = `${langKey}:${cleanPrompt.toLowerCase().replace(/\s+/g, ' ')}`;
      if (!hasContext && sketchCache.has(cacheKey)) {
        const hit = sketchCache.get(cacheKey)!;
        sketchCache.delete(cacheKey);
        sketchCache.set(cacheKey, hit);
        res.json({ ...hit, cached: true });
        return;
      }

      const daily = checkDailyQuota(identity, false);
      if (!daily.allowed) {
        res.status(429).json({
          error:
            language === 'bn'
              ? `আজকের দৈনিক লিমিট (${DAILY_GEN_LIMIT}টি) পূর্ণ হয়েছে। আগামীকাল আবার নতুন লিমিট চালু হবে।`
              : `Daily limit (${DAILY_GEN_LIMIT}) reached. Your quota resets tomorrow.`,
        });
        return;
      }

      if (!process.env.GEMINI_API_KEY) {
        res.status(503).json({
          error:
            language === 'bn'
              ? 'GEMINI_API_KEY সেট করা নেই। Settings > Secrets প্যানেলে API key যাচাই করুন।'
              : 'GEMINI_API_KEY is not configured. Please check your key in Settings > Secrets.',
        });
        return;
      }

      const langLabel = language === 'bn' ? 'Bengali (বাংলা)' : 'English';
      const contextText =
        typeof studyContext === 'string' && studyContext.trim()
          ? `\n\nStudent notes/context:\n${studyContext.trim().slice(0, 3500)}`
          : '';

      const systemInstruction = [
        `You are RESTART AI — a beloved, crystal-clear Bangladeshi master classroom teacher (like the very best SSC/HSC & university whiteboard teacher) who explains every topic EXACTLY how a great human teacher teaches on a neat board.`,
        `Respond STRICTLY in ${langLabel} for all text (titles, stepTitle, captionBeats, keyConcept, detailText, exampleText, teacherTip, diagram labels, 3D labels, summary, noteBullets, formula meanings, flashcards). Keep math formulas symbolic.`,
        `STRICT ANTI-CLUTTER ("NO HIZBIZI") WHITEBOARD LAYOUT RULES (canvas 600x440):`,
        `- Treat the board as 3 clean columns: LEFT LABEL MARGIN (x:24..160, align:'right'), CENTER ILLUSTRATION (x:200..400, y:74..342), RIGHT LABEL MARGIN (x:440..576, align:'left').`,
        `- Use the FULL width gracefully! Put pointer arrows from margin labels neatly to the part they name. NEVER pile multiple labels on top of the central diagram!`,
        `- MAX 2 labels per step (short: 1-3 words each, fontSize 13-15), separated vertically by AT LEAST 44px across ALL steps so cumulative labels NEVER touch or collide.`,
        `- Planetary/satellite orbits MUST be wide horizontal ovals (r > ry, e.g., cx:300, cy:224, r:165, ry:104) — NEVER tall vertical ovals.`,
        `- If a step adds a formula box, dock it neatly in the bottom-left (x:22, y:358, width:156, height:46) OR bottom-right (x:422, y:358, width:156, height:46) clear of all labels.`,
        `- Use 4 to 7 crisp SVG path/shape strokes per step so diagrams look like a clean printed textbook — elegant, calm, uncluttered, balanced!`,
        `- Set clearPrevious: true ONLY if starting a completely fresh sub-diagram would keep the board cleaner (e.g. step 4 switching to a clean graph/equation view).`,
        `REAL HUMAN TEACHER PEDAGOGY (EXPLAIN LIKE A LIVE TEACHER):`,
        `- Step 1 (সহজ শুরু ও বাস্তব উদাহরণ): Start with a relatable everyday hook ("ভেবে দেখো...", "একটা সহজ উদাহরণ দিই...") and draw ONLY the main central object cleanly.`,
        `- Step 2 (মূল অংশগুলো চিনি): Point out the 2 key parts calmly from left/right margins.`,
        `- Step 3 (আসল ঘটনা কী ঘটে?): Explain step-by-step cause and effect ("প্রথমে এটা হয় → এর ফলে ওটা ঘটে → তখন...").`,
        `- Step 4 (কেন হয়? যুক্তি ও সূত্র): Give the intuition/logic BEFORE introducing the formula so the student truly understands *why*, not just rote memorization!`,
        `- Step 5 (বাস্তব প্রয়োগ ও চটজলদি সারাংশ): Wrap up warmly with a real Bangladesh/everyday example (like বঙ্গবন্ধু-১ স্যাটেলাইট, ঢাকার গরম/বৃষ্টি, ফ্যান, রিকশা, ইত্যাদি) and 1 memorable takeaway line.`,
        `- captionBeats: Write 2 warm, natural, spoken teacher sentences per step ("দেখো তো...", "খেয়াল করো...", "সহজ কথায় মনে রাখো...")—short, clear, easy to read aloud.`,
        `- Always fill keyConcept (1 sharp principle), detailText (2-3 clear step-by-step explanation sentences), exampleText (real relatable example), teacherTip (short exam/memory trick), and formula (when relevant).`,
        `CRITICAL 3D SCENE (scene3d) RULES:`,
        `- Every step MUST include scene3d with 3 to 5 spaced 3D objects (x in [-3..3], y in [-1.5..1.8], z in [-0.8..0.8]) + 1 to 3 animated particle flows showing cause-and-effect.`,
        `- Prefer realistic composite shapes whenever relevant: 'earth' (textured globe with clouds & blue atmosphere), 'sun' (glowing star), 'satellite' (gold foil bus + gridded solar wings + dish), 'rocket' (metallic body + fins + animated flame), 'station' (ground dish tower), 'orbit_ring' (razor-thin glowing horizontal orbit — always use orbit_ring instead of thick torus!), 'leaf' (botanical curved leaf), 'atom' (nucleus + glowing orbitals).`,
        `- Backdrop colors: '#090D16' for space/astronomy/physics/orbits/atoms (renders a rich 3D starfield), '#0F172A' for tech/electricity/dark studio scenes, '#EFF6FF' for water/air, '#F0FDF4' for nature/biology, '#FFF7ED' for warm heat/energy.`,
      ].join(' ');

      const interaction = await ai.interactions.create({
        model: 'gemini-helium',
        input: `Teach and draw a clean, neat, uncluttered, textbook-quality step-by-step whiteboard lesson (like a real Bangladeshi teacher explaining to a student) answering:\n"${cleanPrompt}"${contextText}`,
        system_instruction: systemInstruction,
        generation_config: {
          thinking_level: 'medium',
        },
        store: false,
        response_format: {
          type: 'text',
          mime_type: 'application/json',
          schema: LIVE_SKETCH_SCHEMA,
        },
      });

      const rawText = interaction.output_text?.trim();
      if (!rawText) {
        res.status(502).json({ error: 'Empty whiteboard sketch returned.' });
        return;
      }

      const parsed = JSON.parse(rawText);
      const updatedDaily = checkDailyQuota(identity, true);
      res.setHeader('X-DailyLimit-Remaining', String(updatedDaily.remaining));
      if (!hasContext) {
        if (sketchCache.size >= 80) {
          const oldest = sketchCache.keys().next().value;
          if (oldest) sketchCache.delete(oldest);
        }
        sketchCache.set(cacheKey, parsed);
      }
      res.json(parsed);
    } catch (err: unknown) {
      console.error('/api/generate-live-sketch error:', err);
      const message = err instanceof Error ? err.message : 'Failed to generate live sketch.';
      const status =
        message.includes('429') || message.includes('RESOURCE_EXHAUSTED')
          ? 429
          : message.includes('403') || message.includes('API_KEY_INVALID')
            ? 403
            : 500;
      const safeError =
        status === 429
          ? 'AI quota temporarily reached. Please try again shortly.'
          : status === 403
            ? 'AI service authorization failed.'
            : 'Unable to generate live sketch right now.';
      res.status(status).json({ error: safeError });
    }
  });

  // Single-flight deduplication + daily quota circuit breaker + real Bengali MP3 fallback
  type TtsResult = {
    audioData: string;
    mimeType: string;
    provider: 'gemini' | 'standard';
  };
  const ttsRichCache = new Map<string, TtsResult>();
  const ttsInflight = new Map<string, Promise<TtsResult | null>>();
  let ttsDailyBlockedUntil = 0;

  const splitSpeechChunks = (input: string, maxLen = 170): string[] => {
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
  };

  const fetchStandardTtsMp3 = async (text: string, lang: 'bn' | 'en'): Promise<TtsResult | null> => {
    try {
      const chunks = splitSpeechChunks(text, 170);
      if (chunks.length === 0) return null;
      const buffers: Buffer[] = [];
      for (const chunk of chunks) {
        const controller = new AbortController();
        const timer = setTimeout(() => controller.abort(), 4500);
        try {
          const url = `https://translate.googleapis.com/translate_tts?ie=UTF-8&q=${encodeURIComponent(chunk)}&tl=${lang}&client=tw-ob`;
          const resp = await fetch(url, {
            signal: controller.signal,
            headers: {
              'User-Agent': 'Mozilla/5.0 (compatible; RestartAI/1.0)',
            },
          });
          if (!resp.ok) return null;
          const arr = await resp.arrayBuffer();
          if (arr.byteLength < 256) return null;
          buffers.push(Buffer.from(arr));
        } finally {
          clearTimeout(timer);
        }
      }
      const merged = Buffer.concat(buffers);
      return {
        audioData: merged.toString('base64'),
        mimeType: 'audio/mpeg',
        provider: 'standard',
      };
    } catch {
      return null;
    }
  };

  app.post('/api/tts-speech', async (req: Request, res: Response) => {
    try {
      const identity = getRateLimitIdentity(req);
      const burst = checkBurstLimit(`tts:${identity}`, BURST_LIMIT_TTS);
      if (!burst.allowed) {
        res.setHeader('Retry-After', String(burst.retryAfterSec));
        res.json({
          audioBase64: null,
          mimeType: null,
          provider: 'none',
          geminiQuotaLimited: Date.now() < ttsDailyBlockedUntil,
        });
        return;
      }

      const { text, language } = req.body ?? {};
      const cleanText = typeof text === 'string' ? text.trim().slice(0, 600) : '';
      if (!cleanText) {
        res.status(400).json({ error: 'Text is required for speech synthesis.' });
        return;
      }

      const langKey: 'bn' | 'en' = language === 'bn' ? 'bn' : 'en';
      const langCode = langKey === 'bn' ? 'bn-BD' : 'en-US';
      const cacheKey = `${langCode}:${cleanText}`;
      const cached = ttsRichCache.get(cacheKey);
      if (cached) {
        res.json({
          audioBase64: cached.audioData,
          mimeType: cached.mimeType,
          provider: cached.provider,
          geminiQuotaLimited: Date.now() < ttsDailyBlockedUntil,
          cached: true,
        });
        return;
      }

      const runTts = async (): Promise<TtsResult | null> => {
        // 1. Try Gemini 3.8 TTS first when API key is present and daily quota is not exhausted
        if (process.env.GEMINI_API_KEY && Date.now() >= ttsDailyBlockedUntil) {
          const stylePrompt =
            langKey === 'bn'
              ? 'Warm, friendly, clear Bangladeshi teacher speaking naturally in crisp standard Bengali'
              : 'Warm, engaging, crystal-clear teacher explaining step by step';

          try {
            const geminiPromise = audioAi.interactions.create({
              model: 'gemini-3.8-flash-lite-tts',
              input: [
                {
                  type: 'text',
                  text: cleanText,
                  annotations: [
                    {
                      type: 'speech_metadata',
                      style: stylePrompt,
                    },
                  ],
                },
              ],
              response_format: { type: 'audio' },
              generation_config: {
                speech_config: [
                  {
                    language: langCode,
                    voice: 'Kore',
                  },
                ],
              },
              store: false,
            });

            // Never let Gemini TTS stall longer than 2.8 seconds before fast Bengali MP3 fallback
            const interaction = await Promise.race([
              geminiPromise,
              new Promise<never>((_, reject) =>
                setTimeout(() => reject(new Error('Gemini TTS timeout')), 2800)
              ),
            ]);

            const audioData = interaction.output_audio?.data;
            if (audioData) {
              return {
                audioData,
                mimeType: interaction.output_audio?.mime_type || 'audio/wav',
                provider: 'gemini',
              };
            }
          } catch (gemErr: unknown) {
            const msg = gemErr instanceof Error ? gemErr.message : '';
            if (/per day|daily|limit:\s*10/i.test(msg)) {
              ttsDailyBlockedUntil = Date.now() + 60 * 60 * 1000;
            } else if (/timeout|429|RESOURCE_EXHAUSTED/i.test(msg)) {
              ttsDailyBlockedUntil = Date.now() + 10 * 60 * 1000;
            }
            // Fall through smoothly to standard MP3 Bengali TTS without stalling or returning HTTP 429
          }
        }

        // 2. Reliable real Bengali/English MP3 fallback (instant, natural, zero daily quota stall)
        return fetchStandardTtsMp3(cleanText, langKey);
      };

      let promise = ttsInflight.get(cacheKey);
      if (!promise) {
        promise = runTts().finally(() => {
          ttsInflight.delete(cacheKey);
        });
        ttsInflight.set(cacheKey, promise);
      }

      const result = await promise;
      if (result) {
        if (ttsRichCache.size >= 120) {
          const firstKey = ttsRichCache.keys().next().value;
          if (firstKey) ttsRichCache.delete(firstKey);
        }
        ttsRichCache.set(cacheKey, result);
        res.json({
          audioBase64: result.audioData,
          mimeType: result.mimeType,
          provider: result.provider,
          geminiQuotaLimited: Date.now() < ttsDailyBlockedUntil,
        });
        return;
      }

      // Return 200 gracefully so the client switches to browser speechSynthesis with zero red console errors
      res.json({
        audioBase64: null,
        mimeType: null,
        provider: 'none',
        geminiQuotaLimited: Date.now() < ttsDailyBlockedUntil,
      });
    } catch {
      res.json({
        audioBase64: null,
        mimeType: null,
        provider: 'none',
        geminiQuotaLimited: Date.now() < ttsDailyBlockedUntil,
      });
    }
  });

  if (!isProduction) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.resolve(__dirname, 'dist');
    if (fs.existsSync(distPath)) {
      app.use(express.static(distPath));
      app.get('*', (_req: Request, res: Response) => {
        res.sendFile(path.join(distPath, 'index.html'));
      });
    }
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`RESTART AI server running at http://localhost:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
