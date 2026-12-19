import type { BoardCommand } from '../types/studio';

export interface PositionedBoardItem {
  command: BoardCommand;
  x: number;
  y: number;
  width: number;
  height: number;
}

export interface BoardArrowSegment {
  id: string;
  x1: number;
  y1: number;
  x2: number;
  y2: number;
  color: string;
}

export interface ComputedBoardLayout {
  items: PositionedBoardItem[];
  arrows: BoardArrowSegment[];
  contentHeight: number;
}

export function computeBoardLayout(
  commands: BoardCommand[],
  canvasWidth: number
): ComputedBoardLayout {
  const safeWidth = Math.max(360, canvasWidth);
  const paddingX = Math.max(24, Math.min(48, safeWidth * 0.05));
  const innerWidth = safeWidth - paddingX * 2;
  const items: PositionedBoardItem[] = [];
  const nodeCenters = new Map<string, { x: number; y: number; w: number; h: number }>();

  let cursorY = 32;
  const headings = commands.filter((c) => c.type === 'heading');
  const nodes = commands.filter((c) => c.type === 'node');
  const formulas = commands.filter((c) => c.type === 'formula');
  const bullets = commands.filter((c) => c.type === 'bullet');
  const callouts = commands.filter((c) => c.type === 'callout');
  const arrowCmds = commands.filter((c) => c.type === 'arrow');

  for (const h of headings) {
    items.push({ command: h, x: paddingX, y: cursorY, width: innerWidth, height: 42 });
    cursorY += 54;
  }

  if (nodes.length > 0) {
    const gap = 24;
    const cols = safeWidth >= 680 ? Math.min(3, nodes.length) : Math.min(2, nodes.length);
    const nodeW = Math.floor((innerWidth - gap * (cols - 1)) / cols);
    const nodeH = 82;

    nodes.forEach((node, idx) => {
      const col = idx % cols;
      const row = Math.floor(idx / cols);
      const x = paddingX + col * (nodeW + gap);
      const y = cursorY + row * (nodeH + 34);
      items.push({ command: node, x, y, width: nodeW, height: nodeH });
      nodeCenters.set(node.id, { x: x + nodeW / 2, y: y + nodeH / 2, w: nodeW, h: nodeH });
    });

    const totalRows = Math.ceil(nodes.length / cols);
    cursorY += totalRows * (nodeH + 34) + 8;
  }

  const arrows: BoardArrowSegment[] = [];
  for (const arr of arrowCmds) {
    if (!arr.fromId || !arr.toId) continue;
    const from = nodeCenters.get(arr.fromId);
    const to = nodeCenters.get(arr.toId);
    if (!from || !to) continue;

    const sameRow = Math.abs(from.y - to.y) < 10;
    let x1 = from.x;
    let y1 = from.y;
    let x2 = to.x;
    let y2 = to.y;

    if (sameRow) {
      const dir = to.x >= from.x ? 1 : -1;
      x1 = from.x + (from.w / 2) * dir;
      x2 = to.x - (to.w / 2) * dir;
    } else {
      const dir = to.y >= from.y ? 1 : -1;
      y1 = from.y + (from.h / 2) * dir;
      y2 = to.y - (to.h / 2) * dir;
    }

    arrows.push({
      id: arr.id,
      x1,
      y1,
      x2,
      y2,
      color: arr.color || '#4F46E5',
    });
  }

  for (const formula of formulas) {
    items.push({ command: formula, x: paddingX, y: cursorY, width: innerWidth, height: 58 });
    cursorY += 74;
  }

  if (bullets.length > 0) {
    for (const bullet of bullets) {
      items.push({ command: bullet, x: paddingX + 8, y: cursorY, width: innerWidth - 16, height: 30 });
      cursorY += 34;
    }
    cursorY += 10;
  }

  for (const callout of callouts) {
    items.push({ command: callout, x: paddingX, y: cursorY, width: innerWidth, height: 54 });
    cursorY += 68;
  }

  return {
    items,
    arrows,
    contentHeight: cursorY + 28,
  };
}
