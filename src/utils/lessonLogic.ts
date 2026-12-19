import type { CustomSavedNote, Language, LessonDefinition, ModelId, VoiceActionIntent } from '../types/studio';

const MODEL_KEYWORDS: { id: ModelId; terms: string[] }[] = [
  {
    id: 'solar_system',
    terms: ['solar', 'planet', 'sun', 'saturn', 'orbit', 'সৌর', 'সৌরজগত', 'গ্রহ', 'সূর্য', 'শনি', 'পৃথিবী কক্ষপথ'],
  },
  {
    id: 'dna_helix',
    terms: ['dna', 'helix', 'gene', 'nucleotide', 'base pair', 'ডিএনএ', 'জিন', 'দ্বিসূত্রক', 'নিউক্লিওটাইড', 'ক্রোমোজোম'],
  },
  {
    id: 'human_heart',
    terms: ['heart', 'ventricle', 'atrium', 'aorta', 'blood', 'হৃদ', 'হৃৎপিণ্ড', 'হৃদপিণ্ড', 'রক্ত', 'অ্যাওর্টা', 'নিলয়', 'অলিন্দ'],
  },
  {
    id: 'bohr_atom',
    terms: ['atom', 'bohr', 'electron', 'proton', 'neutron', 'shell', 'পরমাণু', 'বোর', 'ইলেকট্রন', 'প্রোটন', 'নিউট্রন', 'অরবিট'],
  },
  {
    id: 'plant_cell',
    terms: ['cell', 'plant', 'chloroplast', 'vacuole', 'mitochondria', 'photosynthesis', 'কোষ', 'উদ্ভিদ', 'ক্লোরোপ্লাস্ট', 'মাইটোকন্ড্রিয়া', 'সালোকসংশ্লেষণ'],
  },
  {
    id: 'earth_layers',
    terms: ['earth', 'mantle', 'core', 'crust', 'plate', 'ভূত্বক', 'ম্যাগমা', 'কেন্দ্রমণ্ডল', 'গুরুমণ্ডল', 'পৃথিবীর গঠন', 'পৃথিবীর অভ্যন্তর'],
  },
];

export function matchModelIdFromText(input: string): ModelId | undefined {
  const normalized = input.trim().toLowerCase();
  if (!normalized) return undefined;
  for (const entry of MODEL_KEYWORDS) {
    if (entry.terms.some((term) => normalized.includes(term.toLowerCase()))) {
      return entry.id;
    }
  }
  return undefined;
}

export function parseVoiceCommand(rawInput: string): VoiceActionIntent {
  const query = rawInput.trim();
  const q = query.toLowerCase();

  if (/\b(english|ইংরেজি)\b/.test(q) && q.split(/\s+/).length <= 4) {
    return { kind: 'set_language', language: 'en', rawQuery: query };
  }
  if (/(বাংলা|bangla|bengali)/.test(q) && q.split(/\s+/).length <= 4) {
    return { kind: 'set_language', language: 'bn', rawQuery: query };
  }

  if (/(next step|পরের ধাপ|পরবর্তী ধাপ|সামনে যাও)/.test(q)) {
    return { kind: 'step_next', rawQuery: query };
  }
  if (/(previous step|prev step|আগের ধাপ|পেছনে যাও)/.test(q)) {
    return { kind: 'step_prev', rawQuery: query };
  }

  if (/(explode|open up|split apart|আলাদা করো|খুলে দেখাও|এক্সপ্লোড)/.test(q) && q.split(/\s+/).length <= 6) {
    return { kind: 'explode', explodeValue: 1, rawQuery: query };
  }
  if (/(assemble|close back|reset model|জোড়া লাগাও|একত্র করো|সাধারণ অবস্থা)/.test(q) && q.split(/\s+/).length <= 6) {
    return { kind: 'assemble', explodeValue: 0, rawQuery: query };
  }

  if (/(open whiteboard|show board|draw on board|বোর্ডে আঁকো|বোর্ড দেখাও|হোয়াইটবোর্ড)/.test(q) && q.split(/\s+/).length <= 6) {
    return { kind: 'set_view', view: 'whiteboard', rawQuery: query };
  }
  if (/(split view|both views|দুইটাই দেখাও|পাশাপাশি দেখাও|স্প্লিট)/.test(q) && q.split(/\s+/).length <= 6) {
    return { kind: 'set_view', view: 'split', rawQuery: query };
  }
  if (/(show notes|open notes|quiz|flashcard|নোট দেখাও|কুইজ|ফ্ল্যাশকার্ড)/.test(q) && q.split(/\s+/).length <= 5) {
    return { kind: 'set_view', view: 'notes', rawQuery: query };
  }

  const matchedModel = matchModelIdFromText(query);
  const isShortNavigation = q.split(/\s+/).length <= 5 && /(show|open|view|load|দেখাও|খোলো|চালাও)/.test(q);
  if (matchedModel && isShortNavigation) {
    return { kind: 'switch_model', modelId: matchedModel, rawQuery: query };
  }

  return { kind: 'ask_ai', modelId: matchedModel, rawQuery: query };
}

export function calculateQuizScore(
  correctIndices: number[],
  selectedAnswers: Record<number, number>
): { answered: number; correct: number; total: number; percent: number } {
  const total = correctIndices.length;
  let answered = 0;
  let correct = 0;

  for (let i = 0; i < total; i += 1) {
    const choice = selectedAnswers[i];
    if (choice !== undefined && choice >= 0) {
      answered += 1;
      if (choice === correctIndices[i]) {
        correct += 1;
      }
    }
  }

  const percent = total > 0 ? Math.round((correct / total) * 100) : 0;
  return { answered, correct, total, percent };
}

export function formatLessonAsMarkdown(
  lesson: LessonDefinition,
  lang: Language,
  customNotes: CustomSavedNote[] = []
): string {
  const lines: string[] = [
    `# ${lesson.title[lang]}`,
    `> ${lesson.subtitle[lang]}`,
    '',
    lang === 'bn' ? '## সারসংক্ষেপ' : '## Summary',
    lesson.notes.summary[lang],
    '',
    lang === 'bn' ? '## মূল পয়েন্টসমূহ' : '## Key Points',
    ...lesson.notes.keyPoints.map((pt) => `- ${pt[lang]}`),
    '',
    lang === 'bn' ? '## গুরুত্বপূর্ণ সূত্র' : '## Key Formulas',
    ...lesson.notes.formulas.map((f) => `- \`${f.expression}\` — ${f.meaning[lang]}`),
    '',
    lang === 'bn' ? '## পরীক্ষার টিপস' : '## Exam Tip',
    lesson.notes.examTip[lang],
  ];

  const matchingNotes = customNotes.filter((n) => n.topicId === lesson.id || n.topicId === 'custom');
  if (matchingNotes.length > 0) {
    lines.push('', lang === 'bn' ? '## আমার সংরক্ষিত নোট' : '## Saved Notes');
    for (const note of matchingNotes) {
      lines.push(`### ${note.title}`, note.content, '');
    }
  }

  return lines.join('\n').trim();
}
