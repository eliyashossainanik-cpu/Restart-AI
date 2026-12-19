import * as THREE from 'three';
import type { VideoScene, VideoSceneObject } from '../types/videoLesson';
import { createEarthTexture, createSunTexture } from './proceduralTextures';

export interface BuiltDynamicSceneHandle {
  group: THREE.Group;
  update: (elapsed: number) => void;
  dispose: () => void;
}

function createSolarPanelTexture(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 128;
  const ctx = canvas.getContext('2d')!;
  const grad = ctx.createLinearGradient(0, 0, 256, 128);
  grad.addColorStop(0, '#0F2B6B');
  grad.addColorStop(0.5, '#1D4ED8');
  grad.addColorStop(1, '#1E3A8A');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 256, 128);

  ctx.strokeStyle = 'rgba(147, 197, 253, 0.72)';
  ctx.lineWidth = 2;
  for (let x = 0; x <= 256; x += 32) {
    ctx.beginPath();
    ctx.moveTo(x, 0);
    ctx.lineTo(x, 128);
    ctx.stroke();
  }
  for (let y = 0; y <= 128; y += 32) {
    ctx.beginPath();
    ctx.moveTo(0, y);
    ctx.lineTo(256, y);
    ctx.stroke();
  }
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.35)';
  ctx.lineWidth = 1;
  for (let y = 16; y < 128; y += 32) {
    ctx.beginPath();
    ctx.moveTo(0, y);
    ctx.lineTo(256, y);
    ctx.stroke();
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

function createCloudBandTexture(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 256;
  const ctx = canvas.getContext('2d')!;
  ctx.clearRect(0, 0, 512, 256);
  for (let i = 0; i < 65; i += 1) {
    const x = (i * 89) % 512;
    const y = 24 + ((i * 47) % 208);
    const rx = 20 + (i % 28);
    const ry = 5 + (i % 9);
    const grad = ctx.createRadialGradient(x, y, 2, x, y, rx);
    grad.addColorStop(0, 'rgba(255,255,255,0.42)');
    grad.addColorStop(1, 'rgba(255,255,255,0)');
    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.ellipse(x, y, rx, ry, 0, 0, Math.PI * 2);
    ctx.fill();
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.needsUpdate = true;
  return tex;
}

function createGlowSprite(colorHex: string, scale: number, opacity = 0.48): { sprite: THREE.Sprite; texture: THREE.CanvasTexture } {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 256;
  const ctx = canvas.getContext('2d')!;
  const grad = ctx.createRadialGradient(128, 128, 8, 128, 128, 124);
  const c = new THREE.Color(colorHex);
  const rgb = `${Math.round(c.r * 255)}, ${Math.round(c.g * 255)}, ${Math.round(c.b * 255)}`;
  grad.addColorStop(0, `rgba(${rgb}, ${opacity})`);
  grad.addColorStop(0.45, `rgba(${rgb}, ${opacity * 0.42})`);
  grad.addColorStop(1, `rgba(${rgb}, 0)`);
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 256, 256);

  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  const mat = new THREE.SpriteMaterial({
    map: texture,
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
  });
  const sprite = new THREE.Sprite(mat);
  sprite.scale.set(scale, scale, 1);
  return { sprite, texture };
}

function createLabelSprite(text: string, darkBackdrop: boolean): { sprite: THREE.Sprite; texture: THREE.CanvasTexture } {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 96;
  const ctx = canvas.getContext('2d')!;
  ctx.clearRect(0, 0, canvas.width, canvas.height);

  ctx.font = '600 26px "Hind Siliguri", "Bricolage Grotesque", sans-serif';
  const measured = Math.min(430, Math.max(108, ctx.measureText(text).width + 42));
  const x = (canvas.width - measured) / 2;
  const y = 18;
  const h = 58;
  const r = 16;

  ctx.fillStyle = darkBackdrop ? 'rgba(9, 10, 14, 0.84)' : 'rgba(255, 255, 255, 0.94)';
  ctx.strokeStyle = darkBackdrop ? 'rgba(56, 189, 248, 0.48)' : 'rgba(24, 24, 27, 0.16)';
  ctx.lineWidth = 2.5;
  ctx.beginPath();
  ctx.roundRect(x, y, measured, h, r);
  ctx.fill();
  ctx.stroke();

  ctx.fillStyle = darkBackdrop ? '#F8FAFC' : '#0F172A';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(text, canvas.width / 2, y + h / 2 + 1, measured - 24);

  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.needsUpdate = true;

  const mat = new THREE.SpriteMaterial({ map: texture, transparent: true, depthTest: false });
  const sprite = new THREE.Sprite(mat);
  sprite.scale.set(2.2, 0.41, 1);
  sprite.renderOrder = 20;
  return { sprite, texture };
}

function isDarkHex(hex: string): boolean {
  const clean = hex.replace('#', '');
  if (clean.length !== 6) return true;
  const r = parseInt(clean.slice(0, 2), 16);
  const g = parseInt(clean.slice(2, 4), 16);
  const b = parseInt(clean.slice(4, 6), 16);
  return 0.299 * r + 0.587 * g + 0.114 * b < 120;
}

function buildCompositeShape(
  obj: VideoSceneObject,
  textures: THREE.Texture[]
): {
  visual: THREE.Object3D;
  labelOffsetY: number;
  waveGeo?: THREE.PlaneGeometry;
  waveBaseY?: Float32Array;
  cloudLayer?: THREE.Mesh;
} {
  const color = new THREE.Color(obj.color);
  const opacity = obj.opacity ?? 1;
  const isTransparent = opacity < 0.99;

  // Smart realistic upgrade for Earth spheres even if AI emits plain shape: 'sphere' with label containing earth/পৃথিবী
  const lowerLabel = obj.label.toLowerCase();
  const isEarthLike = obj.shape === 'earth' || (obj.shape === 'sphere' && /earth|পৃথিবী|planet|globe/.test(lowerLabel));
  const isSunLike = obj.shape === 'sun' || (obj.shape === 'sphere' && /sun|সূর্য|star|নক্ষত্র/.test(lowerLabel));
  const isSatLike = obj.shape === 'satellite' || (obj.shape === 'box' && /sat|স্যাটেলাইট/.test(lowerLabel));

  if (isEarthLike) {
    const group = new THREE.Group();
    const earthTex = createEarthTexture(4);
    const cloudTex = createCloudBandTexture();
    textures.push(earthTex, cloudTex);

    const earthMesh = new THREE.Mesh(
      new THREE.SphereGeometry(0.75, 40, 32),
      new THREE.MeshPhysicalMaterial({
        map: earthTex,
        roughness: 0.56,
        metalness: 0.08,
        clearcoat: 0.22,
        clearcoatRoughness: 0.45,
      })
    );
    group.add(earthMesh);

    const cloudLayer = new THREE.Mesh(
      new THREE.SphereGeometry(0.77, 36, 28),
      new THREE.MeshStandardMaterial({
        map: cloudTex,
        transparent: true,
        opacity: 0.65,
        depthWrite: false,
      })
    );
    group.add(cloudLayer);

    // Subtle glowing blue atmospheric halo
    const glow = createGlowSprite('#38BDF8', 2.45, 0.36);
    textures.push(glow.texture);
    group.add(glow.sprite);

    return { visual: group, labelOffsetY: 1.08, cloudLayer };
  }

  if (isSunLike) {
    const group = new THREE.Group();
    const sunTex = createSunTexture(4);
    textures.push(sunTex);
    const mesh = new THREE.Mesh(
      new THREE.SphereGeometry(0.72, 36, 28),
      new THREE.MeshStandardMaterial({
        map: sunTex,
        emissive: new THREE.Color('#F59E0B'),
        emissiveMap: sunTex,
        emissiveIntensity: 1.15,
        roughness: 0.4,
      })
    );
    group.add(mesh);
    const halo = createGlowSprite('#FBBF24', 2.9, 0.58);
    textures.push(halo.texture);
    group.add(halo.sprite);
    return { visual: group, labelOffsetY: 1.05 };
  }

  if (isSatLike) {
    const group = new THREE.Group();
    const panelTex = createSolarPanelTexture();
    textures.push(panelTex);

    // Gold MLI thermal foil core bus
    const bus = new THREE.Mesh(
      new THREE.CylinderGeometry(0.28, 0.28, 0.5, 8),
      new THREE.MeshStandardMaterial({
        color: '#F59E0B',
        metalness: 0.88,
        roughness: 0.22,
        emissive: '#78350F',
        emissiveIntensity: 0.2,
      })
    );
    bus.rotation.z = Math.PI / 2;
    group.add(bus);

    // Metallic connector truss
    const boom = new THREE.Mesh(
      new THREE.CylinderGeometry(0.03, 0.03, 2.2, 8),
      new THREE.MeshStandardMaterial({ color: '#CBD5E1', metalness: 0.85, roughness: 0.25 })
    );
    boom.rotation.z = Math.PI / 2;
    group.add(boom);

    // Left & Right gridded deep-blue solar array wings
    const wingMat = new THREE.MeshPhysicalMaterial({
      map: panelTex,
      metalness: 0.55,
      roughness: 0.2,
      clearcoat: 0.6,
      side: THREE.DoubleSide,
    });
    const wingGeo = new THREE.BoxGeometry(0.86, 0.03, 0.46);
    const leftWing = new THREE.Mesh(wingGeo, wingMat);
    leftWing.position.set(-0.76, 0, 0);
    const rightWing = new THREE.Mesh(wingGeo, wingMat);
    rightWing.position.set(0.76, 0, 0);
    group.add(leftWing, rightWing);

    // White parabolic communications dish facing downward
    const dishMat = new THREE.MeshStandardMaterial({
      color: '#F8FAFC',
      metalness: 0.3,
      roughness: 0.35,
      side: THREE.DoubleSide,
    });
    const dish = new THREE.Mesh(
      new THREE.SphereGeometry(0.22, 20, 12, 0, Math.PI * 2, Math.PI * 0.58, Math.PI * 0.42),
      dishMat
    );
    dish.position.set(0, -0.22, 0);
    group.add(dish);

    // Status beacon
    const beacon = new THREE.Mesh(
      new THREE.SphereGeometry(0.055, 10, 10),
      new THREE.MeshBasicMaterial({ color: '#38BDF8' })
    );
    beacon.position.set(0, 0.26, 0);
    group.add(beacon);

    // Tilt slightly for dynamic hero silhouette
    group.rotation.set(0.18, -0.28, 0.08);
    return { visual: group, labelOffsetY: 0.68 };
  }

  if (obj.shape === 'rocket') {
    const group = new THREE.Group();
    const hullMat = new THREE.MeshPhysicalMaterial({
      color: '#F1F5F9',
      metalness: 0.45,
      roughness: 0.28,
      clearcoat: 0.4,
    });
    const body = new THREE.Mesh(new THREE.CylinderGeometry(0.26, 0.3, 1.45, 24), hullMat);
    group.add(body);

    const stripe = new THREE.Mesh(
      new THREE.CylinderGeometry(0.282, 0.286, 0.22, 24),
      new THREE.MeshStandardMaterial({ color: '#38BDF8', metalness: 0.3, roughness: 0.3 })
    );
    stripe.position.y = 0.22;
    group.add(stripe);

    const nose = new THREE.Mesh(
      new THREE.ConeGeometry(0.26, 0.62, 24),
      new THREE.MeshStandardMaterial({ color: '#EF4444', metalness: 0.25, roughness: 0.32 })
    );
    nose.position.y = 1.03;
    group.add(nose);

    const nozzle = new THREE.Mesh(
      new THREE.CylinderGeometry(0.14, 0.24, 0.26, 20),
      new THREE.MeshStandardMaterial({ color: '#334155', metalness: 0.85, roughness: 0.25 })
    );
    nozzle.position.y = -0.84;
    group.add(nozzle);

    // 4 sleek swept fins
    const finMat = new THREE.MeshStandardMaterial({ color: '#DC2626', metalness: 0.3, roughness: 0.35 });
    for (let i = 0; i < 4; i += 1) {
      const fin = new THREE.Mesh(new THREE.BoxGeometry(0.04, 0.48, 0.34), finMat);
      const ang = (i * Math.PI) / 2;
      fin.position.set(Math.sin(ang) * 0.36, -0.56, Math.cos(ang) * 0.36);
      fin.rotation.y = ang;
      group.add(fin);
    }

    // Glowing exhaust plume
    const flame = new THREE.Mesh(
      new THREE.ConeGeometry(0.19, 0.72, 16),
      new THREE.MeshBasicMaterial({ color: '#F97316', transparent: true, opacity: 0.88 })
    );
    flame.rotation.x = Math.PI;
    flame.position.y = -1.3;
    group.add(flame);

    const innerFlame = new THREE.Mesh(
      new THREE.ConeGeometry(0.1, 0.48, 12),
      new THREE.MeshBasicMaterial({ color: '#FEF08A' })
    );
    innerFlame.rotation.x = Math.PI;
    innerFlame.position.y = -1.16;
    group.add(innerFlame);

    return { visual: group, labelOffsetY: 1.55 };
  }

  if (obj.shape === 'station') {
    const group = new THREE.Group();
    const base = new THREE.Mesh(
      new THREE.CylinderGeometry(0.18, 0.28, 0.42, 12),
      new THREE.MeshStandardMaterial({ color: '#E2E8F0', metalness: 0.25, roughness: 0.45 })
    );
    group.add(base);
    const dish = new THREE.Mesh(
      new THREE.SphereGeometry(0.32, 20, 12, 0, Math.PI * 2, 0, Math.PI * 0.46),
      new THREE.MeshStandardMaterial({ color: '#F8FAFC', side: THREE.DoubleSide, roughness: 0.3 })
    );
    dish.position.set(0, 0.34, 0);
    dish.rotation.set(Math.PI - 0.55, 0, -0.35);
    group.add(dish);
    const spike = new THREE.Mesh(
      new THREE.CylinderGeometry(0.015, 0.02, 0.28, 8),
      new THREE.MeshStandardMaterial({ color: '#38BDF8', emissive: '#0284C7', emissiveIntensity: 0.8 })
    );
    spike.position.set(0.08, 0.36, 0.14);
    spike.rotation.z = -0.3;
    group.add(spike);
    return { visual: group, labelOffsetY: 0.82 };
  }

  // Razor-thin glowing horizontal orbit ring (never a chunky upright donut!)
  if (obj.shape === 'orbit_ring' || obj.shape === 'torus' || obj.shape === 'ring') {
    const group = new THREE.Group();
    const radius = obj.shape === 'ring' ? 0.92 : 1.0;
    const tubeRadius = obj.shape === 'ring' ? 0.008 : 0.009;
    const ringGeo = new THREE.TorusGeometry(radius, tubeRadius, 12, 112);
    const ringMat = new THREE.MeshBasicMaterial({
      color,
      transparent: true,
      opacity: Math.min(0.92, opacity),
    });
    const ringMesh = new THREE.Mesh(ringGeo, ringMat);
    ringMesh.rotation.x = Math.PI / 2;
    group.add(ringMesh);

    // Subtle secondary glow ring
    const haloRing = new THREE.Mesh(
      new THREE.TorusGeometry(radius, tubeRadius * 2.1, 8, 112),
      new THREE.MeshBasicMaterial({
        color,
        transparent: true,
        opacity: 0.13,
        depthWrite: false,
      })
    );
    haloRing.rotation.x = Math.PI / 2;
    group.add(haloRing);

    return { visual: group, labelOffsetY: 0.36 };
  }

  if (obj.shape === 'leaf') {
    const group = new THREE.Group();
    const leafGeo = new THREE.SphereGeometry(0.75, 24, 14);
    leafGeo.scale(1.45, 0.08, 0.72);
    const leafMesh = new THREE.Mesh(
      leafGeo,
      new THREE.MeshPhysicalMaterial({
        color: '#22C55E',
        roughness: 0.42,
        clearcoat: 0.35,
      })
    );
    group.add(leafMesh);
    const midrib = new THREE.Mesh(
      new THREE.CylinderGeometry(0.022, 0.032, 2.0, 8),
      new THREE.MeshStandardMaterial({ color: '#14532D' })
    );
    midrib.rotation.z = Math.PI / 2;
    midrib.position.y = 0.06;
    group.add(midrib);
    return { visual: group, labelOffsetY: 0.6 };
  }

  if (obj.shape === 'atom') {
    const group = new THREE.Group();
    const nucleus = new THREE.Mesh(
      new THREE.SphereGeometry(0.28, 24, 24),
      new THREE.MeshStandardMaterial({ color: '#EF4444', emissive: '#B91C1C', emissiveIntensity: 0.45 })
    );
    group.add(nucleus);
    const ringColors = ['#38BDF8', '#A78BFA', '#34D399'];
    ringColors.forEach((rc, i) => {
      const t = new THREE.Mesh(
        new THREE.TorusGeometry(0.95, 0.02, 10, 64),
        new THREE.MeshBasicMaterial({ color: rc, transparent: true, opacity: 0.85 })
      );
      t.rotation.set(i * 0.8 + 0.4, i * 1.1, 0.2);
      group.add(t);
    });
    return { visual: group, labelOffsetY: 1.18 };
  }

  const mat = new THREE.MeshPhysicalMaterial({
    color,
    roughness: obj.emissive ? 0.28 : 0.42,
    metalness: obj.emissive ? 0.12 : 0.18,
    clearcoat: 0.35,
    transparent: isTransparent,
    opacity,
    ...(obj.emissive ? { emissive: color, emissiveIntensity: 0.52 } : {}),
  });

  if (obj.shape === 'cloud') {
    const cloud = new THREE.Group();
    const puffs: [number, number, number, number][] = [
      [0, 0.1, 0, 0.62],
      [-0.5, -0.05, 0.05, 0.45],
      [0.5, -0.04, -0.05, 0.45],
      [-0.24, 0.3, 0.08, 0.4],
      [0.26, 0.26, -0.08, 0.38],
    ];
    puffs.forEach(([px, py, pz, r]) => {
      const m = new THREE.Mesh(new THREE.SphereGeometry(r, 20, 16), mat);
      m.position.set(px, py, pz);
      cloud.add(m);
    });
    return { visual: cloud, labelOffsetY: 0.96 };
  }

  if (obj.shape === 'wave') {
    const waveGeo = new THREE.PlaneGeometry(3.2, 2.0, 20, 12);
    waveGeo.rotateX(-Math.PI / 2);
    const waveBaseY = new Float32Array(waveGeo.attributes.position.count);
    for (let i = 0; i < waveBaseY.length; i += 1) {
      waveBaseY[i] = waveGeo.attributes.position.getY(i);
    }
    const waveMat = new THREE.MeshPhysicalMaterial({
      color,
      roughness: 0.2,
      metalness: 0.12,
      clearcoat: 0.65,
      transparent: true,
      opacity: Math.max(0.75, opacity),
      side: THREE.DoubleSide,
    });
    const mesh = new THREE.Mesh(waveGeo, waveMat);
    return { visual: mesh, labelOffsetY: 0.58, waveGeo, waveBaseY };
  }

  let geo: THREE.BufferGeometry;
  let labelOffsetY = 0.95;
  switch (obj.shape) {
    case 'box':
      geo = new THREE.BoxGeometry(0.95, 0.95, 0.95);
      labelOffsetY = 0.85;
      break;
    case 'cylinder':
      geo = new THREE.CylinderGeometry(0.42, 0.42, 1.15, 24);
      labelOffsetY = 0.92;
      break;
    case 'cone':
      geo = new THREE.ConeGeometry(0.5, 1.15, 24);
      labelOffsetY = 0.92;
      break;
    case 'capsule':
      geo = new THREE.CapsuleGeometry(0.36, 0.65, 10, 20);
      labelOffsetY = 0.96;
      break;
    case 'octahedron':
      geo = new THREE.OctahedronGeometry(0.62, 0);
      labelOffsetY = 0.92;
      break;
    case 'sphere':
    default:
      geo = new THREE.SphereGeometry(0.62, 32, 24);
      labelOffsetY = 0.92;
      break;
  }

  const mesh = new THREE.Mesh(geo, mat);
  return { visual: mesh, labelOffsetY };
}

export function buildDynamicVideoScene(sceneData: VideoScene): BuiltDynamicSceneHandle {
  const group = new THREE.Group();
  const dark = isDarkHex(sceneData.backdropColor);
  const textures: THREE.Texture[] = [];

  // Subtle deep starfield for dark/space scenes so 3D feels like a real planetarium
  if (dark) {
    const starCount = 260;
    const positions = new Float32Array(starCount * 3);
    for (let i = 0; i < starCount; i += 1) {
      const r = 10 + (i % 9) * 1.4;
      const theta = ((i * 73.13) % 360) * (Math.PI / 180);
      const phi = Math.acos(1 - 2 * (((i * 0.6180339) % 1 + 1) % 1));
      positions[i * 3] = r * Math.sin(phi) * Math.cos(theta);
      positions[i * 3 + 1] = r * Math.cos(phi);
      positions[i * 3 + 2] = r * Math.sin(phi) * Math.sin(theta);
    }
    const starGeo = new THREE.BufferGeometry();
    starGeo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    const starMat = new THREE.PointsMaterial({
      color: '#E2E8F0',
      size: 0.085,
      transparent: true,
      opacity: 0.72,
      sizeAttenuation: true,
    });
    group.add(new THREE.Points(starGeo, starMat));
  }

  interface AnimatedItem {
    holder: THREE.Group;
    visual: THREE.Object3D;
    basePos: THREE.Vector3;
    baseScale: THREE.Vector3;
    baseRot: THREE.Euler;
    spec: VideoSceneObject;
    waveGeo?: THREE.PlaneGeometry;
    waveBaseY?: Float32Array;
    cloudLayer?: THREE.Mesh;
  }

  const animatedItems: AnimatedItem[] = [];
  const centerById = new Map<string, THREE.Vector3>();

  for (const spec of sceneData.objects) {
    const holder = new THREE.Group();
    const basePos = new THREE.Vector3(spec.position[0], spec.position[1], spec.position[2]);
    const baseScale = new THREE.Vector3(spec.scale[0], spec.scale[1], spec.scale[2]);
    const baseRot = new THREE.Euler(
      spec.rotation?.[0] ?? 0,
      spec.rotation?.[1] ?? 0,
      spec.rotation?.[2] ?? 0
    );

    holder.position.copy(basePos);
    const { visual, labelOffsetY, waveGeo, waveBaseY, cloudLayer } = buildCompositeShape(spec, textures);
    visual.scale.copy(baseScale);
    visual.rotation.copy(baseRot);
    holder.add(visual);

    const showLabel = spec.shape !== 'orbit_ring' && spec.shape !== 'ring' && spec.shape !== 'torus';
    if (spec.label && showLabel) {
      const { sprite, texture } = createLabelSprite(spec.label, dark);
      sprite.position.set(0, labelOffsetY * Math.max(0.75, baseScale.y) + 0.14, 0);
      holder.add(sprite);
      textures.push(texture);
    }

    group.add(holder);
    centerById.set(spec.id, basePos.clone());
    animatedItems.push({ holder, visual, basePos, baseScale, baseRot, spec, waveGeo, waveBaseY, cloudLayer });
  }

  // Animated luminous energy / signal streams connecting objects
  interface FlowStream {
    curve: THREE.CatmullRomCurve3;
    particles: THREE.Mesh[];
    speed: number;
  }
  const flows: FlowStream[] = [];
  const sharedParticleGeo = new THREE.SphereGeometry(0.068, 10, 10);

  for (const fl of sceneData.flows) {
    const start = centerById.get(fl.fromId);
    const end = centerById.get(fl.toId);
    if (!start || !end) continue;

    const mid = start.clone().lerp(end, 0.5);
    mid.y += fl.arcHeight ?? 0.65;

    const curve = new THREE.CatmullRomCurve3([start.clone(), mid, end.clone()]);
    const tubeGeo = new THREE.TubeGeometry(curve, 36, 0.016, 6, false);
    const tubeMat = new THREE.MeshBasicMaterial({
      color: new THREE.Color(fl.color),
      transparent: true,
      opacity: dark ? 0.45 : 0.34,
    });
    group.add(new THREE.Mesh(tubeGeo, tubeMat));

    const pMat = new THREE.MeshBasicMaterial({ color: new THREE.Color(fl.color) });
    const count = fl.particleCount ?? 9;
    const particles: THREE.Mesh[] = [];
    for (let i = 0; i < count; i += 1) {
      const bead = new THREE.Mesh(sharedParticleGeo, pMat);
      group.add(bead);
      particles.push(bead);
    }
    flows.push({ curve, particles, speed: fl.speed ?? 0.72 });
  }

  const _pt = new THREE.Vector3();

  const update = (elapsed: number) => {
    for (const item of animatedItems) {
      const spd = item.spec.animSpeed ?? 1;
      const t = elapsed * spd;

      if (item.cloudLayer) {
        item.cloudLayer.rotation.y = t * 0.24;
      }

      if (item.waveGeo && item.waveBaseY) {
        const posAttr = item.waveGeo.attributes.position as THREE.BufferAttribute;
        for (let i = 0; i < posAttr.count; i += 1) {
          const x = posAttr.getX(i);
          const z = posAttr.getZ(i);
          posAttr.setY(i, item.waveBaseY[i] + Math.sin(x * 1.8 + t * 2.1) * 0.1 + Math.cos(z * 1.6 + t * 1.7) * 0.07);
        }
        posAttr.needsUpdate = true;
      }

      switch (item.spec.animation) {
        case 'spin':
          item.visual.rotation.y = item.baseRot.y + t * 0.55;
          break;
        case 'float':
          item.holder.position.y = item.basePos.y + Math.sin(t * 1.7 + item.basePos.x) * 0.14;
          break;
        case 'bounce':
          item.holder.position.y = item.basePos.y + Math.abs(Math.sin(t * 2.2)) * 0.28;
          break;
        case 'pulse': {
          const s = 1 + Math.sin(t * 2.4) * 0.08;
          item.visual.scale.set(item.baseScale.x * s, item.baseScale.y * s, item.baseScale.z * s);
          break;
        }
        case 'rise': {
          const cycle = (t * 0.4) % 1;
          item.holder.position.y = item.basePos.y - 0.35 + cycle * 0.8;
          break;
        }
        case 'orbit': {
          const radius = Math.max(2.1, Math.hypot(item.basePos.x, item.basePos.z));
          const angle = t * 0.65;
          item.holder.position.set(
            Math.cos(angle) * radius,
            item.basePos.y + Math.sin(angle * 2) * 0.06,
            Math.sin(angle) * radius
          );
          item.visual.rotation.y = -angle;
          break;
        }
        case 'slide':
          item.holder.position.x = item.basePos.x + Math.sin(t * 1.2) * 0.38;
          break;
        case 'expand': {
          const e = 0.88 + Math.sin(t * 1.5) * 0.18;
          item.visual.scale.set(item.baseScale.x * e, item.baseScale.y * e, item.baseScale.z * e);
          break;
        }
        case 'none':
        default:
          break;
      }
    }

    for (const fl of flows) {
      const n = fl.particles.length;
      for (let i = 0; i < n; i += 1) {
        const u = ((elapsed * fl.speed * 0.42 + i / n) % 1 + 1) % 1;
        fl.curve.getPointAt(u, _pt);
        fl.particles[i].position.copy(_pt);
      }
    }
  };

  const dispose = () => {
    textures.forEach((tex) => tex.dispose());
    group.traverse((child) => {
      if ((child as THREE.Mesh).geometry) {
        (child as THREE.Mesh).geometry.dispose();
      }
      const mat = (child as THREE.Mesh).material;
      if (Array.isArray(mat)) {
        mat.forEach((m) => m.dispose());
      } else if (mat) {
        mat.dispose();
      }
    });
  };

  return { group, update, dispose };
}
