import * as THREE from 'three';

function makeCanvas(width = 512, height = 256): [HTMLCanvasElement, CanvasRenderingContext2D] {
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d')!;
  return [canvas, ctx];
}

function finalizeTexture(canvas: HTMLCanvasElement, anisotropy: number): THREE.CanvasTexture {
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = Math.min(8, Math.max(1, anisotropy));
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.ClampToEdgeWrapping;
  tex.needsUpdate = true;
  return tex;
}

export function createSunTexture(anisotropy: number): THREE.CanvasTexture {
  const [canvas, ctx] = makeCanvas(512, 256);
  const grad = ctx.createLinearGradient(0, 0, 0, 256);
  grad.addColorStop(0, '#f59e0b');
  grad.addColorStop(0.5, '#fbbf24');
  grad.addColorStop(1, '#ea580c');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 512, 256);

  for (let i = 0; i < 420; i += 1) {
    const x = (Math.sin(i * 12.9898) * 0.5 + 0.5) * 512;
    const y = (Math.cos(i * 78.233) * 0.5 + 0.5) * 256;
    const r = 4 + (i % 14);
    ctx.fillStyle = i % 3 === 0 ? 'rgba(254, 240, 138, 0.32)' : 'rgba(234, 88, 12, 0.25)';
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.fill();
  }
  return finalizeTexture(canvas, anisotropy);
}

export function createEarthTexture(anisotropy: number): THREE.CanvasTexture {
  const [canvas, ctx] = makeCanvas(512, 256);
  ctx.fillStyle = '#0369a1';
  ctx.fillRect(0, 0, 512, 256);

  const continents = [
    { x: 110, y: 90, rx: 46, ry: 34, rot: 0.2 },
    { x: 155, y: 165, rx: 28, ry: 42, rot: -0.2 },
    { x: 265, y: 80, rx: 56, ry: 28, rot: 0.1 },
    { x: 270, y: 138, rx: 32, ry: 40, rot: 0.15 },
    { x: 365, y: 92, rx: 64, ry: 32, rot: -0.05 },
    { x: 420, y: 175, rx: 26, ry: 18, rot: 0.1 },
  ];
  ctx.fillStyle = '#16a34a';
  for (const c of continents) {
    ctx.save();
    ctx.translate(c.x, c.y);
    ctx.rotate(c.rot);
    ctx.beginPath();
    ctx.ellipse(0, 0, c.rx, c.ry, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  // Polar caps
  ctx.fillStyle = '#f1f5f9';
  ctx.fillRect(0, 0, 512, 18);
  ctx.fillRect(0, 236, 512, 20);

  // Subtle clouds
  ctx.fillStyle = 'rgba(255,255,255,0.28)';
  for (let i = 0; i < 42; i += 1) {
    const x = (i * 97) % 512;
    const y = 26 + ((i * 53) % 200);
    ctx.beginPath();
    ctx.ellipse(x, y, 22 + (i % 18), 5, 0, 0, Math.PI * 2);
    ctx.fill();
  }

  return finalizeTexture(canvas, anisotropy);
}

export function createJupiterTexture(anisotropy: number): THREE.CanvasTexture {
  const [canvas, ctx] = makeCanvas(512, 256);
  const bands = ['#d6c7b2', '#b45309', '#f5ebe0', '#92400e', '#e7e5e4', '#c2410c', '#d6c7b2', '#78350f'];
  const bh = 256 / bands.length;
  bands.forEach((color, idx) => {
    ctx.fillStyle = color;
    ctx.fillRect(0, idx * bh, 512, bh + 1);
  });

  // Great red spot
  ctx.fillStyle = '#9a3412';
  ctx.beginPath();
  ctx.ellipse(310, 152, 34, 18, 0.08, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = '#fdba74';
  ctx.lineWidth = 3;
  ctx.stroke();

  return finalizeTexture(canvas, anisotropy);
}

export function createSaturnRingTexture(anisotropy: number): THREE.CanvasTexture {
  const [canvas, ctx] = makeCanvas(256, 32);
  const grad = ctx.createLinearGradient(0, 0, 256, 0);
  grad.addColorStop(0.0, 'rgba(202, 138, 4, 0.0)');
  grad.addColorStop(0.18, 'rgba(234, 179, 8, 0.72)');
  grad.addColorStop(0.42, 'rgba(254, 243, 199, 0.9)');
  grad.addColorStop(0.55, 'rgba(120, 113, 108, 0.15)');
  grad.addColorStop(0.65, 'rgba(217, 119, 6, 0.8)');
  grad.addColorStop(0.88, 'rgba(253, 230, 138, 0.55)');
  grad.addColorStop(1.0, 'rgba(202, 138, 4, 0.0)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 256, 32);
  return finalizeTexture(canvas, anisotropy);
}

export function createContactShadowTexture(): THREE.CanvasTexture {
  const [canvas, ctx] = makeCanvas(256, 256);
  const grad = ctx.createRadialGradient(128, 128, 12, 128, 128, 120);
  grad.addColorStop(0, 'rgba(24, 24, 27, 0.24)');
  grad.addColorStop(0.55, 'rgba(24, 24, 27, 0.08)');
  grad.addColorStop(1, 'rgba(24, 24, 27, 0.0)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 256, 256);
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}
