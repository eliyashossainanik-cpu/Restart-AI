import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  BookOpen,
  Box,
  ChevronLeft,
  ChevronRight,
  Columns2,
  Download,
  FileText,
  Layers,
  Lightbulb,
  Loader2,
  Moon,
  Pause,
  Play,
  PenTool,
  RotateCcw,
  Sparkles,
  Sun,
  Volume2,
  VolumeX,
} from 'lucide-react';
import type { LiveSketchLesson } from '../types/liveSketch';
import type { Language } from '../types/studio';
import {
  computeStepTimeline,
  formatLessonMarkdown,
  getActiveCaptionBeat,
  getCumulativeStaticStrokes,
  resolveLessonLabelCollisions,
} from '../utils/liveSketchLogic';
import {
  drawGraphPaperBackground,
  drawPenNib,
  drawPrimitive,
  easeOutCubic,
  fitSketchTransform,
  type SketchBoardTheme,
} from '../utils/canvasSketchDraw';
import { DynamicMini3D } from './DynamicMini3D';

type StageViewMode = '2d' | '3d' | 'split';
type InspectorTab = 'concept' | 'scenes' | 'notes';
const SPEED_OPTIONS = [0.75, 1, 1.25, 1.5] as const;

interface LiveSketchWindowProps {
  lesson: LiveSketchLesson;
  language: Language;
  isGenerating: boolean;
  onLanguageChange: (lang: Language) => void;
  onGenerateSample?: (sample: LiveSketchLesson) => void;
  sampleLessons: LiveSketchLesson[];
}

interface CachedAudioClip {
  url: string;
  provider: 'gemini' | 'standard';
  geminiQuotaLimited: boolean;
}

function base64ToObjectUrl(base64: string, mimeType = 'audio/mpeg'): string {
  const binary = atob(base64);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) {
    bytes[i] = binary.charCodeAt(i);
  }
  return URL.createObjectURL(new Blob([bytes], { type: mimeType }));
}

function formatTimecode(ms: number): string {
  const totalSec = Math.max(0, Math.floor(ms / 1000));
  const m = Math.floor(totalSec / 60);
  const s = totalSec % 60;
  return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
}

function buildWaveformHeights(seedText: string, count: number): number[] {
  const out: number[] = [];
  let hash = 2166136261;
  for (let i = 0; i < seedText.length; i++) {
    hash ^= seedText.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }
  for (let i = 0; i < count; i++) {
    hash ^= i * 31 + 17;
    hash = Math.imul(hash, 16777619);
    const v = ((hash >>> 0) % 100) / 100;
    const edge = Math.sin(((i + 0.5) / count) * Math.PI);
    out.push(Math.round(20 + v * 66 * (0.45 + edge * 0.55)));
  }
  return out;
}

function pickBrowserVoice(lang: Language): SpeechSynthesisVoice | null {
  if (typeof window === 'undefined' || !('speechSynthesis' in window)) return null;
  const voices = window.speechSynthesis.getVoices();
  if (!voices.length) return null;
  if (lang === 'bn') {
    return (
      voices.find((v) => v.lang.toLowerCase() === 'bn-bd') ||
      voices.find((v) => v.lang.toLowerCase().startsWith('bn')) ||
      voices.find((v) => /bengali|bangla/i.test(v.name)) ||
      voices.find((v) => v.lang.toLowerCase().startsWith('hi')) ||
      null
    );
  }
  return (
    voices.find((v) => v.lang.toLowerCase().startsWith('en-us')) ||
    voices.find((v) => v.lang.toLowerCase().startsWith('en')) ||
    null
  );
}

export function LiveSketchWindow({
  lesson,
  language,
  isGenerating,
  onLanguageChange,
  onGenerateSample,
  sampleLessons,
}: LiveSketchWindowProps) {
  const safeLesson = useMemo<LiveSketchLesson>(
    () => ({ ...lesson, steps: resolveLessonLabelCollisions(lesson.steps) }),
    [lesson]
  );

  const [stepIndex, setStepIndex] = useState(0);
  const [isPlaying, setIsPlaying] = useState(true);
  const [playbackSpeed, setPlaybackSpeed] = useState<(typeof SPEED_OPTIONS)[number]>(1);
  const [elapsedMs, setElapsedMs] = useState(0);
  const [stepTotalMs, setStepTotalMs] = useState(7000);
  const [clockSec, setClockSec] = useState(0);
  const [stageMode, setStageMode] = useState<StageViewMode>('split');
  const [boardTheme, setBoardTheme] = useState<SketchBoardTheme>('light');
  const [inspectorTab, setInspectorTab] = useState<InspectorTab>('concept');
  const [showCaptions, setShowCaptions] = useState(true);
  const [voiceEnabled, setVoiceEnabled] = useState(true);
  const [voiceStatus, setVoiceStatus] = useState<'idle' | 'loading' | 'speaking' | 'blocked'>('idle');
  const [voiceProvider, setVoiceProvider] = useState<'gemini' | 'standard' | 'browser' | null>(null);
  const [geminiQuotaLimited, setGeminiQuotaLimited] = useState(false);
  const [isExporting, setIsExporting] = useState(false);

  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const audioCacheRef = useRef<Map<string, CachedAudioClip>>(new Map());
  const activeAudioKeyRef = useRef<string>('');
  const pendingFetchRef = useRef<Map<string, Promise<CachedAudioClip | null>>>(new Map());
  const rafRef = useRef<number | null>(null);
  const lastFrameRef = useRef<number | null>(null);
  const recorderRef = useRef<MediaRecorder | null>(null);
  const recordedChunksRef = useRef<Blob[]>([]);
  const playbackSpeedRef = useRef(playbackSpeed);
  playbackSpeedRef.current = playbackSpeed;

  const safeStepIndex = Math.max(0, Math.min(safeLesson.steps.length - 1, stepIndex));
  const currentStep = safeLesson.steps[safeStepIndex];
  const fullStepNarration = useMemo(() => currentStep.captionBeats.join(' '), [currentStep]);

  const stepDurationsMs = useMemo(
    () =>
      safeLesson.steps.map((s) => {
        const tl = computeStepTimeline(s);
        return s.durationSec ? Math.max(tl.totalDrawMs + 900, s.durationSec * 1000) : tl.totalDurationMs;
      }),
    [safeLesson.steps]
  );
  const totalLessonMs = useMemo(() => stepDurationsMs.reduce((acc, d) => acc + d, 0), [stepDurationsMs]);
  const lessonElapsedBeforeStepMs = useMemo(
    () => stepDurationsMs.slice(0, safeStepIndex).reduce((acc, d) => acc + d, 0),
    [stepDurationsMs, safeStepIndex]
  );

  const timeline = useMemo(() => computeStepTimeline(currentStep), [currentStep]);
  const staticStrokes = useMemo(
    () => getCumulativeStaticStrokes(safeLesson, safeStepIndex),
    [safeLesson, safeStepIndex]
  );

  const effectiveDurationMs = Math.max(
    timeline.totalDrawMs + 500,
    stepTotalMs || stepDurationsMs[safeStepIndex] || 7000
  );

  const globalPlayheadRatio = useMemo(() => {
    const curStepProgress = Math.max(0, Math.min(1, elapsedMs / Math.max(1, effectiveDurationMs)));
    const curMs = lessonElapsedBeforeStepMs + curStepProgress * (stepDurationsMs[safeStepIndex] ?? 7000);
    return Math.max(0, Math.min(1, curMs / Math.max(1, totalLessonMs)));
  }, [elapsedMs, effectiveDurationMs, lessonElapsedBeforeStepMs, stepDurationsMs, safeStepIndex, totalLessonMs]);

  const globalCurrentMs = Math.round(globalPlayheadRatio * totalLessonMs);

  const activeCaption = useMemo(() => {
    const ratio = Math.max(0, Math.min(1, elapsedMs / Math.max(1, effectiveDurationMs)));
    return getActiveCaptionBeat(timeline, ratio * timeline.totalDurationMs);
  }, [timeline, elapsedMs, effectiveDurationMs]);

  const stepProgress = useMemo(
    () => Math.max(0, Math.min(1, elapsedMs / Math.max(1, effectiveDurationMs))),
    [elapsedMs, effectiveDurationMs]
  );

  const markdownText = useMemo(() => formatLessonMarkdown(safeLesson), [safeLesson]);
  const waveformBars = useMemo(() => buildWaveformHeights(safeLesson.id + safeLesson.title, 76), [safeLesson.id, safeLesson.title]);

  useEffect(() => {
    if (typeof window === 'undefined' || !('speechSynthesis' in window)) return;
    window.speechSynthesis.getVoices();
    const onVoices = () => window.speechSynthesis.getVoices();
    window.speechSynthesis.onvoiceschanged = onVoices;
    return () => {
      window.speechSynthesis.onvoiceschanged = null;
    };
  }, []);

  useEffect(() => {
    if (audioRef.current) {
      audioRef.current.playbackRate = playbackSpeed;
    }
  }, [playbackSpeed]);

  const fetchTtsClip = useCallback(async (text: string, lang: Language): Promise<CachedAudioClip | null> => {
    const clean = text.trim();
    if (!clean) return null;
    const cacheKey = `${lang}:${clean}`;
    const cached = audioCacheRef.current.get(cacheKey);
    if (cached) return cached;

    const inflight = pendingFetchRef.current.get(cacheKey);
    if (inflight) return inflight;

    const promise = (async () => {
      const controller = new AbortController();
      const timeoutId = window.setTimeout(() => controller.abort(), 6500);
      try {
        const res = await fetch('/api/tts-speech', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          signal: controller.signal,
          body: JSON.stringify({ text: clean, language: lang }),
        });
        if (!res.ok) return null;
        const data = (await res.json()) as {
          audioBase64?: string | null;
          mimeType?: string | null;
          provider?: 'gemini' | 'standard' | 'none';
          geminiQuotaLimited?: boolean;
        };
        if (data.geminiQuotaLimited) setGeminiQuotaLimited(true);
        if (!data.audioBase64) return null;
        const url = base64ToObjectUrl(data.audioBase64, data.mimeType || 'audio/mpeg');
        const clip: CachedAudioClip = {
          url,
          provider: data.provider === 'gemini' ? 'gemini' : 'standard',
          geminiQuotaLimited: Boolean(data.geminiQuotaLimited),
        };
        audioCacheRef.current.set(cacheKey, clip);
        return clip;
      } catch {
        return null;
      } finally {
        window.clearTimeout(timeoutId);
        pendingFetchRef.current.delete(cacheKey);
      }
    })();

    pendingFetchRef.current.set(cacheKey, promise);
    return promise;
  }, []);

  const stopAudio = useCallback(() => {
    if (audioRef.current) {
      audioRef.current.pause();
      audioRef.current.currentTime = 0;
    }
    if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
      window.speechSynthesis.cancel();
    }
    setVoiceStatus('idle');
  }, []);

  useEffect(() => {
    stopAudio();
    activeAudioKeyRef.current = '';
    setStepIndex(0);
    setElapsedMs(0);
    const firstStep = safeLesson.steps[0];
    const firstDur = firstStep?.durationSec
      ? Math.max(computeStepTimeline(firstStep).totalDrawMs + 900, firstStep.durationSec * 1000)
      : computeStepTimeline(firstStep).totalDurationMs;
    setStepTotalMs(firstDur);
    setIsPlaying(true);
    lastFrameRef.current = null;
  }, [safeLesson.id, safeLesson.steps, stopAudio]);

  useEffect(() => {
    const cache = audioCacheRef.current;
    return () => {
      stopAudio();
      cache.forEach((clip) => URL.revokeObjectURL(clip.url));
      cache.clear();
    };
  }, [stopAudio]);

  // Synchronized non-blocking Bengali voiceover
  useEffect(() => {
    if (!voiceEnabled || !isPlaying || isGenerating) {
      if (audioRef.current && !audioRef.current.paused) audioRef.current.pause();
      if (typeof window !== 'undefined' && 'speechSynthesis' in window) window.speechSynthesis.cancel();
      if (!voiceEnabled) setVoiceStatus('idle');
      return;
    }

    const key = `${safeLesson.id}:${safeStepIndex}:${fullStepNarration}`;
    if (activeAudioKeyRef.current === key && audioRef.current?.src && audioRef.current.paused) {
      audioRef.current.playbackRate = playbackSpeedRef.current;
      audioRef.current
        .play()
        .then(() => setVoiceStatus('speaking'))
        .catch(() => setVoiceStatus('blocked'));
      return;
    }

    let cancelled = false;
    activeAudioKeyRef.current = key;
    const baseDur = stepDurationsMs[safeStepIndex] ?? timeline.totalDurationMs;
    setStepTotalMs(baseDur);
    setVoiceStatus('loading');

    const debounceTimer = window.setTimeout(() => {
      void (async () => {
        const clip = await fetchTtsClip(fullStepNarration, safeLesson.language);
        if (cancelled) return;

        if (clip) {
          setVoiceProvider(clip.provider);
          if (!audioRef.current) audioRef.current = new Audio();
          const el = audioRef.current;
          el.src = clip.url;
          el.playbackRate = playbackSpeedRef.current;
          el.onloadedmetadata = () => {
            if (!cancelled && Number.isFinite(el.duration) && el.duration > 0.8) {
              setStepTotalMs(Math.max(timeline.totalDrawMs + 600, Math.round(el.duration * 1000) + 450));
            }
          };
          el.onended = () => {
            if (!cancelled) setVoiceStatus('idle');
          };
          try {
            await el.play();
            if (!cancelled) setVoiceStatus('speaking');
          } catch {
            if (!cancelled) setVoiceStatus('blocked');
          }
          return;
        }

        if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
          try {
            window.speechSynthesis.cancel();
            const u = new SpeechSynthesisUtterance(fullStepNarration);
            u.lang = safeLesson.language === 'bn' ? 'bn-BD' : 'en-US';
            const picked = pickBrowserVoice(safeLesson.language);
            if (picked) u.voice = picked;
            u.rate = Math.max(0.75, Math.min(1.5, playbackSpeedRef.current * 0.96));
            u.onend = () => {
              if (!cancelled) setVoiceStatus('idle');
            };
            u.onerror = () => {
              if (!cancelled) setVoiceStatus('idle');
            };
            window.speechSynthesis.speak(u);
            setVoiceProvider('browser');
            setVoiceStatus('speaking');
          } catch {
            setVoiceStatus('idle');
          }
        } else {
          setVoiceStatus('idle');
        }
      })();
    }, 180);

    return () => {
      cancelled = true;
      window.clearTimeout(debounceTimer);
    };
  }, [
    voiceEnabled,
    isPlaying,
    isGenerating,
    safeLesson.id,
    safeLesson.language,
    safeStepIndex,
    fullStepNarration,
    stepDurationsMs,
    timeline.totalDrawMs,
    timeline.totalDurationMs,
    fetchTtsClip,
  ]);

  // Background prefetch next step narration for instant transitions
  useEffect(() => {
    if (!voiceEnabled || isGenerating) return;
    const nextStep = safeLesson.steps[safeStepIndex + 1];
    if (!nextStep) return;
    const timer = window.setTimeout(() => {
      void fetchTtsClip(nextStep.captionBeats.join(' '), safeLesson.language);
    }, 850);
    return () => window.clearTimeout(timer);
  }, [voiceEnabled, isGenerating, safeLesson.steps, safeLesson.language, safeStepIndex, fetchTtsClip]);

  // ZERO-DEADLOCK auto-advance animation loop
  useEffect(() => {
    if (isGenerating) {
      lastFrameRef.current = null;
      return;
    }

    const tick = (now: number) => {
      if (lastFrameRef.current === null) lastFrameRef.current = now;
      const rawDt = Math.min(80, now - lastFrameRef.current);
      lastFrameRef.current = now;
      const dt = rawDt * playbackSpeedRef.current;

      setClockSec((prev) => prev + rawDt / 1000);

      if (isPlaying) {
        const audio = audioRef.current;
        const audioActive =
          voiceEnabled &&
          audio &&
          !audio.paused &&
          !audio.ended &&
          Number.isFinite(audio.duration) &&
          audio.duration > 0.8 &&
          activeAudioKeyRef.current === `${safeLesson.id}:${safeStepIndex}:${fullStepNarration}`;

        setElapsedMs((prev) => {
          const next = audioActive && audio ? Math.round(audio.currentTime * 1000) : prev + dt;
          if (next >= effectiveDurationMs) {
            if (safeStepIndex < safeLesson.steps.length - 1) {
              activeAudioKeyRef.current = '';
              setStepIndex((s) => Math.min(safeLesson.steps.length - 1, s + 1));
              lastFrameRef.current = null;
              return 0;
            }
            setIsPlaying(false);
            if (recorderRef.current && recorderRef.current.state === 'recording') {
              recorderRef.current.stop();
            }
            return effectiveDurationMs;
          }
          return next;
        });
      }

      rafRef.current = requestAnimationFrame(tick);
    };

    rafRef.current = requestAnimationFrame(tick);
    return () => {
      if (rafRef.current !== null) cancelAnimationFrame(rafRef.current);
      lastFrameRef.current = null;
    };
  }, [
    isPlaying,
    isGenerating,
    voiceEnabled,
    effectiveDurationMs,
    safeStepIndex,
    safeLesson.id,
    safeLesson.steps.length,
    fullStepNarration,
  ]);

  const paintCanvas = useCallback(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const rect = canvas.getBoundingClientRect();
    if (rect.width < 10 || rect.height < 10) return;

    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const targetW = Math.round(rect.width * dpr);
    const targetH = Math.round(rect.height * dpr);
    if (canvas.width !== targetW || canvas.height !== targetH) {
      canvas.width = targetW;
      canvas.height = targetH;
    }

    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    ctx.save();
    ctx.scale(dpr, dpr);

    drawGraphPaperBackground(ctx, rect.width, rect.height, boardTheme);

    const { scale, offsetX, offsetY } = fitSketchTransform(rect.width, rect.height);
    ctx.save();
    ctx.translate(offsetX, offsetY);
    ctx.scale(scale, scale);

    for (const p of staticStrokes) {
      drawPrimitive(ctx, p, 1, clockSec, boardTheme);
    }

    const drawWindowMs = Math.max(timeline.totalDrawMs, effectiveDurationMs * 0.78);
    const drawRatio = drawWindowMs / Math.max(1, timeline.totalDrawMs);

    let activeNib: { p: (typeof timeline.entries)[number]['primitive']; prog: number } | null = null;
    for (const entry of timeline.entries) {
      const scaledStart = entry.startMs * drawRatio;
      const scaledEnd = entry.endMs * drawRatio;
      if (elapsedMs < scaledStart) continue;
      const raw = (elapsedMs - scaledStart) / Math.max(1, scaledEnd - scaledStart);
      const prog = raw >= 1 ? 1 : easeOutCubic(raw);
      drawPrimitive(ctx, entry.primitive, prog, clockSec, boardTheme);
      if (raw > 0 && raw < 1 && entry.primitive.kind !== 'label') {
        activeNib = { p: entry.primitive, prog };
      }
    }

    if (activeNib && isPlaying) {
      drawPenNib(ctx, activeNib.p, activeNib.prog);
    }

    ctx.restore();

    if (isExporting && activeCaption) {
      const boxH = 44;
      const pad = 12;
      ctx.fillStyle = boardTheme === 'dark' ? '#111827' : '#FDF5DC';
      ctx.strokeStyle = boardTheme === 'dark' ? '#38BDF8' : '#E8D9B0';
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.roundRect(pad, rect.height - boxH - pad, rect.width - pad * 2, boxH, 10);
      ctx.fill();
      ctx.stroke();

      ctx.fillStyle = boardTheme === 'dark' ? '#F8FAFC' : '#1E293B';
      ctx.textAlign = 'left';
      ctx.textBaseline = 'middle';
      ctx.font = '600 13px "Hind Siliguri", "Bricolage Grotesque", sans-serif';
      ctx.fillText(activeCaption, pad + 14, rect.height - boxH / 2 - pad, rect.width - pad * 2 - 28);
    }

    ctx.restore();
  }, [
    staticStrokes,
    timeline.entries,
    timeline.totalDrawMs,
    effectiveDurationMs,
    elapsedMs,
    isPlaying,
    isExporting,
    activeCaption,
    clockSec,
    boardTheme,
  ]);

  useEffect(() => {
    if (stageMode !== '3d') paintCanvas();
  }, [paintCanvas, stageMode]);

  useEffect(() => {
    const onResize = () => {
      if (stageMode !== '3d') paintCanvas();
    };
    window.addEventListener('resize', onResize);
    return () => window.removeEventListener('resize', onResize);
  }, [paintCanvas, stageMode]);

  const jumpToStep = useCallback(
    (nextIdx: number, startMs = 0) => {
      stopAudio();
      activeAudioKeyRef.current = '';
      const clamped = Math.max(0, Math.min(safeLesson.steps.length - 1, nextIdx));
      setStepIndex(clamped);
      setElapsedMs(startMs);
      setStepTotalMs(stepDurationsMs[clamped] ?? computeStepTimeline(safeLesson.steps[clamped]).totalDurationMs);
      setIsPlaying(true);
      lastFrameRef.current = null;
    },
    [stopAudio, safeLesson.steps, stepDurationsMs]
  );

  const handleScrubTimeline = (ratio: number) => {
    const targetMs = Math.max(0, Math.min(totalLessonMs, ratio * totalLessonMs));
    let acc = 0;
    for (let i = 0; i < stepDurationsMs.length; i++) {
      const seg = stepDurationsMs[i];
      if (targetMs <= acc + seg || i === stepDurationsMs.length - 1) {
        jumpToStep(i, Math.max(0, targetMs - acc));
        return;
      }
      acc += seg;
    }
  };

  const handleRestart = () => jumpToStep(0, 0);

  const handleTogglePlay = () => {
    if (!isPlaying && safeStepIndex === safeLesson.steps.length - 1 && elapsedMs >= effectiveDurationMs - 60) {
      handleRestart();
      return;
    }
    setIsPlaying((p) => {
      if (p) {
        audioRef.current?.pause();
        if (typeof window !== 'undefined' && 'speechSynthesis' in window) window.speechSynthesis.cancel();
      } else if (voiceEnabled && voiceStatus === 'blocked' && audioRef.current?.src) {
        audioRef.current
          .play()
          .then(() => setVoiceStatus('speaking'))
          .catch(() => {});
      }
      return !p;
    });
  };

  const handleUnblockAudio = () => {
    if (!voiceEnabled) setVoiceEnabled(true);
    if (audioRef.current?.src) {
      audioRef.current
        .play()
        .then(() => setVoiceStatus('speaking'))
        .catch(() => {});
    } else {
      activeAudioKeyRef.current = '';
      setVoiceStatus('loading');
    }
  };

  const handleExportVideo = () => {
    const canvas = canvasRef.current;
    if (!canvas || typeof MediaRecorder === 'undefined' || !('captureStream' in canvas)) return;
    if (isExporting && recorderRef.current) {
      recorderRef.current.stop();
      return;
    }
    try {
      const stream = canvas.captureStream(30);
      const mimeType = MediaRecorder.isTypeSupported('video/webm;codecs=vp9') ? 'video/webm;codecs=vp9' : 'video/webm';
      const recorder = new MediaRecorder(stream, { mimeType });
      recordedChunksRef.current = [];
      recorder.ondataavailable = (e) => {
        if (e.data.size > 0) recordedChunksRef.current.push(e.data);
      };
      recorder.onstop = () => {
        const blob = new Blob(recordedChunksRef.current, { type: 'video/webm' });
        const url = URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url;
        a.download = `${safeLesson.id || 'restart-ai'}.webm`;
        a.click();
        setTimeout(() => URL.revokeObjectURL(url), 4000);
        setIsExporting(false);
      };
      recorderRef.current = recorder;
      setIsExporting(true);
      setStageMode('2d');
      handleRestart();
      recorder.start();
    } catch {
      setIsExporting(false);
    }
  };

  const voiceBadgeLabel = (() => {
    if (!voiceEnabled) return language === 'bn' ? 'কণ্ঠ বন্ধ' : 'Muted';
    if (voiceStatus === 'blocked') return language === 'bn' ? 'ট্যাপ করুন' : 'Tap audio';
    if (voiceStatus === 'loading') return language === 'bn' ? 'লোড হচ্ছে...' : 'Loading...';
    if (voiceProvider === 'gemini') return language === 'bn' ? 'স্টুডিও কণ্ঠ' : 'Studio Voice';
    return language === 'bn' ? 'কণ্ঠ চালু' : 'Voice On';
  })();

  const voiceTitle = geminiQuotaLimited
    ? language === 'bn'
      ? 'Gemini TTS ফ্রি কোটা শেষ — বাংলা MP3 কণ্ঠ চালু আছে (বেশি লিমিটের জন্য Settings > Secrets এ বিলিং-যুক্ত কি ব্যবহার করুন)।'
      : 'Gemini TTS free quota reached — fast MP3 fallback active.'
    : language === 'bn'
      ? 'বাংলা কণ্ঠ চালু/বন্ধ করুন'
      : 'Toggle narration voice';

  return (
    <div className="flex flex-col gap-4">
      {/* Restart Warm Academic Classroom Frame */}
      <div className="restart-brackets overflow-hidden rounded-xl border border-[#D8CEBB] bg-[#FBF8F1] shadow-[0_12px_36px_-22px_rgba(35,31,27,0.22)]">
        {/* Studio Toolbar */}
        <div className="flex flex-wrap items-center justify-between gap-2.5 border-b border-[#D8CEBB] bg-[#F6F1E5] px-4 py-3">
          <div className="flex min-w-0 items-center gap-2.5">
            <span className="inline-flex h-2.5 w-2.5 shrink-0 rounded-full bg-[#A6382C]" aria-hidden="true" />
            <h1 className="truncate font-display text-sm sm:text-base font-bold text-[#231F1B]">
              {safeLesson.title}
            </h1>
            <span className="hidden md:inline-block rounded border border-[#A6382C]/25 bg-[#A6382C]/8 px-2 py-0.5 font-mono text-[10px] font-bold uppercase tracking-wide text-[#A6382C]">
              {safeLesson.subjectTag}
            </span>
          </div>

          {/* 2D / 3D / Split Switcher */}
          <div className="flex items-center rounded-lg border border-[#D8CEBB] bg-[#ECE5D5] p-0.5 text-xs font-semibold">
            {(
              [
                { id: '2d', icon: PenTool, bn: '২ডি বোর্ড', en: '2D' },
                { id: '3d', icon: Box, bn: '৩ডি সিন', en: '3D' },
                { id: 'split', icon: Columns2, bn: 'স্প্লিট', en: 'Split' },
              ] as const
            ).map(({ id, icon: Icon, bn, en }) => {
              const active = stageMode === id;
              return (
                <button
                  key={id}
                  type="button"
                  onClick={() => setStageMode(id)}
                  className={`inline-flex items-center gap-1.5 rounded-md px-2.5 py-1 transition-all whitespace-nowrap ${
                    active
                      ? 'bg-[#231F1B] text-[#FBF8F1] shadow-sm'
                      : 'text-[#63594B] hover:text-[#231F1B]'
                  }`}
                >
                  <Icon className="h-3.5 w-3.5" />
                  <span>{language === 'bn' ? bn : en}</span>
                </button>
              );
            })}
          </div>

          <div className="flex items-center gap-1.5">
            {/* Light Parchment Paper / Dark Blueprint Canvas Toggle */}
            <button
              type="button"
              onClick={() => setBoardTheme((t) => (t === 'light' ? 'dark' : 'light'))}
              title={boardTheme === 'light' ? 'Dark Blueprint Board' : 'Warm Paper Board'}
              aria-label="Toggle 2D board theme"
              className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-[#D8CEBB] bg-[#FBF8F1] text-[#63594B] hover:border-[#A6382C]/50 hover:text-[#A6382C]"
            >
              {boardTheme === 'light' ? <Moon className="h-3.5 w-3.5" /> : <Sun className="h-3.5 w-3.5" />}
            </button>

            <button
              type="button"
              onClick={() => setShowCaptions((v) => !v)}
              className={`rounded-lg px-2 py-1.5 font-mono text-[11px] font-bold transition-colors ${
                showCaptions
                  ? 'border border-[#A6382C]/40 bg-[#A6382C]/10 text-[#A6382C]'
                  : 'border border-[#D8CEBB] bg-[#FBF8F1] text-[#9E9078]'
              }`}
            >
              CC
            </button>

            <button
              type="button"
              title={voiceTitle}
              onClick={() => {
                if (voiceStatus === 'blocked') {
                  handleUnblockAudio();
                  return;
                }
                setVoiceEnabled((v) => {
                  const next = !v;
                  if (!next) stopAudio();
                  else activeAudioKeyRef.current = '';
                  return next;
                });
              }}
              className={`inline-flex items-center gap-1 rounded-lg px-2.5 py-1.5 text-xs font-semibold transition-colors whitespace-nowrap ${
                !voiceEnabled
                  ? 'border border-[#D8CEBB] bg-[#FBF8F1] text-[#9E9078]'
                  : voiceStatus === 'blocked'
                    ? 'bg-[#A6382C] text-[#FBF8F1]'
                    : 'border border-[#2D6E4E]/35 bg-[#E6EFEA] text-[#2D6E4E]'
              }`}
            >
              {voiceEnabled ? <Volume2 className="h-3.5 w-3.5" /> : <VolumeX className="h-3.5 w-3.5" />}
              <span>{voiceBadgeLabel}</span>
            </button>

            <div className="flex items-center rounded-lg border border-[#D8CEBB] bg-[#ECE5D5] p-0.5 font-mono text-[11px] font-bold">
              <button
                type="button"
                onClick={() => onLanguageChange('bn')}
                className={`rounded px-2 py-0.5 transition-colors ${
                  language === 'bn' ? 'bg-[#FBF8F1] text-[#231F1B] shadow-sm' : 'text-[#7A6F5E]'
                }`}
              >
                বাংলা
              </button>
              <button
                type="button"
                onClick={() => onLanguageChange('en')}
                className={`rounded px-2 py-0.5 transition-colors ${
                  language === 'en' ? 'bg-[#FBF8F1] text-[#231F1B] shadow-sm' : 'text-[#7A6F5E]'
                }`}
              >
                EN
              </button>
            </div>
          </div>
        </div>

        {/* 3-Column Layout: Lesson Library Rail (xl) + Main Classroom Stage + Teacher Guide */}
        <div className="grid gap-0 lg:grid-cols-12">
          {onGenerateSample && (
            <aside className="hidden xl:flex xl:col-span-2 flex-col border-r border-[#D8CEBB] bg-[#F3EDE0]/80 p-3">
              <div className="mb-2.5 flex items-center gap-1.5 px-1 font-mono text-[10px] font-bold uppercase tracking-wider text-[#7A6F5E]">
                <Sparkles className="h-3 w-3 text-[#A6382C]" />
                <span>{language === 'bn' ? 'লেসন তালিকা' : 'Lessons'}</span>
              </div>
              <div className="space-y-1.5 overflow-y-auto pr-0.5">
                {sampleLessons.map((s) => {
                  const active = s.id === safeLesson.id;
                  return (
                    <button
                      key={s.id}
                      type="button"
                      onClick={() => onGenerateSample(s)}
                      className={`w-full rounded-lg border p-2.5 text-left transition-all ${
                        active
                          ? 'border-[#A6382C]/45 bg-[#A6382C]/8 text-[#231F1B] shadow-sm border-l-2 border-l-[#A6382C]'
                          : 'border-[#D8CEBB] bg-[#FBF8F1] text-[#4E453B] hover:border-[#C6B9A0] hover:bg-[#FCF9F2]'
                      }`}
                    >
                      <p className="line-clamp-2 text-xs font-semibold leading-snug">{s.question}</p>
                      <p className="mt-1 truncate font-mono text-[10px] text-[#7A6F5E]">{s.subjectTag}</p>
                    </button>
                  );
                })}
              </div>
            </aside>
          )}

          {/* Center Classroom Stage */}
          <div className={`min-w-0 bg-[#F6F1E5]/65 p-4 ${onGenerateSample ? 'lg:col-span-8 xl:col-span-7' : 'lg:col-span-8'} lg:border-r lg:border-[#D8CEBB]`}>
            <div className="mb-2.5 flex items-center justify-between gap-2 text-xs">
              <div className="flex min-w-0 items-center gap-2">
                <span className="rounded bg-[#231F1B] px-2 py-0.5 font-mono text-[10px] font-bold tracking-wider text-[#FBF8F1]">
                  {stageMode === '3d' ? 'LIVE 3D' : stageMode === 'split' ? '2D + 3D' : 'SKETCH'}
                </span>
                <span className="truncate font-semibold text-[#231F1B]">{currentStep.stepTitle}</span>
              </div>
              <span className="shrink-0 rounded border border-[#D8CEBB] bg-[#FBF8F1] px-2.5 py-0.5 font-mono text-[11px] font-semibold text-[#63594B] tabular-nums">
                {language === 'bn'
                  ? `ধাপ ${safeStepIndex + 1} / ${safeLesson.steps.length}`
                  : `STEP ${safeStepIndex + 1} / ${safeLesson.steps.length}`}
              </span>
            </div>

            <div className="relative">
              {stageMode === '2d' && (
                <div className="overflow-hidden rounded-xl border border-[#CFC5B0] bg-[#FDFBF6] shadow-sm">
                  <canvas
                    ref={canvasRef}
                    onClick={voiceStatus === 'blocked' ? handleUnblockAudio : undefined}
                    className="block h-[300px] sm:h-[368px] w-full"
                    aria-label={safeLesson.title}
                  />
                </div>
              )}

              {stageMode === '3d' && (
                currentStep.scene3d ? (
                  <DynamicMini3D scene={currentStep.scene3d} isPlaying={isPlaying} className="h-[300px] sm:h-[368px] rounded-xl border border-[#231F1B]/30 shadow-sm" />
                ) : (
                  <div className="flex h-[300px] sm:h-[368px] items-center justify-center rounded-xl border border-[#D8CEBB] bg-[#ECE5D5] text-sm text-[#7A6F5E]">
                    {language === 'bn' ? 'এই ধাপের ৩ডি সিন নেই।' : 'No 3D scene for this step.'}
                  </div>
                )
              )}

              {stageMode === 'split' && (
                <div className="grid gap-3 md:grid-cols-2">
                  <div className="min-w-0 overflow-hidden rounded-xl border border-[#CFC5B0] bg-[#FDFBF6] shadow-sm">
                    <canvas
                      ref={canvasRef}
                      onClick={voiceStatus === 'blocked' ? handleUnblockAudio : undefined}
                      className="block h-[250px] sm:h-[344px] w-full"
                      aria-label={safeLesson.title}
                    />
                  </div>
                  <div className="min-w-0">
                    {currentStep.scene3d ? (
                      <DynamicMini3D scene={currentStep.scene3d} isPlaying={isPlaying} className="h-[250px] sm:h-[344px] rounded-xl border border-[#231F1B]/30 shadow-sm" />
                    ) : (
                      <div className="flex h-[250px] sm:h-[344px] items-center justify-center rounded-xl border border-[#D8CEBB] bg-[#ECE5D5] px-4 text-center text-xs text-[#7A6F5E]">
                        {language === 'bn' ? 'এই ধাপে ৩ডি ভিউ নেই।' : 'No 3D view attached.'}
                      </div>
                    )}
                  </div>
                </div>
              )}

              {isGenerating && (
                <div className="absolute inset-0 z-10 flex flex-col items-center justify-center gap-3 rounded-xl bg-[#FBF8F1]/92 px-4 text-center backdrop-blur-[2px]">
                  <Loader2 className="h-8 w-8 animate-spin text-[#A6382C]" />
                  <p className="text-sm font-semibold text-[#231F1B]">
                    {language === 'bn'
                      ? 'RESTART AI শিক্ষকের মতো ২ডি চিত্র ও ৩ডি লেসন তৈরি করছে...'
                      : 'RESTART AI is preparing your 2D sketch & 3D classroom lesson...'}
                  </p>
                </div>
              )}
            </div>

            {/* Warm Parchment Gold Subtitle Box */}
            {showCaptions && (
              <div className="mt-3 overflow-hidden rounded-xl border border-[#D4B876] bg-[#F5EACF] shadow-sm">
                <div className="px-4 py-2.5 text-sm font-medium leading-relaxed text-[#231F1B]">
                  {activeCaption}
                </div>
                <div className="h-1 w-full bg-[#E8D8B0]">
                  <div
                    className="h-full bg-[#A6382C] transition-[width] duration-75"
                    style={{ width: `${Math.round(stepProgress * 100)}%` }}
                  />
                </div>
              </div>
            )}
          </div>

          {/* Right Teacher Guide Inspector */}
          <aside className={`flex min-w-0 flex-col bg-[#FBF8F1] p-3.5 ${onGenerateSample ? 'lg:col-span-4 xl:col-span-3' : 'lg:col-span-4'}`}>
            <div className="flex items-center gap-1 rounded-lg border border-[#D8CEBB] bg-[#ECE5D5] p-0.5 text-xs font-semibold">
              {(
                [
                  { id: 'concept', icon: BookOpen, bn: 'বিস্তারিত', en: 'Details' },
                  { id: 'scenes', icon: Layers, bn: 'অধ্যায়', en: 'Scenes' },
                  { id: 'notes', icon: FileText, bn: 'নোট', en: 'Notes' },
                ] as const
              ).map(({ id, icon: Icon, bn, en }) => {
                const active = inspectorTab === id;
                return (
                  <button
                    key={id}
                    type="button"
                    onClick={() => setInspectorTab(id)}
                    className={`inline-flex flex-1 items-center justify-center gap-1 rounded-md px-2 py-1.5 transition-all whitespace-nowrap ${
                      active
                        ? 'bg-[#FBF8F1] text-[#A6382C] shadow-sm'
                        : 'text-[#63594B] hover:text-[#231F1B]'
                    }`}
                  >
                    <Icon className="h-3.5 w-3.5" />
                    <span>{language === 'bn' ? bn : en}</span>
                  </button>
                );
              })}
            </div>

            <div className="mt-3 max-h-[410px] flex-1 space-y-2.5 overflow-y-auto pr-0.5">
              {inspectorTab === 'concept' && (
                <>
                  {currentStep.keyConcept && (
                    <div className="rounded-xl border border-[#A6382C]/30 bg-[#A6382C]/6 p-3">
                      <p className="font-mono text-[10px] font-bold uppercase tracking-wider text-[#A6382C]">
                        {language === 'bn' ? 'মূল ধারণা' : 'KEY CONCEPT'}
                      </p>
                      <p className="mt-0.5 text-sm font-semibold leading-snug text-[#231F1B]">
                        {currentStep.keyConcept}
                      </p>
                    </div>
                  )}

                  <div className="rounded-xl border border-[#D8CEBB] bg-[#F6F1E5] p-3">
                    <p className="font-mono text-[10px] font-bold uppercase tracking-wider text-[#7A6F5E]">
                      {language === 'bn' ? 'শিক্ষকের ব্যাখ্যা' : 'TEACHER EXPLANATION'}
                    </p>
                    <p className="mt-1 text-[13px] leading-relaxed text-[#383129]">
                      {currentStep.detailText || currentStep.noteText || fullStepNarration}
                    </p>
                  </div>

                  {currentStep.formula && (
                    <div className="rounded-xl border border-[#C6B9A0] bg-[#ECE5D5] px-3 py-2.5 text-center font-mono text-sm font-bold text-[#231F1B]">
                      {currentStep.formula}
                    </div>
                  )}

                  {currentStep.exampleText && (
                    <div className="rounded-xl border border-[#2D6E4E]/30 bg-[#E6EFEA]/70 p-3">
                      <p className="font-mono text-[10px] font-bold uppercase tracking-wider text-[#2D6E4E]">
                        {language === 'bn' ? 'বাস্তব উদাহরণ' : 'REAL EXAMPLE'}
                      </p>
                      <p className="mt-0.5 text-[13px] leading-relaxed text-[#253B30]">
                        {currentStep.exampleText}
                      </p>
                    </div>
                  )}

                  {currentStep.teacherTip && (
                    <div className="flex items-start gap-2.5 rounded-xl border border-[#D4B876] bg-[#F5EACF] p-3">
                      <Lightbulb className="mt-0.5 h-4 w-4 shrink-0 text-[#9B6D16]" />
                      <div className="min-w-0">
                        <p className="font-mono text-[10px] font-bold uppercase tracking-wider text-[#8C6112]">
                          {language === 'bn' ? 'মনে রাখার টিপস' : 'TEACHER TIP'}
                        </p>
                        <p className="mt-0.5 text-[13px] leading-relaxed text-[#3D2E10]">
                          {currentStep.teacherTip}
                        </p>
                      </div>
                    </div>
                  )}
                </>
              )}

              {inspectorTab === 'scenes' && (
                <div className="space-y-1.5">
                  {safeLesson.steps.map((s, idx) => {
                    const active = idx === safeStepIndex;
                    return (
                      <button
                        key={s.id}
                        type="button"
                        onClick={() => jumpToStep(idx, 0)}
                        className={`flex w-full items-center justify-between gap-2 rounded-lg border p-2.5 text-left transition-all ${
                          active
                            ? 'border-[#A6382C]/45 bg-[#A6382C]/8 border-l-2 border-l-[#A6382C] shadow-sm'
                            : 'border-[#D8CEBB] bg-[#F6F1E5] hover:border-[#C6B9A0]'
                        }`}
                      >
                        <div className="flex min-w-0 items-center gap-2.5">
                          <span
                            className={`flex h-6 w-6 shrink-0 items-center justify-center rounded font-mono text-[11px] font-bold ${
                              active ? 'bg-[#231F1B] text-[#FBF8F1]' : 'bg-[#ECE5D5] text-[#63594B]'
                            }`}
                          >
                            {idx + 1}
                          </span>
                          <div className="min-w-0">
                            <p className="truncate text-xs font-semibold text-[#231F1B]">{s.stepTitle}</p>
                            <p className="truncate text-[11px] text-[#7A6F5E]">
                              {s.scene3d ? '2D + 3D' : '2D'} · {s.captionBeats[0]}
                            </p>
                          </div>
                        </div>
                        <span className="shrink-0 font-mono text-[10px] text-[#7A6F5E] tabular-nums">
                          {formatTimecode(stepDurationsMs[idx] ?? 7000)}
                        </span>
                      </button>
                    );
                  })}
                </div>
              )}

              {inspectorTab === 'notes' && (
                <div className="space-y-3 rounded-xl border border-[#D8CEBB] bg-[#F6F1E5] p-3 text-xs leading-relaxed text-[#383129]">
                  <pre className="whitespace-pre-wrap font-sans text-xs leading-relaxed text-[#383129]">
                    {markdownText}
                  </pre>
                  {safeLesson.flashcards.length > 0 && (
                    <div className="border-t border-[#D8CEBB] pt-2.5">
                      <p className="mb-1.5 font-mono text-[10px] font-bold uppercase tracking-wider text-[#A6382C]">
                        {language === 'bn' ? 'দ্রুত ফ্ল্যাশকার্ড' : 'FLASHCARDS'}
                      </p>
                      <div className="space-y-1.5">
                        {safeLesson.flashcards.map((fc, i) => (
                          <div key={i} className="rounded-lg border border-[#D8CEBB] bg-[#FBF8F1] p-2.5">
                            <p className="font-semibold text-[#231F1B]">{fc.front}</p>
                            <p className="mt-0.5 text-[#63594B]">{fc.back}</p>
                          </div>
                        ))}
                      </div>
                    </div>
                  )}
                </div>
              )}
            </div>
          </aside>
        </div>

        {/* Bottom Multi-Track Playback Timeline — Restart Espresso + Terracotta */}
        <div className="border-t border-[#D8CEBB] bg-[#F3EDE0] px-4 py-3">
          <div className="flex flex-wrap items-center justify-between gap-2.5">
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                disabled={safeStepIndex === 0}
                onClick={() => jumpToStep(safeStepIndex - 1)}
                aria-label="Previous step"
                className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-[#C6B9A0] bg-[#FBF8F1] text-[#4E453B] hover:border-[#A6382C] disabled:opacity-35"
              >
                <ChevronLeft className="h-4 w-4" />
              </button>

              <button
                type="button"
                onClick={handleTogglePlay}
                className="inline-flex items-center gap-1.5 rounded-lg border border-[#A6382C]/70 bg-[#231F1B] px-4 py-1.5 font-mono text-xs font-semibold text-[#FBF8F1] hover:bg-[#3A332C] whitespace-nowrap shadow-sm"
              >
                {isPlaying ? <Pause className="h-3.5 w-3.5 text-[#F5C77E]" /> : <Play className="h-3.5 w-3.5 text-[#F5C77E]" />}
                <span>{isPlaying ? (language === 'bn' ? 'থামাই' : 'PAUSE') : language === 'bn' ? 'চালান' : 'PLAY'}</span>
              </button>

              <button
                type="button"
                disabled={safeStepIndex >= safeLesson.steps.length - 1}
                onClick={() => jumpToStep(safeStepIndex + 1)}
                aria-label="Next step"
                className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-[#C6B9A0] bg-[#FBF8F1] text-[#4E453B] hover:border-[#A6382C] disabled:opacity-35"
              >
                <ChevronRight className="h-4 w-4" />
              </button>

              <span className="ml-2 font-mono text-xs font-bold text-[#A6382C] tabular-nums">
                {formatTimecode(globalCurrentMs)} <span className="text-[#8E8372]">/ {formatTimecode(totalLessonMs)}</span>
              </span>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <div className="flex items-center rounded-lg border border-[#D8CEBB] bg-[#FBF8F1] p-0.5 font-mono text-[11px] font-semibold">
                {SPEED_OPTIONS.map((spd) => (
                  <button
                    key={spd}
                    type="button"
                    onClick={() => setPlaybackSpeed(spd)}
                    className={`rounded px-2 py-0.5 transition-colors ${
                      playbackSpeed === spd ? 'bg-[#A6382C] text-[#FBF8F1]' : 'text-[#63594B] hover:text-[#231F1B]'
                    }`}
                  >
                    {spd}x
                  </button>
                ))}
              </div>

              <button
                type="button"
                onClick={handleExportVideo}
                className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 font-mono text-[11px] font-semibold transition-colors whitespace-nowrap ${
                  isExporting
                    ? 'bg-[#A6382C] text-[#FBF8F1]'
                    : 'border border-[#C6B9A0] bg-[#FBF8F1] text-[#4E453B] hover:border-[#A6382C] hover:text-[#A6382C]'
                }`}
              >
                <Download className="h-3.5 w-3.5" />
                <span className="hidden sm:inline">
                  {isExporting ? (language === 'bn' ? 'রেকর্ডিং...' : 'SAVING...') : language === 'bn' ? 'ভিডিও সেভ' : 'EXPORT'}
                </span>
              </button>

              <button
                type="button"
                onClick={handleRestart}
                title={language === 'bn' ? 'শুরু থেকে' : 'Restart'}
                className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-[#C6B9A0] bg-[#FBF8F1] text-[#4E453B] hover:border-[#A6382C] hover:text-[#A6382C]"
              >
                <RotateCcw className="h-3.5 w-3.5" />
              </button>
            </div>
          </div>

          {/* Multi-track Scrubber */}
          <div className="mt-2.5 overflow-x-auto pb-0.5">
            <div className="min-w-[460px] space-y-1.5 rounded-lg border border-[#D8CEBB] bg-[#FBF8F1] p-2">
              <div className="flex items-center gap-2">
                <span className="w-11 shrink-0 font-mono text-[10px] font-bold text-[#8E8372]">2D/3D</span>
                <div className="flex flex-1 gap-1">
                  {safeLesson.steps.map((s, idx) => {
                    const flexGrow = Math.max(1, stepDurationsMs[idx] ?? 7000);
                    const active = idx === safeStepIndex;
                    return (
                      <button
                        key={s.id}
                        type="button"
                        onClick={() => jumpToStep(idx, 0)}
                        style={{ flexGrow }}
                        className={`min-w-0 truncate rounded border px-2 py-1 text-left text-[11px] font-semibold transition-colors ${
                          active
                            ? 'border-[#A6382C] bg-[#A6382C]/10 text-[#882C22]'
                            : 'border-[#D8CEBB] bg-[#F6F1E5] text-[#63594B] hover:border-[#C6B9A0] hover:text-[#231F1B]'
                        }`}
                      >
                        {idx + 1}. {s.stepTitle}
                      </button>
                    );
                  })}
                </div>
              </div>

              <div className="flex items-center gap-2">
                <span className="w-11 shrink-0 font-mono text-[10px] font-bold text-[#8E8372]">
                  {language === 'bn' ? 'ভয়েস' : 'AUDIO'}
                </span>
                <button
                  type="button"
                  aria-label="Scrub timeline"
                  onClick={(e) => {
                    const rect = e.currentTarget.getBoundingClientRect();
                    if (rect.width > 0) handleScrubTimeline((e.clientX - rect.left) / rect.width);
                  }}
                  className="relative flex h-6 flex-1 items-center gap-[2px] overflow-hidden rounded border border-[#D8CEBB] bg-[#F6F1E5] px-1"
                >
                  {waveformBars.map((h, i) => {
                    const played = (i + 0.5) / waveformBars.length <= globalPlayheadRatio;
                    return (
                      <span
                        key={i}
                        className="flex-1 rounded-full transition-colors"
                        style={{
                          height: `${h}%`,
                          backgroundColor: played ? '#A6382C' : '#CFC5B0',
                        }}
                      />
                    );
                  })}
                  <span
                    className="pointer-events-none absolute top-0 bottom-0 w-0.5 bg-[#231F1B]"
                    style={{ left: `${globalPlayheadRatio * 100}%` }}
                  />
                </button>
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* Tablet / Mobile Lesson Switcher */}
      {onGenerateSample && (
        <div className="flex xl:hidden flex-wrap items-center justify-center gap-2">
          {sampleLessons.map((s) => {
            const active = s.id === safeLesson.id;
            return (
              <button
                key={s.id}
                type="button"
                onClick={() => onGenerateSample(s)}
                className={`rounded-full border px-3 py-1.5 text-xs font-semibold transition-colors whitespace-nowrap ${
                  active
                    ? 'border-[#231F1B] bg-[#231F1B] text-[#FBF8F1]'
                    : 'border-[#D8CEBB] bg-[#FBF8F1] text-[#63594B] hover:border-[#A6382C]/50 hover:text-[#A6382C]'
                }`}
              >
                {s.question}
              </button>
            );
          })}
        </div>
      )}
    </div>
  );
}
