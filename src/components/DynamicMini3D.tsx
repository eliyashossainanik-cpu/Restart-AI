import { useEffect, useRef } from 'react';
import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import type { VideoScene } from '../types/videoLesson';
import { buildDynamicVideoScene } from '../three/dynamicSceneBuilder';

interface DynamicMini3DProps {
  scene: VideoScene;
  isPlaying: boolean;
  className?: string;
}

const CAMERA_PRESETS: Record<string, [number, number, number]> = {
  hero: [0, 2.2, 7.6],
  orbit: [4.5, 2.8, 6.2],
  top: [0.1, 7.6, 2.9],
  closeup: [0, 1.15, 6.2],
  side: [7.0, 1.4, 2.4],
};

export function DynamicMini3D({ scene, isPlaying, className = 'h-[336px]' }: DynamicMini3DProps) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const playingRef = useRef(isPlaying);
  playingRef.current = isPlaying;

  useEffect(() => {
    const container = containerRef.current;
    if (!container) return;

    const width = Math.max(240, container.clientWidth);
    const height = Math.max(180, container.clientHeight);

    const renderer = new THREE.WebGLRenderer({
      antialias: true,
      alpha: false,
      preserveDrawingBuffer: true,
    });
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    renderer.setSize(width, height, false);
    renderer.domElement.style.width = '100%';
    renderer.domElement.style.height = '100%';
    renderer.domElement.style.display = 'block';
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.15;
    container.innerHTML = '';
    container.appendChild(renderer.domElement);

    const threeScene = new THREE.Scene();
    const bgHex = scene.backdropColor || '#090D16';
    threeScene.background = new THREE.Color(bgHex);
    const isDark = (() => {
      const clean = bgHex.replace('#', '');
      if (clean.length !== 6) return true;
      const r = parseInt(clean.slice(0, 2), 16);
      const g = parseInt(clean.slice(2, 4), 16);
      const b = parseInt(clean.slice(4, 6), 16);
      return 0.299 * r + 0.587 * g + 0.114 * b < 120;
    })();
    threeScene.fog = new THREE.FogExp2(bgHex, isDark ? 0.022 : 0.015);

    const camera = new THREE.PerspectiveCamera(40, width / height, 0.1, 100);
    const targetCam = CAMERA_PRESETS[scene.cameraAngle] || CAMERA_PRESETS.hero;
    camera.position.set(targetCam[0], targetCam[1], targetCam[2]);

    const controls = new OrbitControls(camera, renderer.domElement);
    controls.enableDamping = true;
    controls.dampingFactor = 0.07;
    controls.minDistance = 2.8;
    controls.maxDistance = 15;
    controls.target.set(0, 0.1, 0);

    // Three-point cinema lighting
    threeScene.add(new THREE.HemisphereLight(isDark ? '#BAE6FD' : '#FFFFFF', isDark ? '#020617' : '#CBD5E1', 0.95));
    const keyLight = new THREE.DirectionalLight('#FFFFFF', 1.65);
    keyLight.position.set(6, 7, 6);
    threeScene.add(keyLight);
    const rimLight = new THREE.DirectionalLight('#38BDF8', isDark ? 1.35 : 0.55);
    rimLight.position.set(-6, 3, -5);
    threeScene.add(rimLight);
    const fillLight = new THREE.PointLight('#6366F1', isDark ? 0.9 : 0.25, 22);
    fillLight.position.set(0, -3, 4);
    threeScene.add(fillLight);

    // Subtle horizon ring grid (replaces ugly square wireframe box feel)
    const floorGrid = new THREE.GridHelper(
      14,
      18,
      isDark ? '#1E293B' : '#CBD5E1',
      isDark ? '#111827' : '#E2E8F0'
    );
    floorGrid.position.y = -2.35;
    threeScene.add(floorGrid);

    const built = buildDynamicVideoScene(scene);
    threeScene.add(built.group);

    let disposed = false;
    let rafId = 0;
    let lastTime = performance.now();
    let elapsed = 0;

    const gl = renderer.getContext();
    const dbg = gl.getExtension('WEBGL_debug_renderer_info');
    const rendererStr = dbg ? String(gl.getParameter(dbg.UNMASKED_RENDERER_WEBGL)) : '';
    const isSoftwareGl = /swiftshader|llvmpipe|software/i.test(rendererStr);

    const renderFrame = (now: number) => {
      if (disposed) return;
      const dt = Math.min(0.06, (now - lastTime) / 1000);
      lastTime = now;
      if (playingRef.current) {
        elapsed += dt;
      }
      built.update(elapsed);
      controls.update();
      renderer.render(threeScene, camera);

      if (isSoftwareGl) {
        window.setTimeout(() => {
          if (!disposed) rafId = requestAnimationFrame(renderFrame);
        }, 80);
      } else {
        rafId = requestAnimationFrame(renderFrame);
      }
    };

    rafId = requestAnimationFrame(renderFrame);

    const handleResize = () => {
      if (!container || disposed) return;
      const nw = Math.max(200, container.clientWidth);
      const nh = Math.max(160, container.clientHeight);
      camera.aspect = nw / nh;
      camera.updateProjectionMatrix();
      renderer.setSize(nw, nh, false);
    };
    window.addEventListener('resize', handleResize);

    return () => {
      disposed = true;
      cancelAnimationFrame(rafId);
      window.removeEventListener('resize', handleResize);
      controls.dispose();
      built.dispose();
      renderer.dispose();
    };
  }, [scene]);

  return (
    <div className={`relative w-full overflow-hidden rounded-xl border border-[#222630] bg-[#070A10] ${className}`}>
      <div ref={containerRef} className="h-full w-full" />
      <div className="pointer-events-none absolute top-2.5 left-2.5 rounded-md border border-white/10 bg-black/55 px-2 py-0.5 font-mono text-[10px] font-semibold tracking-wide text-[#7DD3FC]">
        3D · {scene.cameraAngle.toUpperCase()}
      </div>
      <div className="pointer-events-none absolute bottom-2 right-2 rounded-md border border-white/10 bg-black/50 px-2 py-0.5 text-[10px] text-white/75">
        Drag to rotate · Scroll to zoom
      </div>
    </div>
  );
}
