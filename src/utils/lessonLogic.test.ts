import test from 'node:test';
import assert from 'node:assert/strict';
import {
  calculateQuizScore,
  formatLessonAsMarkdown,
  matchModelIdFromText,
  parseVoiceCommand,
} from './lessonLogic';
import { getLessonById } from '../data/lessons';

test('matchModelIdFromText recognizes English and Bengali topics', () => {
  assert.equal(matchModelIdFromText('Show me the solar system'), 'solar_system');
  assert.equal(matchModelIdFromText('সৌরজগত দেখাও'), 'solar_system');
  assert.equal(matchModelIdFromText('DNA structure explain'), 'dna_helix');
  assert.equal(matchModelIdFromText('মানুষের হৃৎপিণ্ডের কাজ'), 'human_heart');
  assert.equal(matchModelIdFromText('বোর পরমাণু মডেল'), 'bohr_atom');
  assert.equal(matchModelIdFromText('উদ্ভিদ কোষ'), 'plant_cell');
  assert.equal(matchModelIdFromText('unrelated random words'), undefined);
});

test('parseVoiceCommand parses navigation, view switches, explode, and AI questions', () => {
  assert.deepEqual(parseVoiceCommand('next step').kind, 'step_next');
  assert.deepEqual(parseVoiceCommand('পরের ধাপ').kind, 'step_next');
  assert.deepEqual(parseVoiceCommand('explode').kind, 'explode');
  assert.deepEqual(parseVoiceCommand('আলাদা করো').kind, 'explode');
  assert.deepEqual(parseVoiceCommand('open whiteboard').view, 'whiteboard');
  assert.deepEqual(parseVoiceCommand('নোট দেখাও').view, 'notes');
  assert.equal(parseVoiceCommand('show dna').kind, 'switch_model');
  assert.equal(parseVoiceCommand('show dna').modelId, 'dna_helix');
  assert.equal(parseVoiceCommand('Explain why DNA strands are antiparallel in detail').kind, 'ask_ai');
});

test('calculateQuizScore tallies answered, correct, and percentage accurately', () => {
  const result = calculateQuizScore([1, 2, 0, 3], { 0: 1, 1: 0, 2: 0 });
  assert.equal(result.answered, 3);
  assert.equal(result.correct, 2);
  assert.equal(result.total, 4);
  assert.equal(result.percent, 50);
});

test('formatLessonAsMarkdown exports bilingual notes and custom saved notes', () => {
  const lesson = getLessonById('solar_system');
  const md = formatLessonAsMarkdown(lesson, 'bn', [
    {
      id: 'c1',
      title: 'পরীক্ষার নোট',
      content: 'শনি গ্রহের বলয় বরফের তৈরি।',
      topicId: 'solar_system',
      createdAt: '2026-12-19',
    },
  ]);
  assert.match(md, /সৌরজগতের গঠন/);
  assert.match(md, /পরীক্ষার নোট/);
  assert.match(md, /F = G/);
});
