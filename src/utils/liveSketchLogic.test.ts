import test from 'node:test';
import assert from 'node:assert/strict';
import {
  computeStepTimeline,
  estimateLabelBox,
  getActiveCaptionBeat,
  getCumulativeStaticStrokes,
  getPrimitiveLength,
  resolveLessonLabelCollisions,
  samplePrimitivePoint,
  sanitizeLiveSketchLesson,
} from './liveSketchLogic.ts';

test('sanitizeLiveSketchLesson clamps coordinates and builds safe fallback', () => {
  const out = sanitizeLiveSketchLesson(
    {
      title: 'Test Rocket',
      steps: [
        {
          stepTitle: 'Frame',
          captionBeats: ['Draws the fuselage.'],
          strokes: [
            { id: 's1', kind: 'line', x1: -100, y1: 100, x2: 999, y2: 200, color: 'badcolor' },
            { id: 'bad', kind: 'invalid_shape', color: '#000' },
          ],
        },
      ],
    },
    'How do rockets fly?',
    'en'
  );

  assert.equal(out.title, 'Test Rocket');
  assert.equal(out.steps.length, 1);
  assert.equal(out.steps[0].strokes.length, 1);
  assert.equal(out.steps[0].strokes[0].x1, 14);
  assert.equal(out.steps[0].strokes[0].x2, 586);
  assert.equal(out.steps[0].strokes[0].color, '#1D4ED8');
});

test('getCumulativeStaticStrokes respects clearPrevious flag', () => {
  const lesson = sanitizeLiveSketchLesson(
    {
      title: 'Multi',
      steps: [
        { stepTitle: 'A', captionBeats: ['a'], strokes: [{ id: 'a1', kind: 'line', x1: 20, y1: 20, x2: 50, y2: 50, color: '#1D4ED8' }] },
        { stepTitle: 'B', captionBeats: ['b'], strokes: [{ id: 'b1', kind: 'line', x1: 60, y1: 20, x2: 90, y2: 50, color: '#B45309' }] },
        { stepTitle: 'C', clearPrevious: true, captionBeats: ['c'], strokes: [{ id: 'c1', kind: 'circle', cx: 200, cy: 200, r: 30, color: '#15803D' }] },
        { stepTitle: 'D', captionBeats: ['d'], strokes: [{ id: 'd1', kind: 'label', x: 200, y: 260, text: 'hi', color: '#18181B' }] },
      ],
    },
    'Multi',
    'en'
  );

  assert.equal(getCumulativeStaticStrokes(lesson, 0).length, 0);
  assert.equal(getCumulativeStaticStrokes(lesson, 1).length, 1);
  assert.equal(getCumulativeStaticStrokes(lesson, 2).length, 0);
  assert.equal(getCumulativeStaticStrokes(lesson, 3).length, 1);
  assert.equal(getCumulativeStaticStrokes(lesson, 3)[0].id, 'c1');
});

test('samplePrimitivePoint and computeStepTimeline produce smooth progressive timing', () => {
  const line = { id: 'l', kind: 'line' as const, x1: 100, y1: 100, x2: 300, y2: 100, color: '#1D4ED8', durationMs: 500 };
  assert.equal(getPrimitiveLength(line), 200);
  assert.deepEqual(samplePrimitivePoint(line, 0.5), { x: 200, y: 100 });

  const tl = computeStepTimeline({
    id: 's1',
    stepTitle: 'Step 1',
    captionBeats: ['First sentence.', 'Second sentence here.'],
    strokes: [line],
  });
  assert.ok(tl.totalDurationMs >= tl.totalDrawMs);
  assert.equal(getActiveCaptionBeat(tl, 100), 'First sentence.');
  assert.equal(getActiveCaptionBeat(tl, tl.totalDurationMs - 10), 'Second sentence here.');
});

test('resolveLessonLabelCollisions separates stacked labels and keeps them inside bounds', () => {
  const resolved = resolveLessonLabelCollisions([
    {
      id: 's1',
      stepTitle: 'Crowded',
      captionBeats: ['Crowded labels test.'],
      teacherTip: 'Remember this trick!',
      strokes: [
        { id: 'l1', kind: 'label', x: 300, y: 220, text: 'পৃথিবী', color: '#1E3A8A', fontSize: 15, align: 'center' },
        { id: 'l2', kind: 'label', x: 300, y: 222, text: 'অভিকর্ষ (Fg)', color: '#DC2626', fontSize: 15, align: 'center' },
        { id: 'l3', kind: 'label', x: 305, y: 225, text: 'রেডিও সিগন্যাল', color: '#0369A1', fontSize: 14, align: 'center' },
      ],
    },
  ]);

  const labels = resolved[0].strokes;
  const boxes = labels.map((l) => estimateLabelBox(l));
  for (let i = 0; i < boxes.length; i += 1) {
    assert.ok(boxes[i].x1 >= 10 && boxes[i].x2 <= 590, `label ${i} horizontal bound`);
    assert.ok(boxes[i].y1 >= 10 && boxes[i].y2 <= 430, `label ${i} vertical bound`);
    for (let j = i + 1; j < boxes.length; j += 1) {
      const overlaps = !(
        boxes[i].x2 <= boxes[j].x1 ||
        boxes[j].x2 <= boxes[i].x1 ||
        boxes[i].y2 <= boxes[j].y1 ||
        boxes[j].y2 <= boxes[i].y1
      );
      assert.equal(overlaps, false, `labels ${i} and ${j} should not overlap`);
    }
  }
});
