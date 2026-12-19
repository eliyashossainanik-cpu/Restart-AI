import { useEffect, useMemo, useRef, useState } from 'react';
import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import {
  Clapperboard,
  Download,
  Pause,
  Play,
  RotateCcw,
  SkipBack,
  SkipForward,
  Volume2,
  VolumeX,
} from 'lucide-react';
import type { DynamicCameraAngle, GeneratedVideoLesson } from '../types/videoLesson';
import type { Language } from '../types/studio';
import { buildDynamicVideoScene, type BuiltDynamicSceneHandle } from '../three/dynamicSceneBuilder';
import { formatTimeMMSS, getTotalVideoDuration, resolveSceneAtTime } from '../utils/videoBlueprint';

interface AutoVideoPlayerProps {
  lesson: GeneratedVideoLesson;
  language: Language;
  isGenerating: boolean;
  onGenerateNew: (prompt: string) => void;
  sampleLessons: GeneratedVideoLesson[];
  onSelectSample: (lesson: GeneratedVideoLesson) => void;
}

const CAM_VECTORS: Record<DynamicCameraAngle, THREE.Vector3> = {
  hero: new THREE.Vector3(0, 1.9, 8.8),
  orbit: new THREE.Vector3(3.6, 2.3, 8.0),
  top: new THREE.Vector3(0, 8.2, 3.6),
  closeup: new THREE.Vector3(0.9, 1.1, 6.2),
  side: new THREE.Vector3(7.6, 1.4, 3.2),
};

export function AutoVideoPlayer({
  lesson,
  language,
  isGenerating,
  onGenerateNew,
  sampleLessons,
  onSelectSample,
}: AutoVideoPlayerProps) {
  const mountRef = useRef<HTMLDivElement | null>(null);
  const rendererRef = useRef<THREE.WebGLRenderer | null>(null);
  const [questionInput, setQuestionInput] = useState('');
  const [currentTime, setCurrentTime] = useState(0);
  const [isPlaying, setIsPlaying] = useState(true);
  const [playbackSpeed, setPlaybackSpeed] = useState(1);
  const [voiceOn, setVoiceOn] = useState(true);
  const [isRecording, setIsRecording] = useState(false);

  const totalDuration = useMemo(() => getTotalVideoDuration(lesson), [lesson]);
  const { sceneIndex, scene, sceneProgress } = useMemo(
    () => resolveSceneAtTime(lesson, currentTime),
    [lesson, currentTime]
  );

  const sceneSwapRef = useRef<((sc: typeof scene) => void) | null>(null);
  const cameraGoalRef = useRef<THREE.Vector3 | null>(CAM_VECTORS[scene.cameraAngle].clone());
  const playingRef = useRef(isPlaying);
  const speedRef = useRef(playbackSpeed);
  const lastSpokenSceneRef = useRef<string>('');

  useEffect(() => {
    playingRef.current = isPlaying;
  }, [isPlaying]);

  useEffect(() => {
    speedRef.current = playbackSpeed;
  }, [playbackSpeed]);

  // Reset timeline cleanly whenever a new video lesson loads
  useEffect(() => {
    setCurrentTime(0);
    setIsPlaying(true);
    lastSpokenSceneRef.current = '';
  }, [lesson.id]);

  // Swap Three.js scene objects & backdrop whenever active scene changes
  useEffect(() => {
    sceneSwapRef.current?.(scene);
    cameraGoalRef.current = CAM_VECTORS[scene.cameraAngle].clone();
  }, [scene]);

  // Auto-advance video timeline
  useEffect(() => {
    if (!isPlaying || isGenerating) return;
    let last = performance.now();
    const timer = window.setInterval(() => {
      const now = performance.now();
      const dt = Math.min(0.25, (now - last) / 1000) * speedRef.current;
      last = now;
      setCurrentTime((prev) => {
        const next = prev + dt;
        if (next >= totalDuration) {
          setIsPlaying(false);
          return totalDuration;
        }
        return next;
      });
    }, 80);
    return () => window.clearInterval(timer);
  }, [isPlaying, totalDuration, isGenerating]);

  // Speak narration aloud cleanly whenever a new scene starts playing
  useEffect(() => {
    if (!voiceOn || !isPlaying || typeof window === 'undefined' || !('speechSynthesis' in window)) return;
    const key = `${lesson.id}:${scene.id}`;
    if (lastSpokenSceneRef.current === key) return;
    lastSpokenSceneRef.current = key;
    try {
      window.speechSynthesis.cancel();
      const utterance = new SpeechSynthesisUtterance(scene.narration);
      utterance.lang = lesson.language === 'bn' ? 'bn-BD' : 'en-US';
      utterance.rate = playbackSpeed;
      window.speechSynthesis.speak(utterance);
    } catch {
      // Ignore speech synthesis errors on unsupported environments
    }
  }, [lesson.id, lesson.language, scene.id, scene.narration, voiceOn, isPlaying, playbackSpeed]);

  useEffect(() => {
    return () => {
      if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
        window.speechSynthesis.cancel();
      }
    };
  }, []);

  // Initialize Three.js renderer once
  useEffect(() => {
    const container = mountRef.current;
    if (!container) return;

    const isSoftwareGl = (() => {
      try {
        const probe = document.createElement('canvas');
        const gl = probe.getContext('webgl2');
        if (!gl) return true;
        const ext = gl.getExtension('WEBGL_debug_renderer_info');
        const param = ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER;
        const gpu = String(gl.getParameter(param));
        gl.getExtension('WEBGL_lose_context')?.loseContext();
        return /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpu);
      } catch {
        return true;
      }
    })();

    const width = Math.max(container.clientWidth, 320);
    const height = Math.max(container.clientHeight, 260);

    const threeScene = new THREE.Scene();
    threeScene.background = new THREE.Color(scene.backdropColor);

    const camera = new THREE.PerspectiveCamera(42, width / height, 0.1, 100);
    camera.position.copy(CAM_VECTORS.hero);

    const renderer = new THREE.WebGLRenderer({
      antialias: !isSoftwareGl,
      powerPreference: 'high-performance',
      preserveDrawingBuffer: true,
    });
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.06;
    renderer.setPixelRatio(isSoftwareGl ? 1 : Math.min(window.devicePixelRatio, 2));
    renderer.shadowMap.enabled = !isSoftwareGl;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    renderer.setSize(width, height, false);
    renderer.domElement.style.width = '100%';
    renderer.domElement.style.height = '100%';
    renderer.domElement.style.display = 'block';
    container.appendChild(renderer.domElement);
    rendererRef.current = renderer;

    const pmrem = new THREE.PMREMGenerator(renderer);
    const envTex = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
    threeScene.environment = envTex;
    pmrem.dispose();

    const keyLight = new THREE.DirectionalLight(0xfff8eb, 2.1);
    keyLight.position.set(5, 9, 8);
    threeScene.add(keyLight);

    const hemi = new THREE.HemisphereLight(0xdbeafe, 0xe7e5e4, 1.05);
    threeScene.add(hemi);

    const rim = new THREE.DirectionalLight(0xc7d2fe, 0.95);
    rim.position.set(-7, 4, -6);
    threeScene.add(rim);

    const controls = new OrbitControls(camera, renderer.domElement);
    controls.enableDamping = !isSoftwareGl;
    controls.minDistance = 3.5;
    controls.maxDistance = 16;
    controls.addEventListener('start', () => {
      cameraGoalRef.current = null;
    });

    let currentHandle: BuiltDynamicSceneHandle | null = null;
    const swapScene = (sc: typeof scene) => {
      if (currentHandle) {
        threeScene.remove(currentHandle.group);
        currentHandle.dispose();
        currentHandle = null;
      }
      threeScene.background = new THREE.Color(sc.backdropColor);
      currentHandle = buildDynamicVideoScene(sc);
      threeScene.add(currentHandle.group);
    };

    swapScene(scene);
    sceneSwapRef.current = swapScene;

    const ro = new ResizeObserver(() => {
      const w = Math.max(container.clientWidth, 240);
      const h = Math.max(container.clientHeight, 220);
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
      renderer.setSize(w, h, false);
    });
    ro.observe(container);

    let disposed = false;
    let frameId = 0;
    let elapsed = 0;
    let last = performance.now();

    const afterDraw = (cb: () => void) => {
      const gl = renderer.getContext() as WebGL2RenderingContext;
      const sync = gl.fenceSync ? gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0) : null;
      gl.flush();
      const poll = () => {
        if (disposed) {
          if (sync) gl.deleteSync(sync);
          return;
        }
        const state = sync ? gl.getSyncParameter(sync, gl.SYNC_STATUS) : gl.SIGNALED;
        if (state === gl.UNSIGNALED) {
          frameId = window.setTimeout(poll, 5);
        } else {
          if (sync) gl.deleteSync(sync);
          frameId = window.setTimeout(cb, 80);
        }
      };
      frameId = window.setTimeout(poll, 5);
    };

    const tick = () => {
      if (disposed) return;
      const now = performance.now();
      const dt = Math.min(0.05, Math.max(0.001, (now - last) / 1000));
      last = now;

      if (playingRef.current) {
        elapsed += dt * speedRef.current;
      }

      currentHandle?.update(elapsed);

      if (cameraGoalRef.current) {
        camera.position.x = THREE.MathUtils.damp(camera.position.x, cameraGoalRef.current.x, 4.5, dt);
        camera.position.y = THREE.MathUtils.damp(camera.position.y, cameraGoalRef.current.y, 4.5, dt);
        camera.position.z = THREE.MathUtils.damp(camera.position.z, cameraGoalRef.current.z, 4.5, dt);
        if (camera.position.distanceTo(cameraGoalRef.current) < 0.05) {
          cameraGoalRef.current = null;
        }
      }

      controls.update();
      renderer.render(threeScene, camera);

      if (isSoftwareGl) afterDraw(tick);
      else frameId = requestAnimationFrame(tick);
    };

    tick();

    return () => {
      disposed = true;
      cancelAnimationFrame(frameId);
      clearTimeout(frameId);
      ro.disconnect();
      controls.dispose();
      currentHandle?.dispose();
      envTex.dispose();
      renderer.dispose();
      rendererRef.current = null;
      if (renderer.domElement.parentNode === container) {
        container.removeChild(renderer.domElement);
      }
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const jumpToScene = (targetIdx: number) => {
    const clamped = Math.max(0, Math.min(lesson.scenes.length - 1, targetIdx));
    let sum = 0;
    for (let i = 0; i < clamped; i += 1) {
      sum += lesson.scenes[i].durationSec;
    }
    setCurrentTime(sum);
    lastSpokenSceneRef.current = '';
  };

  const handleSubmitQuestion = (e: React.FormEvent) => {
    e.preventDefault();
    const clean = questionInput.trim();
    if (!clean || isGenerating) return;
    onGenerateNew(clean);
    setQuestionInput('');
  };

  // Real browser MediaRecorder export of the current animated 3D video!
  const handleRecordWebm = () => {
    const glCanvas = rendererRef.current?.domElement;
    if (!glCanvas || isRecording || typeof MediaRecorder === 'undefined') return;

    setIsRecording(true);
    setCurrentTime(0);
    setIsPlaying(true);

    const recordCanvas = document.createElement('canvas');
    recordCanvas.width = 960;
    recordCanvas.height = 540;
    const ctx = recordCanvas.getContext('2d')!;

    const stream = recordCanvas.captureStream(24);
    const mimeType = MediaRecorder.isTypeSupported('video/webm;codecs=vp9')
      ? 'video/webm;codecs=vp9'
      : 'video/webm';
    const recorder = new MediaRecorder(stream, { mimeType });
    const chunks: Blob[] = [];
    recorder.ondataavailable = (ev) => {
      if (ev.data.size > 0) chunks.push(ev.data);
    };
    recorder.onstop = () => {
      const blob = new Blob(chunks, { type: 'video/webm' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `restart-ai-lesson-${lesson.id}.webm`;
      a.click();
      URL.revokeObjectURL(url);
      setIsRecording(false);
    };

    recorder.start();
    const recordMs = Math.min(18000, Math.max(4000, totalDuration * 1000));
    const startMs = performance.now();

    const drawFrame = () => {
      if (performance.now() - startMs >= recordMs) {
        recorder.stop();
        return;
      }
      ctx.drawImage(glCanvas, 0, 0, recordCanvas.width, recordCanvas.height);

      // Clean title bar
      ctx.fillStyle = 'rgba(24, 24, 27, 0.78)';
      ctx.fillRect(0, 444, 960, 96);
      ctx.fillStyle = '#FFFFFF';
      ctx.font = 'bold 20px sans-serif';
      ctx.fillText(scene.title, 28, 474);
      ctx.font = '15px sans-serif';
      ctx.fillStyle = '#E4E4E7';
      ctx.fillText(scene.narration.slice(0, 96), 28, 508);

      window.setTimeout(drawFrame, 42);
    };
    drawFrame();
  };

  const darkScene = /^#(0|1|2)/.test(scene.backdropColor);

  return (
    <div className="space-y-4">
      {/* Random Question -> Automatic 3D Video Generator Bar */}
      <form
        onSubmit={handleSubmitQuestion}
        className="mx-auto flex w-full max-w-3xl flex-col gap-2 rounded-2xl border border-[#E5E3DC] bg-white p-2 shadow-sm sm:flex-row sm:items-center focus-within:border-[#4F46E5]/60"
      >
        <input
          type="text"
          value={questionInput}
          onChange={(e) => setQuestionInput(e.target.value)}
          placeholder={
            language === 'bn'
              ? 'যেকোনো প্রশ্ন লিখুন — অটোমেটিক ৩ডি ভিডিও তৈরি হবে (যেমন: ভূমিকম্প কীভাবে হয়?)'
              : 'Ask any random question — auto-generates a narrated 3D video lesson...'
          }
          aria-label="Ask any question to generate a 3D video lesson"
          className="flex-1 bg-transparent px-3 py-2 text-sm text-[#18181B] placeholder:text-[#71717A] focus:outline-none"
        />
        <button
          type="submit"
          disabled={isGenerating || !questionInput.trim()}
          className="inline-flex items-center justify-center gap-2 rounded-xl bg-[#4F46E5] px-5 py-2.5 text-xs font-semibold text-white transition-colors hover:bg-[#4338CA] disabled:opacity-45 whitespace-nowrap shrink-0"
        >
          <Clapperboard className="h-3.5 w-3.5" />
          <span>
            {isGenerating
              ? language === 'bn'
                ? 'ভিডিও তৈরি হচ্ছে...'
                : 'Generating Video...'
              : language === 'bn'
                ? 'অটো ভিডিও তৈরি করুন'
                : 'Generate Video'}
          </span>
        </button>
      </form>

      {/* Instant Sample Video Quick Picks */}
      <div className="flex flex-wrap items-center justify-center gap-2">
        <span className="text-xs text-[#52525B]">
          {language === 'bn' ? 'উদাহরণ ভিডিও:' : 'Try sample videos:'}
        </span>
        {sampleLessons.map((item) => {
          const active = item.id === lesson.id;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => onSelectSample(item)}
              className={`rounded-lg px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                active
                  ? 'bg-[#18181B] text-white'
                  : 'border border-[#E5E3DC] bg-white text-[#52525B] hover:border-[#C7D2FE] hover:text-[#18181B]'
              }`}
            >
              {item.title}
            </button>
          );
        })}
      </div>

      {/* Main Video Stage + Sidebar Chapters */}
      <div className="grid gap-6 lg:grid-cols-12">
        <div className="min-w-0 lg:col-span-8">
          <div className="overflow-hidden rounded-2xl border border-[#E5E3DC] bg-white shadow-sm">
            {/* Viewport */}
            <div className="relative h-[380px] w-full sm:h-[440px]">
              <div
                ref={mountRef}
                data-testid="auto-video-canvas"
                className="h-full w-full cursor-grab active:cursor-grabbing"
                aria-label="Generated 3D lesson video canvas"
              />

              {/* Top-left scene title */}
              <div className="pointer-events-none absolute top-4 left-4 max-w-[78%] rounded-xl border border-[#E5E3DC] bg-white/95 px-3.5 py-2 shadow-sm">
                <div className="text-[11px] font-medium text-[#52525B] tabular-nums">
                  {language === 'bn' ? `দৃশ্য ${sceneIndex + 1}/${lesson.scenes.length}` : `Scene ${sceneIndex + 1}/${lesson.scenes.length}`} · {lesson.title}
                </div>
                <div className="font-display text-sm font-semibold text-[#18181B]">{scene.title}</div>
              </div>

              {/* Optional Equation Overlay */}
              {scene.equation && (
                <div
                  className={`pointer-events-none absolute top-4 right-4 hidden sm:block rounded-xl border px-3 py-2 font-mono text-xs font-medium tabular-nums shadow-sm ${
                    darkScene
                      ? 'border-white/20 bg-slate-900/90 text-sky-200'
                      : 'border-[#C7D2FE] bg-white/95 text-[#312E81]'
                  }`}
                >
                  {scene.equation}
                </div>
              )}

              {/* Generating overlay */}
              {isGenerating && (
                <div className="absolute inset-0 z-20 flex flex-col items-center justify-center bg-[#F7F6F2]/92 px-6 text-center">
                  <div className="font-display text-lg font-semibold text-[#18181B]">
                    {language === 'bn'
                      ? 'আপনার প্রশ্নের জন্য অ্যানিমেটেড ৩ডি ভিডিও তৈরি হচ্ছে...'
                      : 'Directing your animated 3D video lesson...'}
                  </div>
                  <p className="mt-1.5 max-w-md text-xs text-[#52525B]">
                    {language === 'bn'
                      ? 'এআই প্রতিটি দৃশ্য, ৩ডি মডেল, কণার প্রবাহ এবং ভয়েস স্ক্রিপ্ট সাজাচ্ছে।'
                      : 'Building custom scenes, 3D motion paths, equations, and voiceover narration.'}
                  </p>
                </div>
              )}

              {/* Subtitle / Narration Bar */}
              <div className="pointer-events-none absolute inset-x-3 bottom-3 rounded-xl bg-[#18181B]/90 px-4 py-2.5 text-center text-xs leading-relaxed text-white shadow-sm sm:inset-x-6 sm:text-sm">
                {scene.narration}
              </div>
            </div>

            {/* Video Timeline Scrubber & Transport Controls */}
            <div className="border-t border-[#E5E3DC] bg-[#FAF9F6] px-4 py-3">
              {/* Progress Bar */}
              <div className="flex items-center gap-3">
                <span className="w-10 font-mono text-[11px] tabular-nums text-[#52525B]">
                  {formatTimeMMSS(currentTime)}
                </span>
                <input
                  type="range"
                  min={0}
                  max={totalDuration}
                  step={0.1}
                  value={Math.min(totalDuration, currentTime)}
                  onChange={(e) => {
                    lastSpokenSceneRef.current = '';
                    setCurrentTime(parseFloat(e.target.value));
                  }}
                  aria-label="Video timeline scrubber"
                  className="studio-slider flex-1"
                />
                <span className="w-10 text-right font-mono text-[11px] tabular-nums text-[#52525B]">
                  {formatTimeMMSS(totalDuration)}
                </span>
              </div>

              {/* Control buttons */}
              <div className="mt-3 flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => jumpToScene(sceneIndex - 1)}
                    aria-label="Previous scene"
                    className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-[#E5E3DC] bg-white text-[#18181B] hover:bg-[#F4F4F5]"
                  >
                    <SkipBack className="h-3.5 w-3.5" />
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      if (currentTime >= totalDuration) {
                        setCurrentTime(0);
                        lastSpokenSceneRef.current = '';
                      }
                      setIsPlaying((p) => !p);
                    }}
                    aria-label={isPlaying ? 'Pause video' : 'Play video'}
                    className="inline-flex h-8 items-center gap-1.5 rounded-lg bg-[#4F46E5] px-3.5 text-xs font-semibold text-white hover:bg-[#4338CA]"
                  >
                    {isPlaying ? <Pause className="h-3.5 w-3.5" /> : <Play className="h-3.5 w-3.5" />}
                    <span>
                      {isPlaying
                        ? language === 'bn'
                          ? 'বিরতি'
                          : 'Pause'
                        : language === 'bn'
                          ? 'চালান'
                          : 'Play'}
                    </span>
                  </button>
                  <button
                    type="button"
                    onClick={() => jumpToScene(sceneIndex + 1)}
                    aria-label="Next scene"
                    className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-[#E5E3DC] bg-white text-[#18181B] hover:bg-[#F4F4F5]"
                  >
                    <SkipForward className="h-3.5 w-3.5" />
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      lastSpokenSceneRef.current = '';
                      setCurrentTime(0);
                      setIsPlaying(true);
                    }}
                    aria-label="Restart video"
                    className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-[#E5E3DC] bg-white text-[#18181B] hover:bg-[#F4F4F5]"
                  >
                    <RotateCcw className="h-3.5 w-3.5" />
                  </button>
                </div>

                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => setPlaybackSpeed((s) => (s === 1 ? 1.25 : s === 1.25 ? 1.5 : s === 1.5 ? 0.75 : 1))}
                    aria-label="Change playback speed"
                    className="rounded-lg border border-[#E5E3DC] bg-white px-2.5 py-1.5 font-mono text-xs font-medium text-[#18181B] tabular-nums hover:bg-[#F4F4F5]"
                  >
                    {playbackSpeed}x
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      const next = !voiceOn;
                      setVoiceOn(next);
                      if (!next && typeof window !== 'undefined' && 'speechSynthesis' in window) {
                        window.speechSynthesis.cancel();
                      } else {
                        lastSpokenSceneRef.current = '';
                      }
                    }}
                    aria-label={voiceOn ? 'Mute voiceover narration' : 'Enable voiceover narration'}
                    className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-[#E5E3DC] bg-white text-[#18181B] hover:bg-[#F4F4F5]"
                  >
                    {voiceOn ? <Volume2 className="h-3.5 w-3.5 text-[#4F46E5]" /> : <VolumeX className="h-3.5 w-3.5 text-[#71717A]" />}
                  </button>
                  <button
                    type="button"
                    disabled={isRecording}
                    onClick={handleRecordWebm}
                    className="inline-flex items-center gap-1.5 rounded-lg border border-[#E5E3DC] bg-white px-3 py-1.5 text-xs font-medium text-[#18181B] hover:bg-[#F4F4F5] disabled:opacity-50 whitespace-nowrap"
                  >
                    <Download className="h-3.5 w-3.5" />
                    <span>
                      {isRecording
                        ? language === 'bn'
                          ? 'রেকর্ড হচ্ছে...'
                          : 'Recording...'
                        : language === 'bn'
                          ? 'ভিডিও সেভ'
                          : 'Save .webm'}
                    </span>
                  </button>
                </div>
              </div>
            </div>
          </div>
        </div>

        {/* Right Side: Scene Chapters & Key Points */}
        <aside className="flex flex-col justify-between rounded-2xl border border-[#E5E3DC] bg-white p-5 lg:col-span-4">
          <div className="space-y-4">
            <div>
              <div className="text-xs text-[#52525B]">
                {language === 'bn' ? 'ভিডিও অধ্যায়সমূহ' : 'Video Chapters'} · {lesson.scenes.length}{' '}
                {language === 'bn' ? 'দৃশ্য' : 'scenes'}
              </div>
              <h1 className="mt-1 font-display text-lg font-semibold text-[#18181B]">{lesson.title}</h1>
              <p className="mt-1 text-xs leading-relaxed text-[#52525B]">{lesson.summary}</p>
            </div>

            <div className="space-y-2">
              {lesson.scenes.map((sc, idx) => {
                const active = idx === sceneIndex;
                return (
                  <button
                    key={sc.id}
                    type="button"
                    onClick={() => jumpToScene(idx)}
                    className={`w-full rounded-xl border p-3 text-left transition-colors ${
                      active
                        ? 'border-[#4F46E5]/40 bg-[#EEF2FF]'
                        : 'border-[#E5E3DC] bg-[#FAF9F6] hover:border-[#C7D2FE]'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className={`text-xs font-semibold ${active ? 'text-[#312E81]' : 'text-[#18181B]'}`}>
                        {sc.title}
                      </span>
                      <span className="font-mono text-[11px] tabular-nums text-[#71717A]">
                        {sc.durationSec}s
                      </span>
                    </div>
                    {active && (
                      <div className="mt-2 h-1 w-full overflow-hidden rounded-full bg-[#C7D2FE]">
                        <div
                          className="h-full bg-[#4F46E5] transition-all duration-100"
                          style={{ width: `${Math.round(sceneProgress * 100)}%` }}
                        />
                      </div>
                    )}
                  </button>
                );
              })}
            </div>

            {scene.keyPoints.length > 0 && (
              <div className="border-t border-[#E5E3DC] pt-4">
                <h2 className="text-xs font-semibold text-[#52525B]">
                  {language === 'bn' ? 'এই দৃশ্যের মূল কথা' : 'Key Points in This Scene'}
                </h2>
                <ul className="mt-2 space-y-1.5 text-xs leading-relaxed text-[#3F3F46]">
                  {scene.keyPoints.map((pt, i) => (
                    <li key={i} className="flex items-start gap-2">
                      <span className="mt-1.5 h-1.5 w-1.5 rounded-full bg-[#4F46E5] shrink-0" />
                      <span>{pt}</span>
                    </li>
                  ))}
                </ul>
              </div>
            )}
          </div>
        </aside>
      </div>
    </div>
  );
}
