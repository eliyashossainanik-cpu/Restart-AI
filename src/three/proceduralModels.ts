import * as THREE from 'three';
import type { ModelId } from '../types/studio';
import {
  createEarthTexture,
  createJupiterTexture,
  createSaturnRingTexture,
  createSunTexture,
} from './proceduralTextures';

export interface ExplodableEntry {
  object: THREE.Object3D;
  basePos: THREE.Vector3;
  offset: THREE.Vector3;
}

export interface BuiltModelHandle {
  group: THREE.Group;
  explodables: ExplodableEntry[];
  partMeshes: Map<string, THREE.Mesh[]>;
  update: (elapsed: number, explode: number) => void;
  dispose: () => void;
}

function registerPart(
  map: Map<string, THREE.Mesh[]>,
  partId: string,
  mesh: THREE.Mesh
) {
  mesh.userData.partId = partId;
  const list = map.get(partId) ?? [];
  list.push(mesh);
  map.set(partId, list);
}

function registerExplodable(
  list: ExplodableEntry[],
  obj: THREE.Object3D,
  dx: number,
  dy: number,
  dz: number
) {
  list.push({
    object: obj,
    basePos: obj.position.clone(),
    offset: new THREE.Vector3(dx, dy, dz),
  });
}

function collectDisposer(root: THREE.Object3D, extraTextures: THREE.Texture[] = []) {
  return () => {
    const geos = new Set<THREE.BufferGeometry>();
    const mats = new Set<THREE.Material>();
    root.traverse((obj) => {
      if (obj instanceof THREE.Mesh || obj instanceof THREE.InstancedMesh || obj instanceof THREE.Line) {
        geos.add(obj.geometry);
        if (Array.isArray(obj.material)) obj.material.forEach((m) => mats.add(m));
        else mats.add(obj.material);
      }
    });
    geos.forEach((g) => g.dispose());
    mats.forEach((m) => m.dispose());
    extraTextures.forEach((t) => t.dispose());
  };
}

function buildSolarSystem(anisotropy: number): BuiltModelHandle {
  const group = new THREE.Group();
  const explodables: ExplodableEntry[] = [];
  const partMeshes = new Map<string, THREE.Mesh[]>();

  const sunTex = createSunTexture(anisotropy);
  const earthTex = createEarthTexture(anisotropy);
  const jupTex = createJupiterTexture(anisotropy);
  const ringTex = createSaturnRingTexture(anisotropy);

  // Sun core + halo
  const sunGroup = new THREE.Group();
  const sunMesh = new THREE.Mesh(
    new THREE.SphereGeometry(0.95, 36, 36),
    new THREE.MeshStandardMaterial({
      map: sunTex,
      emissive: 0xf59e0b,
      emissiveIntensity: 0.72,
      roughness: 0.65,
      metalness: 0.05,
    })
  );
  sunGroup.add(sunMesh);
  registerPart(partMeshes, 'sun', sunMesh);

  const haloMesh = new THREE.Mesh(
    new THREE.SphereGeometry(1.16, 28, 28),
    new THREE.MeshBasicMaterial({
      color: 0xfbbf24,
      transparent: true,
      opacity: 0.16,
      depthWrite: false,
    })
  );
  sunGroup.add(haloMesh);
  group.add(sunGroup);
  registerExplodable(explodables, sunGroup, 0, 0.55, 0);

  const orbitConfigs = [
    { id: 'mercury', radius: 1.65, size: 0.14, speed: 1.15, color: 0x9ca3af, tex: null, partId: 'sun', angle: 0.8 },
    { id: 'venus', radius: 2.15, size: 0.21, speed: 0.82, color: 0xd97706, tex: null, partId: 'sun', angle: 2.2 },
    { id: 'earth', radius: 2.85, size: 0.29, speed: 0.62, color: 0xffffff, tex: earthTex, partId: 'earth', angle: 2.75 },
    { id: 'mars', radius: 3.55, size: 0.23, speed: 0.48, color: 0xc2410c, tex: null, partId: 'mars', angle: 3.85 },
    { id: 'jupiter', radius: 4.85, size: 0.56, speed: 0.28, color: 0xffffff, tex: jupTex, partId: 'jupiter', angle: 5.0 },
    { id: 'saturn', radius: 5.95, size: 0.45, speed: 0.2, color: 0xeab308, tex: null, partId: 'saturn', angle: 0.32 },
  ];

  const pivots: { pivot: THREE.Group; speed: number; angle: number; mesh: THREE.Mesh }[] = [];

  orbitConfigs.forEach((cfg, idx) => {
    const orbitRing = new THREE.Mesh(
      new THREE.TorusGeometry(cfg.radius, 0.012, 8, 96),
      new THREE.MeshBasicMaterial({
        color: 0x94a3b8,
        transparent: true,
        opacity: 0.42,
      })
    );
    orbitRing.rotation.x = Math.PI / 2;
    group.add(orbitRing);
    registerExplodable(explodables, orbitRing, 0, (idx - 2.5) * 0.25, 0);

    const pivot = new THREE.Group();
    const startAngle = cfg.angle;
    const planetMesh = new THREE.Mesh(
      new THREE.SphereGeometry(cfg.size, 28, 28),
      new THREE.MeshStandardMaterial({
        color: cfg.color,
        ...(cfg.tex ? { map: cfg.tex } : {}),
        roughness: cfg.id === 'earth' ? 0.55 : 0.72,
        metalness: cfg.id === 'earth' ? 0.08 : 0.04,
      })
    );
    planetMesh.castShadow = true;
    planetMesh.receiveShadow = true;
    planetMesh.position.set(Math.cos(startAngle) * cfg.radius, 0, Math.sin(startAngle) * cfg.radius);
    registerPart(partMeshes, cfg.partId, planetMesh);
    pivot.add(planetMesh);

    if (cfg.id === 'earth') {
      const moon = new THREE.Mesh(
        new THREE.SphereGeometry(0.08, 16, 16),
        new THREE.MeshStandardMaterial({ color: 0xd4d4d8, roughness: 0.9, metalness: 0 })
      );
      moon.position.set(0.48, 0.06, 0);
      planetMesh.add(moon);
      registerPart(partMeshes, 'earth', moon);
    }

    if (cfg.id === 'saturn') {
      const ringGeo = new THREE.RingGeometry(0.62, 1.05, 48);
      const pos = ringGeo.attributes.position;
      const uv = ringGeo.attributes.uv;
      for (let i = 0; i < pos.count; i += 1) {
        const vx = pos.getX(i);
        const vy = pos.getY(i);
        const d = Math.hypot(vx, vy);
        uv.setXY(i, (d - 0.62) / (1.05 - 0.62), 0.5);
      }
      const ringMesh = new THREE.Mesh(
        ringGeo,
        new THREE.MeshStandardMaterial({
          map: ringTex,
          side: THREE.DoubleSide,
          transparent: true,
          opacity: 0.92,
          roughness: 0.45,
          metalness: 0.15,
        })
      );
      ringMesh.rotation.x = Math.PI / 2 - 0.35;
      planetMesh.add(ringMesh);
      registerPart(partMeshes, 'saturn', ringMesh);
    }

    group.add(pivot);
    registerExplodable(explodables, pivot, 0, (idx - 2.5) * 0.25, 0);
    pivots.push({ pivot, speed: cfg.speed, angle: startAngle, mesh: planetMesh });
  });

  // Asteroid belt using InstancedMesh
  const rockCount = 90;
  const rockGeo = new THREE.DodecahedronGeometry(0.048, 0);
  const rockMat = new THREE.MeshStandardMaterial({ color: 0x64748b, roughness: 0.88, metalness: 0.15 });
  const belt = new THREE.InstancedMesh(rockGeo, rockMat, rockCount);
  const dummy = new THREE.Object3D();
  const tint = new THREE.Color();
  for (let i = 0; i < rockCount; i += 1) {
    const theta = (i / rockCount) * Math.PI * 2 + (i % 5) * 0.08;
    const r = 4.15 + ((i * 37) % 100) * 0.0042;
    const y = (((i * 19) % 100) / 100 - 0.5) * 0.24;
    dummy.position.set(Math.cos(theta) * r, y, Math.sin(theta) * r);
    const s = 0.75 + ((i * 13) % 10) * 0.06;
    dummy.scale.set(s, s * 0.8, s);
    dummy.rotation.set(i * 0.3, i * 0.5, 0);
    dummy.updateMatrix();
    belt.setMatrixAt(i, dummy.matrix);
    tint.setHex(i % 2 === 0 ? 0x64748b : 0x78716c);
    belt.setColorAt(i, tint);
  }
  belt.computeBoundingSphere();
  belt.userData.partId = 'asteroid_belt';
  partMeshes.set('asteroid_belt', [belt as unknown as THREE.Mesh]);
  group.add(belt);
  registerExplodable(explodables, belt, 0, 0.9, 0);

  group.scale.setScalar(0.68);

  return {
    group,
    explodables,
    partMeshes,
    update(elapsed: number) {
      sunMesh.rotation.y = elapsed * 0.18;
      belt.rotation.y = elapsed * 0.08;
      pivots.forEach((p, idx) => {
        p.pivot.rotation.y = elapsed * p.speed * 0.45 + idx * 0.05;
        p.mesh.rotation.y = elapsed * 0.7;
      });
    },
    dispose: collectDisposer(group, [sunTex, earthTex, jupTex, ringTex]),
  };
}

function buildDnaHelix(): BuiltModelHandle {
  const group = new THREE.Group();
  const explodables: ExplodableEntry[] = [];
  const partMeshes = new Map<string, THREE.Mesh[]>();

  const turns = 14;
  const height = 6.0;
  const radius = 1.25;
  const ptsA: THREE.Vector3[] = [];
  const ptsB: THREE.Vector3[] = [];

  for (let i = 0; i <= 48; i += 1) {
    const t = i / 48;
    const angle = t * Math.PI * 3.2;
    const y = (t - 0.5) * height;
    ptsA.push(new THREE.Vector3(Math.cos(angle) * radius, y, Math.sin(angle) * radius));
    ptsB.push(new THREE.Vector3(Math.cos(angle + Math.PI) * radius, y, Math.sin(angle + Math.PI) * radius));
  }

  const strandAGroup = new THREE.Group();
  const strandBGroup = new THREE.Group();

  const tubeMatA = new THREE.MeshPhysicalMaterial({
    color: 0x4f46e5,
    roughness: 0.25,
    metalness: 0.25,
    clearcoat: 0.65,
  });
  const tubeMatB = new THREE.MeshPhysicalMaterial({
    color: 0x312e81,
    roughness: 0.28,
    metalness: 0.3,
    clearcoat: 0.65,
  });

  const tubeA = new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(ptsA), 72, 0.12, 12, false), tubeMatA);
  const tubeB = new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(ptsB), 72, 0.12, 12, false), tubeMatB);
  tubeA.castShadow = true;
  tubeB.castShadow = true;
  strandAGroup.add(tubeA);
  strandBGroup.add(tubeB);
  registerPart(partMeshes, 'backbone', tubeA);
  registerPart(partMeshes, 'backbone', tubeB);

  const atMat = new THREE.MeshStandardMaterial({ color: 0x0284c7, roughness: 0.42, metalness: 0.1 });
  const gcMat = new THREE.MeshStandardMaterial({ color: 0x059669, roughness: 0.42, metalness: 0.1 });
  const hbondMat = new THREE.MeshStandardMaterial({ color: 0xd97706, roughness: 0.35, metalness: 0.45 });

  for (let i = 0; i < turns; i += 1) {
    const t = (i + 0.5) / turns;
    const angle = t * Math.PI * 3.2;
    const y = (t - 0.5) * height;
    const pA = new THREE.Vector3(Math.cos(angle) * radius, y, Math.sin(angle) * radius);
    const pB = new THREE.Vector3(Math.cos(angle + Math.PI) * radius, y, Math.sin(angle + Math.PI) * radius);
    const mid = pA.clone().add(pB).multiplyScalar(0.5);

    const isAT = i % 2 === 0;
    const pairPart = isAT ? 'at_pair' : 'gc_pair';
    const pairMat = isAT ? atMat : gcMat;

    const halfLen = radius - 0.24;
    const rungGeo = new THREE.CylinderGeometry(0.068, 0.068, halfLen, 10);

    const halfA = new THREE.Mesh(rungGeo, pairMat);
    halfA.position.copy(pA.clone().lerp(mid, 0.46));
    halfA.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), mid.clone().sub(pA).normalize());
    strandAGroup.add(halfA);
    registerPart(partMeshes, pairPart, halfA);

    const halfB = new THREE.Mesh(rungGeo, pairMat);
    halfB.position.copy(pB.clone().lerp(mid, 0.46));
    halfB.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), mid.clone().sub(pB).normalize());
    strandBGroup.add(halfB);
    registerPart(partMeshes, pairPart, halfB);

    const nodeGeo = new THREE.SphereGeometry(0.16, 14, 14);
    const nodeA = new THREE.Mesh(nodeGeo, tubeMatA);
    nodeA.position.copy(pA);
    strandAGroup.add(nodeA);

    const nodeB = new THREE.Mesh(nodeGeo, tubeMatB);
    nodeB.position.copy(pB);
    strandBGroup.add(nodeB);

    const joint = new THREE.Mesh(new THREE.SphereGeometry(0.09, 12, 12), hbondMat);
    joint.position.copy(mid);
    group.add(joint);
    registerPart(partMeshes, 'hbonds', joint);
  }

  group.add(strandAGroup, strandBGroup);
  group.scale.setScalar(0.76);
  registerExplodable(explodables, strandAGroup, -1.35, 0, 0);
  registerExplodable(explodables, strandBGroup, 1.35, 0, 0);

  return {
    group,
    explodables,
    partMeshes,
    update(elapsed: number) {
      group.rotation.y = elapsed * 0.28;
    },
    dispose: collectDisposer(group),
  };
}

function buildHumanHeart(): BuiltModelHandle {
  const group = new THREE.Group();
  const explodables: ExplodableEntry[] = [];
  const partMeshes = new Map<string, THREE.Mesh[]>();

  // Left ventricle (muscular crimson)
  const lvMat = new THREE.MeshPhysicalMaterial({ color: 0xdc2626, roughness: 0.42, metalness: 0.05, clearcoat: 0.35 });
  const lv = new THREE.Mesh(new THREE.SphereGeometry(1.05, 32, 32), lvMat);
  lv.scale.set(0.92, 1.38, 0.88);
  lv.position.set(0.45, -0.35, 0.12);
  lv.rotation.z = -0.22;
  lv.castShadow = true;
  group.add(lv);
  registerPart(partMeshes, 'left_ventricle', lv);
  registerExplodable(explodables, lv, 0.85, -0.45, 0.2);

  // Right ventricle (deoxygenated deep blue-violet)
  const rvMat = new THREE.MeshPhysicalMaterial({ color: 0x2563eb, roughness: 0.5, metalness: 0.05, clearcoat: 0.25 });
  const rv = new THREE.Mesh(new THREE.SphereGeometry(0.95, 32, 32), rvMat);
  rv.scale.set(0.88, 1.25, 0.84);
  rv.position.set(-0.52, -0.28, 0.22);
  rv.rotation.z = 0.22;
  rv.castShadow = true;
  group.add(rv);
  registerPart(partMeshes, 'right_ventricle', rv);
  registerExplodable(explodables, rv, -0.85, -0.45, 0.3);

  // Left & Right Atria
  const la = new THREE.Mesh(new THREE.SphereGeometry(0.62, 24, 24), new THREE.MeshStandardMaterial({ color: 0xb91c1c, roughness: 0.55, metalness: 0.05 }));
  la.position.set(0.65, 0.85, -0.15);
  group.add(la);
  registerPart(partMeshes, 'left_ventricle', la);
  registerExplodable(explodables, la, 0.9, 0.6, -0.2);

  const ra = new THREE.Mesh(new THREE.SphereGeometry(0.6, 24, 24), new THREE.MeshStandardMaterial({ color: 0x1d4ed8, roughness: 0.55, metalness: 0.05 }));
  ra.position.set(-0.68, 0.82, 0.05);
  group.add(ra);
  registerPart(partMeshes, 'right_ventricle', ra);
  registerExplodable(explodables, ra, -0.9, 0.6, 0.1);

  // Aorta Arch
  const aortaCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(0.28, 0.75, 0.0),
    new THREE.Vector3(0.18, 1.65, -0.05),
    new THREE.Vector3(0.65, 2.05, -0.25),
    new THREE.Vector3(1.18, 1.45, -0.45),
    new THREE.Vector3(0.95, 0.4, -0.65),
  ]);
  const aorta = new THREE.Mesh(
    new THREE.TubeGeometry(aortaCurve, 40, 0.24, 16, false),
    new THREE.MeshPhysicalMaterial({ color: 0xef4444, roughness: 0.35, metalness: 0.08, clearcoat: 0.4 })
  );
  group.add(aorta);
  registerPart(partMeshes, 'aorta', aorta);
  registerExplodable(explodables, aorta, 0.3, 0.95, -0.35);

  // Superior Vena Cava
  const svcCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(-0.78, 0.75, -0.1),
    new THREE.Vector3(-0.82, 1.95, -0.15),
  ]);
  const svc = new THREE.Mesh(
    new THREE.TubeGeometry(svcCurve, 20, 0.21, 14, false),
    new THREE.MeshStandardMaterial({ color: 0x1e40af, roughness: 0.55, metalness: 0.05 })
  );
  group.add(svc);
  registerPart(partMeshes, 'vena_cava', svc);
  registerExplodable(explodables, svc, -0.95, 0.95, 0);

  // Pulmonary artery branch
  const pulmCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(-0.25, 0.55, 0.45),
    new THREE.Vector3(-0.08, 1.38, 0.45),
    new THREE.Vector3(-0.85, 1.55, 0.25),
  ]);
  const pulm = new THREE.Mesh(
    new THREE.TubeGeometry(pulmCurve, 24, 0.16, 12, false),
    new THREE.MeshStandardMaterial({ color: 0x3b82f6, roughness: 0.52, metalness: 0.08 })
  );
  group.add(pulm);
  registerPart(partMeshes, 'right_ventricle', pulm);
  registerExplodable(explodables, pulm, -0.35, 0.75, 0.75);

  // Septum ring
  const band = new THREE.Mesh(
    new THREE.TorusGeometry(0.92, 0.045, 10, 36),
    new THREE.MeshStandardMaterial({ color: 0xfca5a5, roughness: 0.65, metalness: 0.05 })
  );
  band.rotation.x = Math.PI / 2 - 0.15;
  band.position.y = 0.28;
  group.add(band);
  registerExplodable(explodables, band, 0, 0.2, 0.45);

  return {
    group,
    explodables,
    partMeshes,
    update(elapsed: number) {
      const beat = 1 + Math.pow(Math.max(0, Math.sin(elapsed * 4.2)), 6) * 0.055;
      lv.scale.set(0.92 * beat, 1.38 * beat, 0.88 * beat);
      rv.scale.set(0.88 * beat, 1.25 * beat, 0.84 * beat);
      group.rotation.y = Math.sin(elapsed * 0.35) * 0.25;
    },
    dispose: collectDisposer(group),
  };
}

function buildBohrAtom(): BuiltModelHandle {
  const group = new THREE.Group();
  const explodables: ExplodableEntry[] = [];
  const partMeshes = new Map<string, THREE.Mesh[]>();

  // Nucleus cluster
  const nucleus = new THREE.Group();
  const protonMat = new THREE.MeshPhysicalMaterial({ color: 0xdc2626, roughness: 0.32, metalness: 0.25, clearcoat: 0.5 });
  const neutronMat = new THREE.MeshStandardMaterial({ color: 0x64748b, roughness: 0.55, metalness: 0.35 });
  const nucOffsets = [
    [0, 0, 0],
    [0.24, 0.14, 0.1],
    [-0.24, -0.1, 0.14],
    [0.12, -0.25, -0.12],
    [-0.14, 0.22, -0.18],
    [0.05, 0.1, 0.28],
    [-0.08, -0.14, -0.26],
  ];
  nucOffsets.forEach(([x, y, z], i) => {
    const s = new THREE.Mesh(new THREE.SphereGeometry(0.24, 20, 20), i % 2 === 0 ? protonMat : neutronMat);
    s.position.set(x, y, z);
    nucleus.add(s);
    registerPart(partMeshes, 'nucleus', s);
  });
  group.add(nucleus);

  const shellSpecs = [
    { r: 1.45, tiltX: 0.35, tiltZ: 0.18, electrons: 2, color: 0x0284c7, speed: 1.8 },
    { r: 2.35, tiltX: -0.45, tiltZ: 0.52, electrons: 4, color: 0x4f46e5, speed: 1.15 },
    { r: 3.2, tiltX: 0.28, tiltZ: -0.62, electrons: 6, color: 0x059669, speed: 0.72 },
  ];

  const orbitals: { holder: THREE.Group; speed: number }[] = [];
  const eMat = new THREE.MeshPhysicalMaterial({
    color: 0x4f46e5,
    emissive: 0x4f46e5,
    emissiveIntensity: 0.45,
    roughness: 0.2,
    metalness: 0.5,
  });

  shellSpecs.forEach((spec, idx) => {
    const holder = new THREE.Group();
    holder.rotation.set(spec.tiltX, 0, spec.tiltZ);
    const ring = new THREE.Mesh(
      new THREE.TorusGeometry(spec.r, 0.032, 12, 84),
      new THREE.MeshStandardMaterial({ color: spec.color, transparent: true, opacity: 0.62, roughness: 0.35, metalness: 0.4 })
    );
    ring.rotation.x = Math.PI / 2;
    holder.add(ring);
    registerPart(partMeshes, 'shells', ring);

    const spinGroup = new THREE.Group();
    for (let e = 0; e < spec.electrons; e += 1) {
      const theta = (e / spec.electrons) * Math.PI * 2;
      const em = new THREE.Mesh(new THREE.SphereGeometry(0.14, 16, 16), eMat);
      em.position.set(Math.cos(theta) * spec.r, 0, Math.sin(theta) * spec.r);
      spinGroup.add(em);
      registerPart(partMeshes, 'electrons', em);
    }
    holder.add(spinGroup);
    group.add(holder);
    registerExplodable(explodables, holder, 0, (idx - 1) * 0.95, 0);
    orbitals.push({ holder: spinGroup, speed: spec.speed });
  });

  return {
    group,
    explodables,
    partMeshes,
    update(elapsed: number) {
      nucleus.rotation.y = elapsed * 0.3;
      orbitals.forEach((o) => {
        o.holder.rotation.y = elapsed * o.speed;
      });
    },
    dispose: collectDisposer(group),
  };
}

function buildPlantCell(): BuiltModelHandle {
  const group = new THREE.Group();
  const explodables: ExplodableEntry[] = [];
  const partMeshes = new Map<string, THREE.Mesh[]>();

  // Hexagonal beveled cell wall
  const hexShape = new THREE.Shape();
  for (let i = 0; i < 6; i += 1) {
    const a = (i / 6) * Math.PI * 2 + Math.PI / 6;
    const x = Math.cos(a) * 2.8;
    const y = Math.sin(a) * 2.15;
    if (i === 0) hexShape.moveTo(x, y);
    else hexShape.lineTo(x, y);
  }
  hexShape.closePath();

  const innerHole = new THREE.Path();
  for (let i = 0; i < 6; i += 1) {
    const a = (i / 6) * Math.PI * 2 + Math.PI / 6;
    const x = Math.cos(a) * 2.42;
    const y = Math.sin(a) * 1.82;
    if (i === 0) innerHole.moveTo(x, y);
    else innerHole.lineTo(x, y);
  }
  innerHole.closePath();
  hexShape.holes.push(innerHole);

  const wallGeo = new THREE.ExtrudeGeometry(hexShape, {
    depth: 1.25,
    bevelEnabled: true,
    bevelThickness: 0.14,
    bevelSize: 0.12,
    bevelSegments: 3,
  });
  wallGeo.center();
  const wall = new THREE.Mesh(
    wallGeo,
    new THREE.MeshStandardMaterial({ color: 0x15803d, roughness: 0.78, metalness: 0.05 })
  );
  wall.rotation.x = Math.PI / 2;
  wall.castShadow = true;
  wall.receiveShadow = true;
  group.add(wall);
  registerPart(partMeshes, 'cell_wall', wall);
  registerExplodable(explodables, wall, 0, -0.75, 0);

  // Cytoplasm floor base
  const floorShape = new THREE.Shape();
  for (let i = 0; i < 6; i += 1) {
    const a = (i / 6) * Math.PI * 2 + Math.PI / 6;
    const x = Math.cos(a) * 2.46;
    const y = Math.sin(a) * 1.86;
    if (i === 0) floorShape.moveTo(x, y);
    else floorShape.lineTo(x, y);
  }
  floorShape.closePath();
  const baseGeo = new THREE.ExtrudeGeometry(floorShape, { depth: 0.18, bevelEnabled: false });
  baseGeo.center();
  const base = new THREE.Mesh(
    baseGeo,
    new THREE.MeshStandardMaterial({ color: 0xdcfce7, roughness: 0.85, metalness: 0 })
  );
  base.rotation.x = Math.PI / 2;
  base.position.y = -0.5;
  base.receiveShadow = true;
  group.add(base);
  registerExplodable(explodables, base, 0, -1.15, 0);

  // Central vacuole
  const vacuole = new THREE.Mesh(
    new THREE.SphereGeometry(0.95, 28, 28),
    new THREE.MeshPhysicalMaterial({
      color: 0x0ea5e9,
      roughness: 0.18,
      metalness: 0.05,
      transparent: true,
      opacity: 0.72,
      clearcoat: 0.85,
    })
  );
  vacuole.scale.set(1.28, 0.58, 0.92);
  vacuole.position.set(-0.45, 0.05, 0.18);
  group.add(vacuole);
  registerPart(partMeshes, 'vacuole', vacuole);
  registerExplodable(explodables, vacuole, -0.5, 0.8, 0.25);

  // Nucleus
  const nucleus = new THREE.Mesh(
    new THREE.SphereGeometry(0.56, 26, 26),
    new THREE.MeshPhysicalMaterial({ color: 0x7c3aed, roughness: 0.35, metalness: 0.1, clearcoat: 0.4 })
  );
  nucleus.position.set(1.08, 0.15, -0.25);
  group.add(nucleus);
  registerPart(partMeshes, 'nucleus', nucleus);
  registerExplodable(explodables, nucleus, 0.9, 1.05, -0.25);

  // Chloroplasts
  const chloroCoords = [
    [-1.4, 0.15, -0.7],
    [0.15, 0.12, -1.05],
    [1.3, 0.08, 0.75],
    [-0.95, 0.1, 1.05],
  ];
  const chloroMat = new THREE.MeshStandardMaterial({ color: 0x10b981, roughness: 0.42, metalness: 0.1 });
  chloroCoords.forEach(([x, y, z], idx) => {
    const ch = new THREE.Mesh(new THREE.CapsuleGeometry(0.18, 0.34, 8, 16), chloroMat);
    ch.position.set(x, y, z);
    ch.rotation.set(0.2, idx * 0.8, Math.PI / 2);
    group.add(ch);
    registerPart(partMeshes, 'chloroplast', ch);
    registerExplodable(explodables, ch, x * 0.35, 0.65 + (idx % 2) * 0.25, z * 0.35);
  });

  group.rotation.x = 0.22;

  return {
    group,
    explodables,
    partMeshes,
    update(elapsed: number) {
      group.rotation.y = elapsed * 0.22;
    },
    dispose: collectDisposer(group),
  };
}

function buildEarthLayers(anisotropy: number): BuiltModelHandle {
  const group = new THREE.Group();
  const explodables: ExplodableEntry[] = [];
  const partMeshes = new Map<string, THREE.Mesh[]>();

  const earthTex = createEarthTexture(anisotropy);

  // Solid Inner Core
  const innerCore = new THREE.Mesh(
    new THREE.SphereGeometry(0.58, 28, 28),
    new THREE.MeshStandardMaterial({
      color: 0xfef08a,
      emissive: 0xf59e0b,
      emissiveIntensity: 0.85,
      roughness: 0.28,
      metalness: 0.75,
    })
  );
  group.add(innerCore);
  registerPart(partMeshes, 'inner_core', innerCore);
  registerExplodable(explodables, innerCore, 0, 0, 0.65);

  // Molten Outer Core (3/4 shell cutaway)
  const outerCore = new THREE.Mesh(
    new THREE.SphereGeometry(1.12, 32, 32, 0, Math.PI * 1.5, 0, Math.PI),
    new THREE.MeshStandardMaterial({
      color: 0xf59e0b,
      emissive: 0xd97706,
      emissiveIntensity: 0.35,
      roughness: 0.36,
      metalness: 0.55,
      side: THREE.DoubleSide,
    })
  );
  group.add(outerCore);
  registerPart(partMeshes, 'outer_core', outerCore);
  registerExplodable(explodables, outerCore, -0.35, 0.15, 0.25);

  // Mantle
  const mantle = new THREE.Mesh(
    new THREE.SphereGeometry(1.78, 36, 36, Math.PI * 0.02, Math.PI * 1.48, 0, Math.PI),
    new THREE.MeshStandardMaterial({
      color: 0xea580c,
      roughness: 0.68,
      metalness: 0.08,
      side: THREE.DoubleSide,
    })
  );
  group.add(mantle);
  registerPart(partMeshes, 'mantle', mantle);
  registerExplodable(explodables, mantle, -0.75, 0.15, -0.35);

  // Crust shell
  const crust = new THREE.Mesh(
    new THREE.SphereGeometry(2.05, 42, 42, Math.PI * 0.04, Math.PI * 1.46, 0, Math.PI),
    new THREE.MeshStandardMaterial({
      map: earthTex,
      roughness: 0.52,
      metalness: 0.08,
      side: THREE.DoubleSide,
    })
  );
  group.add(crust);
  registerPart(partMeshes, 'crust', crust);
  registerExplodable(explodables, crust, -1.25, 0.2, -0.65);

  // Geomagnetic axis rod
  const axis = new THREE.Mesh(
    new THREE.CylinderGeometry(0.03, 0.03, 5.1, 10),
    new THREE.MeshStandardMaterial({ color: 0x475569, roughness: 0.4, metalness: 0.6 })
  );
  group.add(axis);

  group.rotation.y = -0.75;
  group.rotation.z = 0.22;

  return {
    group,
    explodables,
    partMeshes,
    update(elapsed: number) {
      group.rotation.y = -0.75 + Math.sin(elapsed * 0.35) * 0.35;
    },
    dispose: collectDisposer(group, [earthTex]),
  };
}

export function buildEducationalModel(modelId: ModelId, anisotropy: number): BuiltModelHandle {
  switch (modelId) {
    case 'solar_system':
      return buildSolarSystem(anisotropy);
    case 'dna_helix':
      return buildDnaHelix();
    case 'human_heart':
      return buildHumanHeart();
    case 'bohr_atom':
      return buildBohrAtom();
    case 'plant_cell':
      return buildPlantCell();
    case 'earth_layers':
      return buildEarthLayers(anisotropy);
    default:
      return buildSolarSystem(anisotropy);
  }
}
