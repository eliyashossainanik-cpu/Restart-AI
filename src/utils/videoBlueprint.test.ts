import test from 'node:test';
import assert from 'node:assert/strict';
import {
  formatTimeMMSS,
  getTotalVideoDuration,
  resolveSceneAtTime,
  sanitizeVideoLesson,
} from './videoBlueprint';

test('sanitizeVideoLesson clamps coordinates, colors, and filters invalid flow references', () => {
  const lesson = sanitizeVideoLesson(
    {
      title: 'Water Cycle',
      scenes: [
        {
          id: 's1',
          title: 'Evaporation',
          narration: 'Sun heats water.',
          durationSec: 99,
          backdropColor: 'not-a-hex',
          objects: [
            { id: 'sun', label: 'Sun', shape: 'sphere', color: '#F59E0B', position: [12, 3, 0], scale: [1, 1, 1], animation: 'pulse' },
            { id: 'sea', label: 'Ocean', shape: 'wave', color: '#0284C7', position: [0, -1, 0], scale: [2, 1, 2], animation: 'float' },
          ],
          flows: [
            { id: 'good', fromId: 'sun', toId: 'sea', color: '#FBBF24' },
            { id: 'bad', fromId: 'sun', toId: 'missing', color: '#000000' },
          ],
        },
      ],
    },
    'How does rain form?',
    'en'
  );

  assert.equal(lesson.scenes.length, 1);
  assert.equal(lesson.scenes[0].durationSec, 16);
  assert.equal(lesson.scenes[0].backdropColor, '#F2F0EA');
  assert.equal(lesson.scenes[0].objects[0].position[0], 6);
  assert.equal(lesson.scenes[0].flows.length, 1);
  assert.equal(lesson.scenes[0].flows[0].id, 'good');
});

test('getTotalVideoDuration and resolveSceneAtTime map scrubber time cleanly', () => {
  const lesson = sanitizeVideoLesson(
    {
      title: 'Demo',
      scenes: [
        { id: 'a', title: 'Intro', narration: 'One', durationSec: 6, objects: [{ id: 'x', label: 'X', shape: 'sphere', color: '#111111', position: [0, 0, 0], scale: [1, 1, 1], animation: 'spin' }] },
        { id: 'b', title: 'Middle', narration: 'Two', durationSec: 8, objects: [{ id: 'y', label: 'Y', shape: 'box', color: '#222222', position: [0, 0, 0], scale: [1, 1, 1], animation: 'float' }] },
        { id: 'c', title: 'End', narration: 'Three', durationSec: 6, objects: [{ id: 'z', label: 'Z', shape: 'cone', color: '#333333', position: [0, 0, 0], scale: [1, 1, 1], animation: 'rise' }] },
      ],
    },
    'Demo',
    'en'
  );

  assert.equal(getTotalVideoDuration(lesson), 20);
  assert.equal(resolveSceneAtTime(lesson, 0).sceneIndex, 0);
  assert.equal(resolveSceneAtTime(lesson, 10).sceneIndex, 1);
  assert.equal(resolveSceneAtTime(lesson, 10).sceneElapsedSec, 4);
  assert.equal(resolveSceneAtTime(lesson, 10).sceneProgress, 0.5);
  assert.equal(resolveSceneAtTime(lesson, 99).sceneIndex, 2);
  assert.equal(formatTimeMMSS(65), '1:05');
});
