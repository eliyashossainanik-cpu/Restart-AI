import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowLeft,
  ArrowRight,
  BookOpen,
  Box,
  Check,
  ChevronRight,
  Flame,
  LayoutDashboard,
  LogIn,
  LogOut,
  Megaphone,
  Menu,
  MessageSquare,
  Mic,
  PenTool,
  Play,
  Shield,
  Sparkles,
  Volume2,
  X,
} from 'lucide-react';
import { getLessonById, LESSONS } from './data/lessons';
import type {
  BoardCommand,
  CameraPreset,
  ChatMessage,
  CustomSavedNote,
  Language,
  ModelId,
  TutorResponsePayload,
  WorkspaceTab,
} from './types/studio';
import { parseVoiceCommand } from './utils/lessonLogic';
import { ThreeDStage } from './components/ThreeDStage';
import { WhiteboardCanvas } from './components/WhiteboardCanvas';
import { NotesQuizPanel } from './components/NotesQuizPanel';
import { TutorDrawer } from './components/TutorDrawer';
import { LiveSketchWindow } from './components/LiveSketchWindow';
import { StudentDashboard } from './components/StudentDashboard';
import { AdminDashboard } from './components/AdminDashboard';
import { OfflineBanner, PWAInstallButton } from './components/PWAInstallButton';
import { SiteFooter } from './components/SiteFooter';
import { ErrorBoundary } from './components/ErrorBoundary';
import { AuthProvider, useAuth } from './contexts/AuthContext';
import { SAMPLE_LIVE_SKETCHES } from './data/sampleSketches';
import type { LiveSketchLesson } from './types/liveSketch';
import { sanitizeLiveSketchLesson } from './utils/liveSketchLogic';

const NOTES_STORAGE_KEY = 'restart_ai_saved_notes_v1';
const LESSON_HISTORY_KEY = 'restart_ai_lesson_cache_v1';
const LOGO_PATH = '/assets/aistudio/photo_2026-07-19_01-35-00_8d4fdb9b.jpg';

interface SpeechRecognitionAlternativeLike {
  transcript: string;
}
interface SpeechRecognitionResultLike {
  0: SpeechRecognitionAlternativeLike;
  isFinal?: boolean;
}
interface SpeechRecognitionEventLike {
  resultIndex?: number;
  results: ArrayLike<SpeechRecognitionResultLike>;
}
interface SpeechRecognitionLike {
  lang: string;
  continuous: boolean;
  interimResults: boolean;
  maxAlternatives: number;
  start: () => void;
  stop: () => void;
  onresult: ((event: SpeechRecognitionEventLike) => void) | null;
  onerror: ((event?: { error?: string }) => void) | null;
  onend: (() => void) | null;
}
type SpeechRecognitionConstructor = new () => SpeechRecognitionLike;

function getSpeechConstructor(): SpeechRecognitionConstructor | null {
  if (typeof window === 'undefined') return null;
  const w = window as unknown as {
    SpeechRecognition?: SpeechRecognitionConstructor;
    webkitSpeechRecognition?: SpeechRecognitionConstructor;
  };
  return w.SpeechRecognition || w.webkitSpeechRecognition || null;
}

function RestartAppShell() {
  const {
    user,
    profile,
    isAdmin,
    signingIn,
    settings,
    effectiveDailyUsed,
    effectiveDailyLimit,
    signInWithGoogle,
    logout,
    consumeQuotaAndLog,
    saveLessonMeta,
    getIdToken,
  } = useAuth();

  const [language, setLanguage] = useState<Language>('bn');
  const [activeTab, setActiveTab] = useState<WorkspaceTab>('video');
  const [sketchLesson, setSketchLesson] = useState<LiveSketchLesson>(SAMPLE_LIVE_SKETCHES[0]);
  const [savedLessons, setSavedLessons] = useState<LiveSketchLesson[]>(() => {
    try {
      const raw = localStorage.getItem(LESSON_HISTORY_KEY);
      if (raw) {
        const parsed = JSON.parse(raw) as LiveSketchLesson[];
        if (Array.isArray(parsed)) return parsed.slice(0, 24);
      }
    } catch {
      // ignore
    }
    return [];
  });
  const [isGeneratingSketch, setIsGeneratingSketch] = useState(false);
  const [modelId, setModelId] = useState<ModelId>('solar_system');
  const [stepIndex, setStepIndex] = useState(0);
  const [explodeAmount, setExplodeAmount] = useState(0);
  const [cameraPreset, setCameraPreset] = useState<CameraPreset>('default');
  const [selectedPartId, setSelectedPartId] = useState<string | null>(null);

  const [customBoardCommands, setCustomBoardCommands] = useState<BoardCommand[] | null>(null);
  const [boardTriggerSeed, setBoardTriggerSeed] = useState(0);

  const [savedNotes, setSavedNotes] = useState<CustomSavedNote[]>(() => {
    try {
      const raw = localStorage.getItem(NOTES_STORAGE_KEY);
      if (raw) return JSON.parse(raw) as CustomSavedNote[];
    } catch {
      // ignore
    }
    return [];
  });

  const [aiNoteBullets, setAiNoteBullets] = useState<string[]>([]);
  const [aiFormulas, setAiFormulas] = useState<{ expression: string; meaning: string }[]>([]);
  const [aiFlashcards, setAiFlashcards] = useState<{ front: string; back: string }[]>([]);

  const [tutorOpen, setTutorOpen] = useState(false);
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [isThinking, setIsThinking] = useState(false);
  const [tutorError, setTutorError] = useState<string | null>(null);
  const [studyContext, setStudyContext] = useState('');
  const [speechEnabled, setSpeechEnabled] = useState(false);

  const [isListening, setIsListening] = useState(false);
  const [voiceDraft, setVoiceDraft] = useState('');
  const [quickInput, setQuickInput] = useState('');
  const [inlineFeedback, setInlineFeedback] = useState<string | null>(null);
  const [accountMenuOpen, setAccountMenuOpen] = useState(false);
  const [mobileNavOpen, setMobileNavOpen] = useState(false);
  const [clockNow, setClockNow] = useState(() => new Date());

  useEffect(() => {
    const id = window.setInterval(() => setClockNow(new Date()), 1000);
    return () => window.clearInterval(id);
  }, []);

  const recognitionRef = useRef<SpeechRecognitionLike | null>(null);
  const listeningActiveRef = useRef(false);
  const voiceFinalRef = useRef('');
  const voiceDraftRef = useRef('');
  const voiceSupported = useMemo(() => Boolean(getSpeechConstructor()), []);
  const lesson = useMemo(() => getLessonById(modelId), [modelId]);
  const currentStep = lesson.steps[Math.min(stepIndex, lesson.steps.length - 1)];

  const allLibraryLessons = useMemo(() => {
    const ids = new Set(SAMPLE_LIVE_SKETCHES.map((s) => s.id));
    return [...savedLessons.filter((l) => !ids.has(l.id)), ...SAMPLE_LIVE_SKETCHES];
  }, [savedLessons]);

  const activeBoardCommands = useMemo(() => {
    const base = customBoardCommands ?? lesson.boardCommands[language];
    return boardTriggerSeed >= 0 ? [...base] : base;
  }, [customBoardCommands, lesson, language, boardTriggerSeed]);

  useEffect(() => {
    try {
      localStorage.setItem(NOTES_STORAGE_KEY, JSON.stringify(savedNotes));
    } catch {
      // ignore
    }
  }, [savedNotes]);

  useEffect(() => {
    try {
      localStorage.setItem(LESSON_HISTORY_KEY, JSON.stringify(savedLessons.slice(0, 24)));
    } catch {
      // ignore
    }
  }, [savedLessons]);

  const speakText = useCallback(
    (text: string) => {
      if (!speechEnabled || typeof window === 'undefined' || !('speechSynthesis' in window)) return;
      try {
        window.speechSynthesis.cancel();
        const utterance = new SpeechSynthesisUtterance(text);
        utterance.lang = language === 'bn' ? 'bn-BD' : 'en-US';
        utterance.rate = 0.98;
        window.speechSynthesis.speak(utterance);
      } catch {
        // ignore
      }
    },
    [language, speechEnabled]
  );

  const selectLesson = useCallback((nextId: ModelId) => {
    const nextLesson = getLessonById(nextId);
    setModelId(nextId);
    setStepIndex(0);
    setExplodeAmount(nextLesson.steps[0]?.explodeTarget ?? 0);
    setCameraPreset(nextLesson.steps[0]?.cameraPreset ?? 'default');
    setSelectedPartId(nextLesson.steps[0]?.highlightPartId ?? null);
    setCustomBoardCommands(null);
    setAiNoteBullets([]);
    setAiFormulas([]);
    setAiFlashcards([]);
    setInlineFeedback(null);
  }, []);

  const goToStep = useCallback(
    (index: number) => {
      const clamped = Math.max(0, Math.min(lesson.steps.length - 1, index));
      const target = lesson.steps[clamped];
      setStepIndex(clamped);
      setExplodeAmount(target.explodeTarget);
      setCameraPreset(target.cameraPreset);
      setSelectedPartId(target.highlightPartId ?? null);
    },
    [lesson]
  );

  const buildAuthHeaders = useCallback(async () => {
    const token = await getIdToken();
    const headers: Record<string, string> = { 'Content-Type': 'application/json' };
    if (token) headers.Authorization = `Bearer ${token}`;
    return headers;
  }, [getIdToken]);

  const callTutorApi = useCallback(
    async (promptText: string, boardImage?: string) => {
      const check = await consumeQuotaAndLog('tutor_chat', promptText, false);
      if (!check.allowed) {
        setInlineFeedback(check.reason || 'Daily limit reached.');
        return;
      }

      setIsThinking(true);
      setTutorError(null);
      setInlineFeedback(null);

      const timeLabel = new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
      setMessages((prev) => [
        ...prev,
        { id: `u-${Date.now()}`, role: 'user', text: promptText, timestamp: timeLabel },
      ]);

      try {
        const headers = await buildAuthHeaders();
        const res = await fetch('/api/teach', {
          method: 'POST',
          headers,
          body: JSON.stringify({
            prompt: promptText,
            language,
            activeModel: modelId,
            studyContext,
            boardImage,
          }),
        });
        const data = (await res.json()) as TutorResponsePayload & { error?: string };
        if (!res.ok) {
          throw new Error(data.error || 'Could not reach RESTART AI Tutor.');
        }

        if (data.suggestedModel && data.suggestedModel !== modelId) {
          setModelId(data.suggestedModel);
          setStepIndex(0);
        }
        if (typeof data.explodeAmount === 'number') setExplodeAmount(data.explodeAmount);
        if (data.cameraPreset) setCameraPreset(data.cameraPreset);
        if (data.switchView) setActiveTab(data.switchView);
        if (data.boardCommands?.length > 0) {
          setCustomBoardCommands(data.boardCommands);
          setBoardTriggerSeed((s) => s + 1);
        }
        if (data.noteBullets?.length > 0) setAiNoteBullets(data.noteBullets);
        if (data.formulas?.length > 0) setAiFormulas(data.formulas);
        if (data.flashcards?.length > 0) setAiFlashcards(data.flashcards);

        const replyTime = new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
        setMessages((prev) => [
          ...prev,
          {
            id: `a-${Date.now()}`,
            role: 'assistant',
            text: data.reply,
            modelId: data.suggestedModel,
            timestamp: replyTime,
          },
        ]);
        speakText(data.reply);
      } catch (err: unknown) {
        const message = err instanceof Error ? err.message : 'Something went wrong.';
        setTutorError(message);
        setInlineFeedback(message);
        setTutorOpen(true);
      } finally {
        setIsThinking(false);
      }
    },
    [language, modelId, studyContext, speakText, buildAuthHeaders, consumeQuotaAndLog]
  );

  const generateLiveSketch = useCallback(
    async (promptText: string) => {
      const clean = promptText.trim();
      if (!clean) return;

      // Local cache hit = instant playback & ZERO quota cost!
      const normalized = clean.toLowerCase();
      const cachedLocal = allLibraryLessons.find(
        (l) => l.language === language && l.question.trim().toLowerCase() === normalized
      );
      if (cachedLocal) {
        setSketchLesson(cachedLocal);
        setActiveTab('video');
        setInlineFeedback(null);
        void consumeQuotaAndLog('live_sketch', clean, true);
        return;
      }

      if (settings.maintenanceMode && !isAdmin) {
        setInlineFeedback(
          language === 'bn'
            ? 'প্ল্যাটফর্মে আপডেট চলছে—অনুগ্রহ করে কিছুক্ষণ পর চেষ্টা করুন।'
            : 'Maintenance is currently in progress. Please try again shortly.'
        );
        return;
      }

      setIsGeneratingSketch(true);
      setTutorError(null);
      setInlineFeedback(null);
      setActiveTab('video');

      try {
        const headers = await buildAuthHeaders();
        const res = await fetch('/api/generate-live-sketch', {
          method: 'POST',
          headers,
          body: JSON.stringify({
            prompt: clean,
            language,
            studyContext,
          }),
        });
        const data = await res.json();
        if (!res.ok) {
          throw new Error(data.error || 'Could not generate lesson.');
        }

        const isCacheHit = Boolean(data.cached);
        const quotaRes = await consumeQuotaAndLog('live_sketch', clean, isCacheHit);
        if (!quotaRes.allowed) {
          setInlineFeedback(quotaRes.reason || 'Daily limit reached.');
        }

        const sanitized = sanitizeLiveSketchLesson(data, clean, language);
        setSketchLesson(sanitized);
        setSavedLessons((prev) =>
          [sanitized, ...prev.filter((item) => item.question.toLowerCase() !== normalized)].slice(0, 24)
        );
        void saveLessonMeta({
          id: sanitized.id,
          title: sanitized.title || clean,
          subjectTag: sanitized.subjectTag || 'General',
          language,
          summary: sanitized.summary || '',
          stepCount: sanitized.steps.length,
        });
        if (sanitized.noteBullets.length > 0) setAiNoteBullets(sanitized.noteBullets);
        if (sanitized.formulas.length > 0) setAiFormulas(sanitized.formulas);
        if (sanitized.flashcards.length > 0) setAiFlashcards(sanitized.flashcards);
      } catch (err: unknown) {
        const message = err instanceof Error ? err.message : 'Failed to generate lesson.';
        setTutorError(message);
        setInlineFeedback(message);
      } finally {
        setIsGeneratingSketch(false);
      }
    },
    [
      language,
      studyContext,
      allLibraryLessons,
      settings.maintenanceMode,
      isAdmin,
      buildAuthHeaders,
      consumeQuotaAndLog,
      saveLessonMeta,
    ]
  );

  const handleUserCommand = useCallback(
    (rawText: string) => {
      const clean = rawText.trim();
      if (!clean) return;
      const intent = parseVoiceCommand(clean);

      if (intent.kind === 'set_language' && intent.language) {
        setLanguage(intent.language);
        return;
      }
      if (intent.kind === 'step_next') {
        goToStep(stepIndex + 1);
        return;
      }
      if (intent.kind === 'step_prev') {
        goToStep(stepIndex - 1);
        return;
      }
      if (intent.kind === 'explode') {
        setExplodeAmount(1);
        return;
      }
      if (intent.kind === 'assemble') {
        setExplodeAmount(0);
        setCameraPreset('default');
        return;
      }
      if (intent.kind === 'set_view' && intent.view) {
        setActiveTab(intent.view);
        return;
      }
      if (intent.kind === 'switch_model' && intent.modelId) {
        selectLesson(intent.modelId);
        setActiveTab('studio');
        return;
      }

      void generateLiveSketch(clean);
    },
    [goToStep, stepIndex, selectLesson, generateLiveSketch]
  );

  const finishListeningAndSubmit = useCallback(() => {
    listeningActiveRef.current = false;
    try {
      recognitionRef.current?.stop();
    } catch {
      // ignore
    }
    setIsListening(false);
    const fullText = voiceDraftRef.current.trim();
    voiceFinalRef.current = '';
    voiceDraftRef.current = '';
    setVoiceDraft('');
    if (fullText) {
      setQuickInput('');
      handleUserCommand(fullText);
    }
  }, [handleUserCommand]);

  const cancelListening = useCallback(() => {
    listeningActiveRef.current = false;
    try {
      recognitionRef.current?.stop();
    } catch {
      // ignore
    }
    setIsListening(false);
    voiceFinalRef.current = '';
    voiceDraftRef.current = '';
    setVoiceDraft('');
  }, []);

  const startContinuousSession = useCallback(() => {
    const SpeechCtor = getSpeechConstructor();
    if (!SpeechCtor || !listeningActiveRef.current) return;

    try {
      const recognition = new SpeechCtor();
      recognition.lang = language === 'bn' ? 'bn-BD' : 'en-US';
      recognition.continuous = true;
      recognition.interimResults = true;
      recognition.maxAlternatives = 1;

      recognition.onresult = (event: SpeechRecognitionEventLike) => {
        const startIdx = typeof event.resultIndex === 'number' ? event.resultIndex : 0;
        let interimText = '';
        for (let i = startIdx; i < event.results.length; i += 1) {
          const result = event.results[i];
          const chunk = result?.[0]?.transcript?.trim() ?? '';
          if (!chunk) continue;
          if (result.isFinal) {
            voiceFinalRef.current = `${voiceFinalRef.current} ${chunk}`.trim();
          } else {
            interimText = `${interimText} ${chunk}`.trim();
          }
        }
        const combined = `${voiceFinalRef.current} ${interimText}`.trim();
        voiceDraftRef.current = combined;
        setVoiceDraft(combined);
      };

      recognition.onerror = (evt) => {
        const code = evt?.error ?? '';
        if (code === 'not-allowed' || code === 'service-not-allowed' || code === 'audio-capture') {
          listeningActiveRef.current = false;
          setIsListening(false);
          setInlineFeedback(
            language === 'bn'
              ? 'মাইক্রোফোন অনুমতি পাওয়া যায়নি। ব্রাউজার সেটিংস থেকে মাইক্রোফোন চালু করুন।'
              : 'Microphone permission denied. Please allow microphone access.'
          );
        }
      };

      recognition.onend = () => {
        if (listeningActiveRef.current) {
          window.setTimeout(() => {
            if (listeningActiveRef.current) startContinuousSession();
          }, 180);
        }
      };

      recognitionRef.current = recognition;
      recognition.start();
    } catch {
      listeningActiveRef.current = false;
      setIsListening(false);
    }
  }, [language]);

  const toggleVoiceListen = () => {
    if (!voiceSupported) {
      setTutorOpen(true);
      return;
    }
    if (isListening) {
      finishListeningAndSubmit();
      return;
    }
    voiceFinalRef.current = '';
    voiceDraftRef.current = '';
    setVoiceDraft('');
    setInlineFeedback(null);
    listeningActiveRef.current = true;
    setIsListening(true);
    startContinuousSession();
  };

  const handleQuickSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!quickInput.trim() || isGeneratingSketch) return;
    handleUserCommand(quickInput);
    setQuickInput('');
  };

  const handleAddCustomNote = (title: string, content: string) => {
    const next: CustomSavedNote = {
      id: `note-${Date.now()}`,
      title,
      content,
      topicId: modelId,
      createdAt: new Date().toLocaleDateString(language === 'bn' ? 'bn-BD' : 'en-US', {
        year: 'numeric',
        month: 'short',
        day: 'numeric',
      }),
    };
    setSavedNotes((prev) => [next, ...prev]);
  };

  const handleDeleteCustomNote = (id: string) => {
    setSavedNotes((prev) => prev.filter((n) => n.id !== id));
  };

  const navItems: {
    id: WorkspaceTab;
    en: string;
    bn: string;
    icon: typeof Sparkles;
    badge?: string;
  }[] = [
    { id: 'video', en: 'AI Studio', bn: 'ক্লাসরুম স্টুডিও', icon: Sparkles },
    { id: 'studio', en: '3D Science Lab', bn: '৩ডি সায়েন্স ল্যাব', icon: Box },
    { id: 'whiteboard', en: 'Whiteboard', bn: 'হোয়াইটবোর্ড', icon: PenTool },
    { id: 'notes', en: 'Notes & Quiz', bn: 'নোট ও কুইজ', icon: BookOpen },
    { id: 'dashboard', en: 'Dashboard', bn: 'ড্যাশবোর্ড', icon: LayoutDashboard },
    ...(isAdmin ? [{ id: 'admin' as WorkspaceTab, en: 'Admin Panel', bn: 'অ্যাডমিন প্যানেল', icon: Shield, badge: 'ADMIN' }] : []),
  ];

  const announcement = language === 'bn' ? settings.announcementBn : settings.announcementEn;
  const activeNavMeta = navItems.find((n) => n.id === activeTab) ?? navItems[0];
  const quotaPct = Math.min(100, Math.round((effectiveDailyUsed / Math.max(1, effectiveDailyLimit)) * 100));
  const remainingQuota = Math.max(0, effectiveDailyLimit - effectiveDailyUsed);
  const clockTime = clockNow.toLocaleTimeString('en-GB', { hour12: false });
  const clockDate = clockNow
    .toLocaleDateString('en-US', { weekday: 'short', month: 'short', day: 'numeric' })
    .toUpperCase();

  const quickTopics =
    language === 'bn'
      ? ['স্যাটেলাইট কীভাবে চলে?', 'রকেট কীভাবে উড়ে?', 'বৃষ্টি কীভাবে হয়?', 'বিদ্যুৎ কীভাবে তৈরি হয়?', 'সালোকসংশ্লেষণ']
      : ['How do satellites orbit?', 'How do rockets launch?', 'How does rain form?', 'How is electricity made?'];

  const renderSidebarBody = (onNavigateClose?: () => void) => (
    <div className="flex h-full flex-col justify-between bg-[#ECE5D5]">
      <div className="space-y-4 p-4">
        {/* Brand Lockup with User's Real RESTART Logo */}
        <a
          href="#top"
          onClick={(e) => {
            e.preventDefault();
            setActiveTab('video');
            onNavigateClose?.();
          }}
          className="block"
          aria-label="RESTART AI Home"
        >
          <div className="flex items-center gap-2">
            <span className="flex h-9 w-[124px] items-center justify-center overflow-hidden rounded-lg bg-[#231F1B] px-1.5 shadow-sm">
              <img
                src={LOGO_PATH}
                alt="RESTART AI"
                className="h-[112px] w-[112px] max-w-none scale-[1.18] object-contain mix-blend-screen"
              />
            </span>
            <span className="rounded border border-[#A6382C]/40 bg-[#A6382C]/10 px-1.5 py-0.5 font-mono text-[10px] font-bold text-[#A6382C]">
              AI
            </span>
          </div>
          <div className="mt-2 inline-flex items-center gap-1.5 rounded border border-[#A6382C]/25 bg-[#FBF8F1] px-2 py-0.5 font-mono text-[10px] font-semibold tracking-wider text-[#A6382C]">
            <span className="h-1.5 w-1.5 rounded-full bg-[#2D6E4E]" />
            <span>V2.0 · LIVE CLASSROOM</span>
          </div>
        </a>

        {/* Student Profile Mini Card (Restart Reference Style) */}
        <div className="rounded-xl border border-[#D8CEBB] bg-[#FBF8F1] p-3 shadow-sm">
          <div className="flex items-center gap-2.5">
            {user?.photoURL ? (
              <img
                src={user.photoURL}
                alt={profile?.displayName || 'Student'}
                className="h-9 w-9 rounded-full border border-[#D8CEBB] object-cover"
              />
            ) : (
              <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-[#231F1B] font-mono text-xs font-bold text-[#F5C77E]">
                {(profile?.displayName || 'R').charAt(0).toUpperCase()}
              </div>
            )}
            <div className="min-w-0 flex-1">
              <p className="truncate text-sm font-bold text-[#231F1B]">
                {user ? profile?.displayName || 'Student' : language === 'bn' ? 'শিক্ষার্থী' : 'Guest Learner'}
              </p>
              <p className="flex items-center gap-1 font-mono text-[10px] font-semibold uppercase tracking-wide text-[#2D6E4E]">
                <span className="h-1.5 w-1.5 rounded-full bg-[#2D6E4E]" />
                {user ? (isAdmin ? 'ADMIN' : 'SIGNED IN') : 'GUEST MODE'}
              </p>
            </div>
          </div>

          <div className="mt-3 border-t border-[#EAE2D1] pt-2.5">
            <div className="flex items-center justify-between font-mono text-[10px] font-bold">
              <span className="uppercase tracking-wider text-[#7A6F5E]">
                {language === 'bn' ? 'দৈনিক কোটা' : 'DAILY QUOTA'}
              </span>
              <span className="text-[#A6382C] tabular-nums">
                {effectiveDailyUsed} / {effectiveDailyLimit}
              </span>
            </div>
            <div className="mt-1.5 h-1.5 w-full overflow-hidden rounded-full bg-[#E6DDD0]">
              <div
                className="h-full rounded-full bg-[#A6382C] transition-all"
                style={{ width: `${Math.max(4, quotaPct)}%` }}
              />
            </div>
            <p className="mt-1 font-mono text-[10px] text-[#7A6F5E]">
              {language === 'bn'
                ? `আজ ${remainingQuota}টি নতুন লেসন বাকি`
                : `${remainingQuota} fresh lessons left today`}
            </p>
          </div>
        </div>

        {/* Navigation Links */}
        <nav className="space-y-0.5" aria-label="Primary workspace navigation">
          {navItems.map((item) => {
            const Icon = item.icon;
            const active = activeTab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => {
                  setActiveTab(item.id);
                  onNavigateClose?.();
                }}
                className={`flex w-full items-center justify-between rounded-r-lg px-3 py-2 text-left text-[13px] font-semibold transition-all ${
                  active
                    ? 'border-l-2 border-[#A6382C] bg-[#A6382C]/10 text-[#A6382C]'
                    : 'border-l-2 border-transparent text-[#5A5043] hover:bg-[#E3DAC6] hover:text-[#231F1B]'
                }`}
              >
                <span className="flex items-center gap-2.5 truncate">
                  <Icon className="h-4 w-4 shrink-0" />
                  <span className="truncate">{language === 'bn' ? item.bn : item.en}</span>
                </span>
                {item.badge && (
                  <span className="rounded border border-[#A6382C]/30 bg-[#FBF8F1] px-1.5 py-0.5 font-mono text-[9px] font-bold text-[#A6382C]">
                    {item.badge}
                  </span>
                )}
              </button>
            );
          })}

          <button
            type="button"
            onClick={() => {
              setTutorOpen(true);
              onNavigateClose?.();
            }}
            className="flex w-full items-center justify-between rounded-r-lg border-l-2 border-transparent px-3 py-2 text-left text-[13px] font-semibold text-[#5A5043] hover:bg-[#E3DAC6] hover:text-[#231F1B]"
          >
            <span className="flex items-center gap-2.5">
              <MessageSquare className="h-4 w-4 shrink-0" />
              <span>{language === 'bn' ? 'টিউটর চ্যাট' : 'AI Tutor Chat'}</span>
            </span>
            <span className="rounded bg-[#2D6E4E]/15 px-1.5 py-0.5 font-mono text-[9px] font-bold text-[#2D6E4E]">
              LIVE
            </span>
          </button>
        </nav>

        {/* Account Section */}
        <div className="border-t border-[#D8CEBB] pt-3">
          <p className="mb-1.5 px-3 font-mono text-[10px] font-bold uppercase tracking-widest text-[#8E8372]">
            {language === 'bn' ? 'অ্যাকাউন্ট' : 'ACCOUNT'}
          </p>
          <div className="space-y-1">
            <PWAInstallButton language={language} variant="sidebar" />
            {user ? (
              <button
                type="button"
                onClick={() => {
                  void logout();
                  onNavigateClose?.();
                }}
                className="flex w-full items-center gap-2.5 rounded-lg px-3 py-2 text-[13px] font-medium text-[#A6382C] hover:bg-[#A6382C]/10"
              >
                <LogOut className="h-4 w-4 shrink-0" />
                <span>{language === 'bn' ? 'লগআউট' : 'Sign Out'}</span>
              </button>
            ) : (
              <button
                type="button"
                onClick={() => {
                  void signInWithGoogle();
                  onNavigateClose?.();
                }}
                disabled={signingIn}
                className="flex w-full items-center gap-2.5 rounded-lg bg-[#231F1B] px-3 py-2 text-[13px] font-semibold text-[#FBF8F1] hover:bg-[#3A332C] disabled:opacity-60"
              >
                <LogIn className="h-4 w-4 shrink-0 text-[#F5C77E]" />
                <span>{language === 'bn' ? 'Google সাইন ইন' : 'Sign in with Google'}</span>
              </button>
            )}
          </div>
        </div>
      </div>

      {/* Signature Restart Live Digital Clock Footer */}
      <div className="border-t border-[#D8CEBB] bg-[#E8E0CE]/70 px-5 py-4">
        <p className="font-mono text-xl font-bold tracking-wider text-[#A6382C] tabular-nums">
          {clockTime}
        </p>
        <p className="mt-0.5 font-mono text-[10px] font-semibold tracking-widest text-[#7A6F5E]">
          {clockDate}
        </p>
      </div>
    </div>
  );

  return (
    <div className="flex min-h-screen overflow-x-hidden bg-[#F3EDE0] text-[#231F1B]">
      {/* Desktop Persistent Sidebar */}
      <aside className="hidden lg:block lg:w-[244px] lg:shrink-0 border-r border-[#D8CEBB] bg-[#ECE5D5]">
        <div className="sticky top-0 h-screen overflow-y-auto">
          {renderSidebarBody()}
        </div>
      </aside>

      {/* Mobile Slide-over Drawer */}
      {mobileNavOpen && (
        <div className="fixed inset-0 z-50 flex lg:hidden">
          <div
            className="fixed inset-0 bg-[#231F1B]/45 backdrop-blur-[1px]"
            onClick={() => setMobileNavOpen(false)}
          />
          <aside className="relative z-10 h-full w-[264px] border-r border-[#D8CEBB] bg-[#ECE5D5] shadow-2xl">
            <button
              type="button"
              onClick={() => setMobileNavOpen(false)}
              className="absolute right-3 top-3 z-20 rounded-lg border border-[#D8CEBB] bg-[#FBF8F1] p-1.5 text-[#4E453B]"
              aria-label="Close navigation menu"
            >
              <X className="h-4 w-4" />
            </button>
            <div className="h-full overflow-y-auto">
              {renderSidebarBody(() => setMobileNavOpen(false))}
            </div>
          </aside>
        </div>
      )}

      {/* Main Content Area on Signature Ruled Notebook Paper */}
      <div className="flex min-w-0 flex-1 flex-col">
        {/* Optional Admin Announcement Bar */}
        {announcement && (
          <div className="border-b border-[#882C22] bg-[#A6382C] px-4 py-1.5 text-center text-xs font-medium text-[#FBF8F1]">
            <span className="inline-flex items-center gap-1.5">
              <Megaphone className="h-3.5 w-3.5" />
              {announcement}
            </span>
          </div>
        )}

        {/* Top Utility Header Bar */}
        <header className="sticky top-0 z-30 border-b border-[#D8CEBB] bg-[#F3EDE0]/92 backdrop-blur-md">
          <div className="flex items-center justify-between gap-3 px-4 py-2.5 sm:px-6 lg:px-8">
            <div className="flex min-w-0 items-center gap-2.5">
              <button
                type="button"
                onClick={() => setMobileNavOpen(true)}
                className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border border-[#D8CEBB] bg-[#FBF8F1] text-[#231F1B] lg:hidden"
                aria-label="Open menu"
              >
                <Menu className="h-4 w-4" />
              </button>
              <div className="min-w-0">
                <p className="truncate font-mono text-xs sm:text-sm font-bold uppercase tracking-[0.14em] text-[#231F1B]">
                  {language === 'bn' ? activeNavMeta.bn : activeNavMeta.en}
                </p>
                <p className="hidden sm:block truncate text-[11px] text-[#7A6F5E]">
                  {language === 'bn'
                    ? 'এক প্রশ্ন, পরিষ্কার ২ডি বোর্ড + বাস্তবসম্মত ৩ডি ক্লাসরুম'
                    : 'One tap to launch interactive 2D sketches & 3D lessons'}
                </p>
              </div>
            </div>

            {/* Warm Parchment Status Chips (Matching Restart Top Bar) */}
            <div className="flex shrink-0 items-center gap-1.5 sm:gap-2">
              <button
                type="button"
                onClick={() => setActiveTab('dashboard')}
                className="inline-flex items-center gap-1.5 rounded-full border border-[#D4B876] bg-[#F5EACF] px-2.5 py-1 font-mono text-[11px] font-bold text-[#7A4F0B] hover:border-[#A6382C]/50 whitespace-nowrap"
                title={language === 'bn' ? 'দৈনিক ব্যবহারের কোটা' : 'Daily Quota'}
              >
                <Flame className="h-3.5 w-3.5 text-[#A6382C]" />
                <span>
                  {effectiveDailyUsed}/{effectiveDailyLimit}
                </span>
              </button>

              <div className="hidden sm:flex items-center rounded-full border border-[#D8CEBB] bg-[#FBF8F1] p-0.5 font-mono text-[11px] font-bold">
                <button
                  type="button"
                  onClick={() => setLanguage('bn')}
                  className={`rounded-full px-2 py-0.5 transition-colors ${
                    language === 'bn' ? 'bg-[#231F1B] text-[#FBF8F1]' : 'text-[#7A6F5E]'
                  }`}
                >
                  বাং
                </button>
                <button
                  type="button"
                  onClick={() => setLanguage('en')}
                  className={`rounded-full px-2 py-0.5 transition-colors ${
                    language === 'en' ? 'bg-[#231F1B] text-[#FBF8F1]' : 'text-[#7A6F5E]'
                  }`}
                >
                  EN
                </button>
              </div>

              <PWAInstallButton language={language} variant="header" />

              {user ? (
                <div className="relative">
                  <button
                    type="button"
                    onClick={() => setAccountMenuOpen((o) => !o)}
                    className="flex h-8 w-8 items-center justify-center overflow-hidden rounded-full border border-[#C6B9A0] bg-[#231F1B] text-xs font-bold text-[#F5C77E]"
                    aria-label="Account menu"
                  >
                    {user.photoURL ? (
                      <img src={user.photoURL} alt={profile?.displayName || 'User'} className="h-full w-full object-cover" />
                    ) : (
                      (profile?.displayName || 'S').charAt(0).toUpperCase()
                    )}
                  </button>
                  {accountMenuOpen && (
                    <div className="absolute right-0 mt-2 w-56 rounded-xl border border-[#D8CEBB] bg-[#FBF8F1] p-2 shadow-xl">
                      <div className="border-b border-[#EAE2D1] px-3 py-2">
                        <p className="truncate text-sm font-bold text-[#231F1B]">{profile?.displayName}</p>
                        <p className="truncate font-mono text-[10px] text-[#7A6F5E]">{user.email}</p>
                      </div>
                      <button
                        type="button"
                        onClick={() => {
                          setActiveTab('dashboard');
                          setAccountMenuOpen(false);
                        }}
                        className="mt-1 flex w-full items-center gap-2 rounded-lg px-3 py-2 text-xs font-semibold text-[#4E453B] hover:bg-[#ECE5D5]"
                      >
                        <LayoutDashboard className="h-3.5 w-3.5" />
                        {language === 'bn' ? 'স্টুডেন্ট ড্যাশবোর্ড' : 'Dashboard'}
                      </button>
                      {isAdmin && (
                        <button
                          type="button"
                          onClick={() => {
                            setActiveTab('admin');
                            setAccountMenuOpen(false);
                          }}
                          className="flex w-full items-center gap-2 rounded-lg px-3 py-2 text-xs font-semibold text-[#A6382C] hover:bg-[#A6382C]/10"
                        >
                          <Shield className="h-3.5 w-3.5" />
                          {language === 'bn' ? 'অ্যাডমিন প্যানেল' : 'Admin Console'}
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() => {
                          void logout();
                          setAccountMenuOpen(false);
                        }}
                        className="flex w-full items-center gap-2 rounded-lg px-3 py-2 text-xs font-semibold text-[#A6382C] hover:bg-[#A6382C]/10"
                      >
                        <LogOut className="h-3.5 w-3.5" />
                        {language === 'bn' ? 'লগআউট' : 'Sign Out'}
                      </button>
                    </div>
                  )}
                </div>
              ) : (
                <button
                  type="button"
                  onClick={signInWithGoogle}
                  disabled={signingIn}
                  className="inline-flex shrink-0 items-center gap-1.5 rounded-lg bg-[#231F1B] px-3 py-1.5 font-mono text-[11px] font-semibold text-[#FBF8F1] hover:bg-[#3A332C] whitespace-nowrap disabled:opacity-60"
                >
                  <LogIn className="h-3.5 w-3.5 text-[#F5C77E]" />
                  <span>{language === 'bn' ? 'সাইন ইন' : 'SIGN IN'}</span>
                </button>
              )}
            </div>
          </div>
        </header>

        {/* Notebook Paper Workspace */}
        <main className="notebook-paper flex-1 px-4 pt-5 sm:px-6 lg:px-8">
          <div className="mx-auto max-w-[1260px] space-y-5">
            {/* Signature Restart Corner-Bracketed LAUNCH LESSON Card */}
            {(activeTab === 'video' || activeTab === 'studio' || activeTab === 'whiteboard') && (
              <section className="restart-brackets rounded-xl border border-[#D8CEBB] bg-[#FBF8F1] p-4 sm:p-5 shadow-[0_8px_28px_-18px_rgba(35,31,27,0.18)]">
                <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2 font-mono text-[11px] font-bold uppercase tracking-[0.14em] text-[#7A6F5E]">
                    <span className="h-1.5 w-1.5 rounded-full bg-[#A6382C]" />
                    <span>{language === 'bn' ? 'নতুন ক্লাস শুরু করুন' : 'LAUNCH LESSON'}</span>
                  </div>
                  <span className="rounded-full border border-[#D4B876] bg-[#F5EACF] px-2.5 py-0.5 font-mono text-[10px] font-bold text-[#8C6112]">
                    {language === 'bn' ? `বাকি ${remainingQuota} / ${effectiveDailyLimit}` : `QUOTA ${remainingQuota}/${effectiveDailyLimit}`}
                  </span>
                </div>

                <form onSubmit={handleQuickSubmit} className="flex flex-col gap-2.5 sm:flex-row sm:items-center">
                  <div className="flex min-w-0 flex-1 items-center gap-2 rounded-xl border border-[#C6B9A0] bg-[#FDFBF6] px-3.5 py-2.5 focus-within:border-[#A6382C] focus-within:ring-2 focus-within:ring-[#A6382C]/12">
                    <Sparkles className="h-4 w-4 shrink-0 text-[#A6382C]" />
                    <input
                      type="text"
                      value={isListening ? voiceDraft : quickInput}
                      onChange={(e) => setQuickInput(e.target.value)}
                      readOnly={isListening}
                      placeholder={
                        isListening
                          ? language === 'bn'
                            ? 'শুনছি... কথা শেষে সম্পন্ন চাপুন'
                            : 'Listening... click Done when finished'
                          : language === 'bn'
                            ? 'যেকোনো প্রশ্ন লিখুন বা মুখে বলুন... (যেমন: স্যাটেলাইট কীভাবে চলে?)'
                            : 'Ask any topic by typing or voice... (e.g. How do satellites orbit?)'
                      }
                      className="min-w-0 flex-1 bg-transparent text-sm text-[#231F1B] placeholder:text-[#968A77] focus:outline-none"
                    />
                  </div>

                  <div className="flex shrink-0 items-center gap-2">
                    {isListening ? (
                      <>
                        <button
                          type="button"
                          onClick={cancelListening}
                          className="inline-flex h-10 w-10 items-center justify-center rounded-xl border border-[#C6B9A0] bg-[#F6F1E5] text-[#63594B] hover:text-[#231F1B]"
                          aria-label="Cancel voice input"
                        >
                          <X className="h-4 w-4" />
                        </button>
                        <button
                          type="button"
                          onClick={finishListeningAndSubmit}
                          className="mic-pulse inline-flex h-10 items-center gap-1.5 rounded-xl bg-[#A6382C] px-4 font-mono text-xs font-bold text-[#FBF8F1] whitespace-nowrap"
                        >
                          <Check className="h-4 w-4" />
                          {language === 'bn' ? 'সম্পন্ন' : 'DONE'}
                        </button>
                      </>
                    ) : (
                      <>
                        <button
                          type="button"
                          onClick={toggleVoiceListen}
                          aria-label="Start voice listening"
                          className="inline-flex h-10 items-center gap-1.5 rounded-xl border border-[#C6B9A0] bg-[#F6F1E5] px-3.5 text-xs font-semibold text-[#231F1B] hover:border-[#A6382C] hover:text-[#A6382C] whitespace-nowrap"
                        >
                          <Mic className="h-4 w-4 text-[#A6382C]" />
                          <span>{language === 'bn' ? 'বলুন' : 'Voice'}</span>
                        </button>
                        <button
                          type="submit"
                          disabled={!quickInput.trim() || isGeneratingSketch}
                          className="inline-flex h-10 items-center gap-1.5 rounded-xl border border-[#A6382C]/60 bg-[#231F1B] px-5 font-mono text-xs font-bold tracking-wider text-[#FBF8F1] hover:bg-[#3A332C] disabled:border-[#C6B9A0] disabled:bg-[#DFD7C6] disabled:text-[#6B5D4D] disabled:opacity-100 whitespace-nowrap shadow-sm transition-colors"
                        >
                          <Play className="h-3.5 w-3.5 fill-current text-[#B88625]" />
                          <span>{language === 'bn' ? 'তৈরি করুন' : 'START'}</span>
                        </button>
                      </>
                    )}
                  </div>
                </form>

                {/* Quick Start Topic Pills */}
                <div className="mt-3 flex flex-wrap items-center gap-2">
                  <span className="font-mono text-[10px] font-bold uppercase tracking-widest text-[#8E8372]">
                    {language === 'bn' ? 'দ্রুত শুরু:' : 'QUICK START'}
                  </span>
                  {quickTopics.map((topic) => (
                    <button
                      key={topic}
                      type="button"
                      onClick={() => void generateLiveSketch(topic)}
                      className="rounded-full border border-[#A6382C]/30 bg-[#FBF8F1] px-3 py-1 text-xs font-medium text-[#882C22] hover:bg-[#A6382C]/8 transition-colors"
                    >
                      {topic}
                    </button>
                  ))}
                </div>
              </section>
            )}

            {inlineFeedback && (
              <div className="flex items-center justify-between gap-3 rounded-xl border border-[#D4B876] bg-[#F5EACF] px-4 py-2.5 text-sm text-[#4F3910]">
                <span>{inlineFeedback}</span>
                <button type="button" onClick={() => setInlineFeedback(null)} className="text-[#8C6112] hover:text-[#231F1B]" aria-label="Dismiss">
                  <X className="h-4 w-4" />
                </button>
              </div>
            )}

            <ErrorBoundary>
              {/* PRIMARY: Warm Parchment 2D + 3D Classroom Studio */}
              {activeTab === 'video' && (
                <section className="space-y-4">
                  <LiveSketchWindow
                    lesson={sketchLesson}
                    language={language}
                    isGenerating={isGeneratingSketch}
                    onLanguageChange={setLanguage}
                    sampleLessons={allLibraryLessons}
                    onGenerateSample={(s) => {
                      setSketchLesson(s);
                      setInlineFeedback(null);
                      void consumeQuotaAndLog('live_sketch', s.question, true);
                    }}
                  />
                </section>
              )}

              {/* 3D LAB */}
              {activeTab === 'studio' && (
                <div className="space-y-5">
                  <div className="flex flex-wrap items-center gap-2 rounded-xl border border-[#D8CEBB] bg-[#FBF8F1] p-3 shadow-sm">
                    <span className="px-2 font-mono text-[11px] font-bold uppercase tracking-wider text-[#7A6F5E]">
                      {language === 'bn' ? 'মডেল:' : 'MODELS:'}
                    </span>
                    {LESSONS.map((item) => {
                      const active = item.id === modelId;
                      return (
                        <button
                          key={item.id}
                          type="button"
                          onClick={() => selectLesson(item.id)}
                          className={`rounded-lg px-3 py-1.5 text-xs font-semibold transition-colors whitespace-nowrap ${
                            active
                              ? 'bg-[#231F1B] text-[#FBF8F1]'
                              : 'bg-[#ECE5D5] text-[#4E453B] hover:bg-[#DFD5C0]'
                          }`}
                        >
                          {item.title[language]}
                        </button>
                      );
                    })}
                  </div>

                  <div className="grid gap-5 lg:grid-cols-12">
                    <section className="space-y-4 lg:col-span-8">
                      <div className="restart-brackets h-[440px] w-full overflow-hidden rounded-xl border border-[#C6B9A0] bg-[#0B1018] shadow-sm lg:h-[520px]">
                        <ThreeDStage
                          modelId={modelId}
                          lesson={lesson}
                          language={language}
                          explodeAmount={explodeAmount}
                          cameraPreset={cameraPreset}
                          selectedPartId={selectedPartId}
                          onExplodeChange={setExplodeAmount}
                          onCameraPresetChange={setCameraPreset}
                          onSelectPart={setSelectedPartId}
                        />
                      </div>
                      <div className="flex flex-wrap items-center justify-between gap-4 rounded-xl border border-[#D8CEBB] bg-[#FBF8F1] px-5 py-4 shadow-sm">
                        <div className="min-w-0 flex-1">
                          <span className="font-mono text-[11px] font-bold uppercase tracking-wider text-[#A6382C]">
                            {language === 'bn'
                              ? `ধাপ ${stepIndex + 1} / ${lesson.steps.length}`
                              : `STEP ${stepIndex + 1} OF ${lesson.steps.length}`}
                          </span>
                          <h2 className="mt-0.5 font-display text-lg font-bold text-[#231F1B]">
                            {currentStep.title[language]}
                          </h2>
                          <p className="mt-1 text-sm leading-relaxed text-[#4E453B]">
                            {currentStep.explanation[language]}
                          </p>
                          {currentStep.formula && (
                            <p className="mt-2 inline-block rounded-lg border border-[#C6B9A0] bg-[#ECE5D5] px-3 py-1 font-mono text-xs font-bold text-[#231F1B]">
                              {currentStep.formula}
                            </p>
                          )}
                        </div>
                        <div className="flex shrink-0 items-center gap-2">
                          <button
                            type="button"
                            onClick={() => goToStep(stepIndex - 1)}
                            disabled={stepIndex === 0}
                            aria-label="Previous step"
                            className="inline-flex h-9 w-9 items-center justify-center rounded-lg border border-[#C6B9A0] bg-[#F6F1E5] text-[#4E453B] hover:border-[#A6382C] disabled:opacity-40"
                          >
                            <ArrowLeft className="h-4 w-4" />
                          </button>
                          <button
                            type="button"
                            onClick={() => goToStep(stepIndex + 1)}
                            disabled={stepIndex === lesson.steps.length - 1}
                            aria-label="Next step"
                            className="inline-flex h-9 w-9 items-center justify-center rounded-lg bg-[#231F1B] text-[#FBF8F1] hover:bg-[#3A332C] disabled:opacity-40"
                          >
                            <ArrowRight className="h-4 w-4" />
                          </button>
                        </div>
                      </div>
                    </section>

                    <aside className="space-y-4 lg:col-span-4">
                      <div className="rounded-xl border border-[#D8CEBB] bg-[#FBF8F1] p-5 shadow-sm">
                        <h2 className="font-display text-lg font-bold text-[#231F1B]">
                          {lesson.title[language]}
                        </h2>
                        <p className="mt-1 text-sm text-[#63594B]">{lesson.subtitle[language]}</p>
                        <div className="mt-4 space-y-2 border-t border-[#EAE2D1] pt-3">
                          {lesson.steps.map((s, idx) => (
                            <button
                              key={s.id}
                              type="button"
                              onClick={() => goToStep(idx)}
                              className={`flex w-full items-center justify-between rounded-lg border px-3 py-2 text-left text-xs font-semibold transition-colors ${
                                idx === stepIndex
                                  ? 'border-[#A6382C]/45 bg-[#A6382C]/8 text-[#882C22]'
                                  : 'border-[#D8CEBB] bg-[#F6F1E5] text-[#4E453B] hover:border-[#C6B9A0]'
                              }`}
                            >
                              <span className="truncate">
                                {idx + 1}. {s.title[language]}
                              </span>
                              <ChevronRight className="h-3.5 w-3.5 shrink-0 opacity-60" />
                            </button>
                          ))}
                        </div>
                      </div>

                      <div className="rounded-xl border border-[#D8CEBB] bg-[#FBF8F1] p-5 shadow-sm">
                        <p className="mb-2.5 font-mono text-[11px] font-bold uppercase tracking-wider text-[#7A6F5E]">
                          {language === 'bn' ? 'অংশসমূহ' : 'PARTS'}
                        </p>
                        <div className="space-y-2">
                          {lesson.parts.map((part) => (
                            <button
                              key={part.id}
                              type="button"
                              onClick={() => setSelectedPartId(part.id)}
                              className={`flex w-full items-start gap-2.5 rounded-lg border px-3 py-2 text-left ${
                                selectedPartId === part.id
                                  ? 'border-[#A6382C]/50 bg-[#A6382C]/8'
                                  : 'border-[#E4DAC7] bg-[#F6F1E5] hover:border-[#C6B9A0]'
                              }`}
                            >
                              <span className="mt-1 h-2.5 w-2.5 shrink-0 rounded-full" style={{ backgroundColor: part.color }} />
                              <div className="min-w-0">
                                <p className="text-xs font-semibold text-[#231F1B]">{part.label[language]}</p>
                                <p className="text-[11px] text-[#63594B]">{part.role[language]}</p>
                              </div>
                            </button>
                          ))}
                        </div>
                      </div>
                    </aside>
                  </div>
                </div>
              )}

              {/* WHITEBOARD */}
              {activeTab === 'whiteboard' && (
                <section className="space-y-4">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <h2 className="font-display text-xl font-bold text-[#231F1B]">
                      {language === 'bn' ? 'ইন্টারেক্টিভ হোয়াইটবোর্ড' : 'Interactive Whiteboard'}
                    </h2>
                    <button
                      type="button"
                      onClick={() => setSpeechEnabled((v) => !v)}
                      className={`inline-flex items-center gap-1.5 rounded-lg border px-3 py-1.5 text-xs font-semibold ${
                        speechEnabled
                          ? 'border-[#2D6E4E]/40 bg-[#E6EFEA] text-[#2D6E4E]'
                          : 'border-[#D8CEBB] bg-[#FBF8F1] text-[#63594B]'
                      }`}
                    >
                      <Volume2 className="h-3.5 w-3.5" />
                      {language === 'bn' ? 'টিউটর ভয়েস' : 'Voice'}
                    </button>
                  </div>
                  <div className="restart-brackets h-[580px] overflow-hidden rounded-xl border border-[#D8CEBB] bg-[#FDFBF6] shadow-sm">
                    <WhiteboardCanvas
                      language={language}
                      commands={activeBoardCommands}
                      onTriggerAutoDraw={() => {
                        void callTutorApi(
                          language === 'bn'
                            ? `${lesson.title.bn} ধাপে ধাপে বোর্ডে এঁকে বোঝাও।`
                            : `Draw and explain ${lesson.title.en} step by step on the board.`
                        );
                      }}
                      onAskAboutBoard={(dataUrl) => {
                        void callTutorApi(
                          language === 'bn'
                            ? 'আমার বোর্ডের ছবিটি দেখে সহজভাবে ব্যাখ্যা করো।'
                            : 'Look at my whiteboard sketch and explain it clearly.',
                          dataUrl
                        );
                      }}
                    />
                  </div>
                </section>
              )}

              {/* NOTES */}
              {activeTab === 'notes' && (
                <section className="restart-brackets rounded-xl border border-[#D8CEBB] bg-[#FBF8F1] p-5 shadow-sm">
                  <NotesQuizPanel
                    lesson={lesson}
                    language={language}
                    customNotes={savedNotes}
                    aiNoteBullets={aiNoteBullets}
                    aiFormulas={aiFormulas}
                    aiFlashcards={aiFlashcards}
                    onAddNote={handleAddCustomNote}
                    onDeleteNote={handleDeleteCustomNote}
                  />
                </section>
              )}

              {/* STUDENT DASHBOARD */}
              {activeTab === 'dashboard' && (
                <StudentDashboard
                  language={language}
                  cachedCount={allLibraryLessons.length}
                  onOpenTopic={(topic) => void generateLiveSketch(topic)}
                />
              )}

              {/* ADMIN CONSOLE */}
              {activeTab === 'admin' && <AdminDashboard language={language} />}
            </ErrorBoundary>
          </div>
        </main>

        <SiteFooter
          language={language}
          isAdmin={isAdmin}
          onNavigate={(tab) => {
            setActiveTab(tab);
            window.scrollTo({ top: 0, behavior: 'smooth' });
          }}
        />
      </div>

      <OfflineBanner language={language} />

      <TutorDrawer
        open={tutorOpen}
        language={language}
        messages={messages}
        isThinking={isThinking}
        errorText={tutorError}
        speechEnabled={speechEnabled}
        studyContext={studyContext}
        onStudyContextChange={setStudyContext}
        onClose={() => setTutorOpen(false)}
        onSubmitPrompt={(prompt) => void callTutorApi(prompt)}
        onToggleSpeech={() => setSpeechEnabled((v) => !v)}
      />
    </div>
  );
}

export default function App() {
  return (
    <ErrorBoundary>
      <AuthProvider>
        <RestartAppShell />
      </AuthProvider>
    </ErrorBoundary>
  );
}
