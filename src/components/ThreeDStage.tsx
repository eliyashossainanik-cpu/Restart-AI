import { useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { ChevronDown, ChevronUp, Pause, Play, RotateCcw } from 'lucide-react';
import type { CameraPreset, Language, LessonDefinition, ModelId, PartInfo } from '../types/studio';
import { buildEducationalModel, type BuiltModelHandle } from '../three/proceduralModels';
import { createContactShadowTexture } from '../three/proceduralTextures';

interface ThreeDStageProps {
  modelId: ModelId;
  lesson: LessonDefinition;
  language: Language;
  explodeAmount: number;
  onExplodeChange: (value: number) => void;
  cameraPreset: CameraPreset;
  onCameraPresetChange: (preset: CameraPreset) => void;
  selectedPartId: string | null;
  onSelectPart: (partId: string | null) => void;
  compact?: boolean;
}

const CAMERA_POSITIONS: Record<CameraPreset, THREE.Vector3> = {
  default: new THREE.Vector3(0, 3.8, 9.6),
  top: new THREE.Vector3(0, 10.6, 1.8),
  closeup: new THREE.Vector3(1.5, 1.6, 5.4),
  side: new THREE.Vector3(9.4, 2.0, 0.9),
};

export function ThreeDStage({
  modelId,
  lesson,
  language,
  explodeAmount,
  onExplodeChange,
  cameraPreset,
  onCameraPresetChange,
  selectedPartId,
  onSelectPart,
  compact = false,
}: ThreeDStageProps) {
  const mountRef = useRef<HTMLDivElement | null>(null);
  const [isPlaying, setIsPlaying] = useState(true);
  const [controlsCollapsed, setControlsCollapsed] = useState(false);

  const explodeTargetRef = useRef(explodeAmount);
  const playingRef = useRef(isPlaying);
  const cameraTargetRef = useRef<THREE.Vector3 | null>(CAMERA_POSITIONS[cameraPreset].clone());
  const onSelectPartRef = useRef(onSelectPart);
  const swapModelRef = useRef<((id: ModelId) => void) | null>(null);
  const highlightRef = useRef<((partId: string | null) => void) | null>(null);
  const wakeRenderRef = useRef<(() => void) | null>(null);

  useEffect(() => {
    explodeTargetRef.current = explodeAmount;
    wakeRenderRef.current?.();
  }, [explodeAmount]);

  useEffect(() => {
    playingRef.current = isPlaying;
    wakeRenderRef.current?.();
  }, [isPlaying]);

  useEffect(() => {
    cameraTargetRef.current = CAMERA_POSITIONS[cameraPreset].clone();
    wakeRenderRef.current?.();
  }, [cameraPreset]);

  useEffect(() => {
    onSelectPartRef.current = onSelectPart;
  }, [onSelectPart]);

  useEffect(() => {
    swapModelRef.current?.(modelId);
  }, [modelId]);

  useEffect(() => {
    highlightRef.current?.(selectedPartId);
  }, [selectedPartId]);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement) return;
      if (e.key.toLowerCase() === 'h') {
        setControlsCollapsed((prev) => !prev);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, []);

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

    const scene = new THREE.Scene();
    scene.background = new THREE.Color(0xf2f0ea);
    scene.fog = new THREE.Fog(0xf2f0ea, 18, 38);

    const camera = new THREE.PerspectiveCamera(40, width / height, 0.1, 100);
    camera.position.copy(CAMERA_POSITIONS.default);

    const renderer = new THREE.WebGLRenderer({
      antialias: !isSoftwareGl,
      powerPreference: 'high-performance',
    });
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.08;
    renderer.setPixelRatio(isSoftwareGl ? 1 : Math.min(window.devicePixelRatio, 2));
    renderer.shadowMap.enabled = !isSoftwareGl;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    renderer.setSize(width, height, false);
    renderer.domElement.style.width = '100%';
    renderer.domElement.style.height = '100%';
    renderer.domElement.style.display = 'block';
    container.appendChild(renderer.domElement);

    const pmremGenerator = new THREE.PMREMGenerator(renderer);
    const envTex = pmremGenerator.fromScene(new RoomEnvironment(), 0.04).texture;
    scene.environment = envTex;
    pmremGenerator.dispose();

    // Warm key / cool fill / subtle rim studio rig
    const keyLight = new THREE.DirectionalLight(0xfff4e0, 2.2);
    keyLight.position.set(6, 10, 8);
    keyLight.castShadow = !isSoftwareGl;
    keyLight.shadow.mapSize.set(1024, 1024);
    keyLight.shadow.camera.near = 1;
    keyLight.shadow.camera.far = 28;
    keyLight.shadow.camera.left = -7;
    keyLight.shadow.camera.right = 7;
    keyLight.shadow.camera.top = 7;
    keyLight.shadow.camera.bottom = -7;
    keyLight.shadow.bias = -0.0005;
    keyLight.shadow.normalBias = 0.02;
    scene.add(keyLight);

    const hemiLight = new THREE.HemisphereLight(0xdbeafe, 0xe7e5e4, 0.95);
    scene.add(hemiLight);

    const rimLight = new THREE.DirectionalLight(0xc7d2fe, 0.9);
    rimLight.position.set(-7, 5, -6);
    scene.add(rimLight);

    // Subtle studio floor shadow disc
    const shadowTex = createContactShadowTexture();
    const shadowPlane = new THREE.Mesh(
      new THREE.PlaneGeometry(10.5, 10.5),
      new THREE.MeshBasicMaterial({ map: shadowTex, transparent: true, depthWrite: false, opacity: 0.65 })
    );
    shadowPlane.rotation.x = -Math.PI / 2;
    shadowPlane.position.y = -3.1;
    scene.add(shadowPlane);

    const controls = new OrbitControls(camera, renderer.domElement);
    controls.enableDamping = !isSoftwareGl;
    controls.dampingFactor = 0.06;
    controls.minDistance = 2.6;
    controls.maxDistance = 18;
    controls.target.set(0, 0, 0);
    controls.addEventListener('start', () => {
      cameraTargetRef.current = null;
    });

    const maxAnisotropy = renderer.capabilities.getMaxAnisotropy();
    let currentHandle: BuiltModelHandle | null = null;
    let currentExplode = explodeTargetRef.current;

    const applyHighlight = (partId: string | null) => {
      if (!currentHandle) return;
      currentHandle.partMeshes.forEach((meshes, key) => {
        const isHit = Boolean(partId && key === partId);
        meshes.forEach((mesh) => {
          const mat = mesh.material;
          if (mat instanceof THREE.MeshStandardMaterial || mat instanceof THREE.MeshPhysicalMaterial) {
            if (!mesh.userData.baseEmissive) {
              mesh.userData.baseEmissive = mat.emissive.getHex();
              mesh.userData.baseEmissiveIntensity = mat.emissiveIntensity;
            }
            if (isHit) {
              mat.emissive.setHex(0x4f46e5);
              mat.emissiveIntensity = 0.48;
            } else {
              mat.emissive.setHex(mesh.userData.baseEmissive);
              mat.emissiveIntensity = mesh.userData.baseEmissiveIntensity;
            }
          }
        });
      });
    };

    const loadModel = (id: ModelId) => {
      if (currentHandle) {
        scene.remove(currentHandle.group);
        currentHandle.dispose();
        currentHandle = null;
      }
      currentHandle = buildEducationalModel(id, maxAnisotropy);
      scene.add(currentHandle.group);
      applyHighlight(selectedPartId);
      currentHandle.update(0, currentExplode);
    };

    loadModel(modelId);
    swapModelRef.current = loadModel;
    highlightRef.current = applyHighlight;

    // Raycasting on click
    const raycaster = new THREE.Raycaster();
    const pointer = new THREE.Vector2();
    let downX = 0;
    let downY = 0;

    const onPointerDown = (e: PointerEvent) => {
      downX = e.clientX;
      downY = e.clientY;
    };

    const onPointerUp = (e: PointerEvent) => {
      if (Math.hypot(e.clientX - downX, e.clientY - downY) > 6 || !currentHandle) return;
      const rect = renderer.domElement.getBoundingClientRect();
      pointer.x = ((e.clientX - rect.left) / rect.width) * 2 - 1;
      pointer.y = -((e.clientY - rect.top) / rect.height) * 2 + 1;
      raycaster.setFromCamera(pointer, camera);
      const hits = raycaster.intersectObjects(currentHandle.group.children, true);
      const hitWithPart = hits.find((h) => typeof h.object.userData.partId === 'string');
      if (hitWithPart) {
        onSelectPartRef.current(hitWithPart.object.userData.partId);
      }
    };

    renderer.domElement.addEventListener('pointerdown', onPointerDown);
    renderer.domElement.addEventListener('pointerup', onPointerUp);

    // Resize observer
    const resizeObserver = new ResizeObserver(() => {
      const w = Math.max(container.clientWidth, 240);
      const h = Math.max(container.clientHeight, 220);
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
      renderer.setSize(w, h, false);
    });
    resizeObserver.observe(container);

    // Render loop honoring software-GL afterDraw pacing
    let disposed = false;
    let frameId = 0;
    let elapsed = 0;
    let lastTime = performance.now();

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

    const _tempPos = new THREE.Vector3();

    const tick = () => {
      if (disposed) return;
      const now = performance.now();
      const dt = Math.min(0.05, Math.max(0.001, (now - lastTime) / 1000));
      lastTime = now;

      if (playingRef.current) {
        elapsed += dt;
      }

      currentExplode = THREE.MathUtils.damp(currentExplode, explodeTargetRef.current, 6, dt);

      if (currentHandle) {
        currentHandle.update(elapsed, currentExplode);
        for (const item of currentHandle.explodables) {
          _tempPos.copy(item.basePos).addScaledVector(item.offset, currentExplode);
          item.object.position.copy(_tempPos);
        }
      }

      if (cameraTargetRef.current) {
        camera.position.x = THREE.MathUtils.damp(camera.position.x, cameraTargetRef.current.x, 5, dt);
        camera.position.y = THREE.MathUtils.damp(camera.position.y, cameraTargetRef.current.y, 5, dt);
        camera.position.z = THREE.MathUtils.damp(camera.position.z, cameraTargetRef.current.z, 5, dt);
        if (camera.position.distanceTo(cameraTargetRef.current) < 0.04) {
          cameraTargetRef.current = null;
        }
      }

      controls.update();
      renderer.render(scene, camera);

      if (isSoftwareGl) {
        afterDraw(tick);
      } else {
        frameId = requestAnimationFrame(tick);
      }
    };

    wakeRenderRef.current = () => {
      // Continuous loop is already active; nothing extra needed
    };

    tick();

    return () => {
      disposed = true;
      cancelAnimationFrame(frameId);
      clearTimeout(frameId);
      resizeObserver.disconnect();
      renderer.domElement.removeEventListener('pointerdown', onPointerDown);
      renderer.domElement.removeEventListener('pointerup', onPointerUp);
      controls.dispose();
      if (currentHandle) currentHandle.dispose();
      shadowTex.dispose();
      envTex.dispose();
      renderer.dispose();
      if (renderer.domElement.parentNode === container) {
        container.removeChild(renderer.domElement);
      }
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const activePart: PartInfo | undefined = lesson.parts.find((p) => p.id === selectedPartId);

  return (
    <div
      className={`relative w-full overflow-hidden rounded-xl border border-[#D8CEBB] bg-[#0B1018] ${
        compact ? 'h-[360px] lg:h-[520px]' : 'h-[400px] lg:h-[520px]'
      }`}
    >
      {/* Dedicated isolated WebGL canvas container */}
      <div
        ref={mountRef}
        data-testid="three-canvas-stage"
        className="h-full w-full cursor-grab active:cursor-grabbing"
        aria-label={language === 'bn' ? 'ইন্টারেক্টিভ ৩ডি মডেল ভিউপোর্ট' : 'Interactive 3D model viewport'}
      />

      {/* Minimal Top-Left Title Label + Selected Part Callout Stack (never collides with bottom dock) */}
      <div className="pointer-events-none absolute top-4 left-4 flex max-w-[280px] flex-col gap-2">
        <div className="rounded-xl border border-[#D8CEBB] bg-[#FBF8F1]/95 px-3.5 py-2 shadow-sm">
          <div className="text-[11px] font-medium text-[#7A6F5E]">
            {lesson.category[language]} · {language === 'bn' ? 'অংশে ক্লিক করুন' : 'Click any part'}
          </div>
          <div className="font-display text-sm font-bold text-[#231F1B]">
            {lesson.title[language]}
          </div>
        </div>

        {activePart && (
          <div className="pointer-events-auto rounded-xl border border-[#A6382C]/45 bg-[#FBF8F1]/95 p-3 shadow-sm">
            <div className="flex items-start justify-between gap-2">
              <div className="flex items-center gap-2">
                <span
                  className="inline-block h-2.5 w-2.5 rounded-full shrink-0"
                  style={{ backgroundColor: activePart.color }}
                  aria-hidden="true"
                />
                <span className="text-xs font-bold text-[#231F1B]">{activePart.label[language]}</span>
              </div>
              <button
                type="button"
                onClick={() => onSelectPart(null)}
                aria-label={language === 'bn' ? 'বিবরণ বন্ধ করুন' : 'Close part info'}
                className="text-[11px] font-semibold text-[#A6382C] hover:text-[#882C22] whitespace-nowrap shrink-0"
              >
                {language === 'bn' ? 'বন্ধ' : 'Close'}
              </button>
            </div>
            <p className="mt-1 text-[11px] leading-relaxed text-[#4E453B]">{activePart.role[language]}</p>
          </div>
        )}
      </div>

      {/* Collapsible Unified Bottom Control Dock */}
      <div className="pointer-events-none absolute inset-x-0 bottom-4 flex flex-col items-center px-3">
        <button
          type="button"
          onClick={() => setControlsCollapsed((prev) => !prev)}
          aria-expanded={!controlsCollapsed}
          aria-label={controlsCollapsed ? 'Show 3D controls' : 'Hide 3D controls'}
          className="pointer-events-auto mb-1.5 inline-flex items-center gap-1.5 rounded-t-lg border border-b-0 border-[#D8CEBB] bg-[#FBF8F1]/95 px-3 py-1 text-[11px] font-semibold text-[#5B4F40] hover:text-[#231F1B] shadow-sm whitespace-nowrap shrink-0"
        >
          {controlsCollapsed ? <ChevronUp className="h-3.5 w-3.5" /> : <ChevronDown className="h-3.5 w-3.5" />}
          <span>
            {controlsCollapsed
              ? language === 'bn'
                ? 'কন্ট্রোল দেখান'
                : 'Show Controls'
              : language === 'bn'
                ? 'কন্ট্রোল লুকান'
                : 'Hide Controls'}
          </span>
        </button>

        {!controlsCollapsed && (
          <div className="pointer-events-auto flex w-full max-w-[740px] flex-wrap items-center justify-between gap-3 rounded-xl border border-[#D8CEBB] bg-[#FBF8F1]/95 px-4 py-2.5 shadow-sm">
            {/* Explode slider */}
            <label className="flex min-w-[165px] flex-1 items-center gap-2.5 text-xs font-semibold text-[#231F1B]">
              <span className="whitespace-nowrap shrink-0">
                {language === 'bn' ? 'আলাদা করুন' : 'Explode'}
              </span>
              <input
                type="range"
                min={0}
                max={1}
                step={0.05}
                value={explodeAmount}
                onChange={(e) => onExplodeChange(parseFloat(e.target.value))}
                aria-label="Explode model layers"
                className="studio-slider flex-1"
              />
              <span className="w-9 text-right font-mono text-[11px] font-semibold tabular-nums text-[#A6382C]">
                {Math.round(explodeAmount * 100)}%
              </span>
            </label>

            {/* Camera presets */}
            <div className="flex items-center gap-1 rounded-lg border border-[#D8CEBB] bg-[#ECE5D5] p-1">
              {(['default', 'top', 'closeup', 'side'] as CameraPreset[]).map((preset) => {
                const labels: Record<CameraPreset, { en: string; bn: string }> = {
                  default: { en: '3D', bn: '৩ডি' },
                  top: { en: 'Top', bn: 'উপর' },
                  closeup: { en: 'Zoom', bn: 'জুম' },
                  side: { en: 'Side', bn: 'পাশ' },
                };
                const active = cameraPreset === preset;
                return (
                  <button
                    key={preset}
                    type="button"
                    onClick={() => onCameraPresetChange(preset)}
                    className={`rounded-md px-2.5 py-1 text-xs font-semibold transition-colors whitespace-nowrap shrink-0 ${
                      active ? 'bg-[#231F1B] text-[#FBF8F1] shadow-sm' : 'text-[#5B4F40] hover:text-[#231F1B]'
                    }`}
                  >
                    {labels[preset][language]}
                  </button>
                );
              })}
            </div>

            {/* Motion & Reset */}
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={() => setIsPlaying((p) => !p)}
                aria-label={isPlaying ? 'Pause rotation' : 'Play rotation'}
                className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-[#C6B9A0] bg-[#F6F1E5] text-[#231F1B] hover:border-[#A6382C] hover:text-[#A6382C]"
              >
                {isPlaying ? <Pause className="h-3.5 w-3.5" /> : <Play className="h-3.5 w-3.5" />}
              </button>
              <button
                type="button"
                onClick={() => {
                  onExplodeChange(0);
                  onCameraPresetChange('default');
                  onSelectPart(null);
                }}
                aria-label="Reset 3D view"
                className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-[#C6B9A0] bg-[#F6F1E5] text-[#231F1B] hover:border-[#A6382C] hover:text-[#A6382C]"
              >
                <RotateCcw className="h-3.5 w-3.5" />
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
