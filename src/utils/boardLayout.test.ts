import test from 'node:test';
import assert from 'node:assert/strict';
import { computeBoardLayout } from './boardLayout';

test('computeBoardLayout positions nodes without overlap and wires arrows', () => {
  const layout = computeBoardLayout(
    [
      { type: 'heading', id: 'h1', text: 'Test Diagram' },
      { type: 'node', id: 'n1', text: 'Step 1', subtext: 'Input' },
      { type: 'node', id: 'n2', text: 'Step 2', subtext: 'Process' },
      { type: 'node', id: 'n3', text: 'Step 3', subtext: 'Output' },
      { type: 'arrow', id: 'a1', fromId: 'n1', toId: 'n2' },
      { type: 'arrow', id: 'a2', fromId: 'n2', toId: 'n3' },
      { type: 'formula', id: 'f1', text: 'F = m · a' },
      { type: 'callout', id: 'c1', text: 'Important note' },
    ],
    900
  );

  assert.equal(layout.items.length, 6);
  assert.equal(layout.arrows.length, 2);

  const nodes = layout.items.filter((i) => i.command.type === 'node');
  for (let i = 0; i < nodes.length - 1; i += 1) {
    assert.ok(nodes[i].x + nodes[i].width < nodes[i + 1].x, 'Nodes on same row must not overlap');
  }
  assert.ok(layout.contentHeight > 250, 'Computed content height must accommodate all elements');
});

test('computeBoardLayout wraps nodes into two columns on narrow viewports', () => {
  const layout = computeBoardLayout(
    [
      { type: 'node', id: 'n1', text: 'A' },
      { type: 'node', id: 'n2', text: 'B' },
      { type: 'node', id: 'n3', text: 'C' },
    ],
    480
  );
  const n1 = layout.items[0];
  const n3 = layout.items[2];
  assert.ok(n3.y > n1.y + n1.height, 'Third node should wrap to the second row on narrow boards');
});
