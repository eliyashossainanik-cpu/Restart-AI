import type { LessonDefinition, ModelId } from '../types/studio';

export const LESSONS: LessonDefinition[] = [
  {
    id: 'solar_system',
    category: { en: 'Astronomy', bn: 'জ্যোতির্বিজ্ঞান' },
    title: { en: 'The Solar System', bn: 'সৌরজগতের গঠন ও গতি' },
    subtitle: {
      en: 'Heliocentric orbits, planetary scale, and gravity',
      bn: 'সূর্যকেন্দ্রিক কক্ষপথ, গ্রহসমূহের গঠন এবং মহাকর্ষ বল',
    },
    accentColor: '#D97706',
    parts: [
      {
        id: 'sun',
        label: { en: 'Sun', bn: 'সূর্য' },
        role: {
          en: 'Contains 99.86% of the Solar System’s mass and drives every orbit through gravity.',
          bn: 'সৌরজগতের মোট ভরের ৯৯.৮৬% সূর্যের মধ্যে অবস্থিত এবং এর মহাকর্ষ বল সকল গ্রহকে কক্ষপথে রাখে।',
        },
        color: '#F59E0B',
      },
      {
        id: 'earth',
        label: { en: 'Earth & Moon', bn: 'পৃথিবী ও চাঁদ' },
        role: {
          en: 'The third planet in the habitable zone, stabilized by its natural satellite.',
          bn: 'সূর্য থেকে তৃতীয় গ্রহ, যা প্রাণ ধারণের উপযোগী অঞ্চলে অবস্থিত এবং চাঁদ এর অক্ষকে স্থিতিশীল রাখে।',
        },
        color: '#0284C7',
      },
      {
        id: 'mars',
        label: { en: 'Mars', bn: 'মঙ্গল গ্রহ' },
        role: {
          en: 'Iron-oxide surface gives Mars its reddish color; home to Olympus Mons.',
          bn: 'আয়রন অক্সাইডের কারণে এটি লাল গ্রহ নামে পরিচিত; এখানে সৌরজগতের সবচেয়ে উঁচু পর্বত রয়েছে।',
        },
        color: '#DC2626',
      },
      {
        id: 'jupiter',
        label: { en: 'Jupiter', bn: 'বৃহস্পতি' },
        role: {
          en: 'The largest gas giant; its immense gravity shields inner planets from stray comets.',
          bn: 'সৌরজগতের বৃহত্তম গ্যাসীয় গ্রহ; এর তীব্র মহাকর্ষ ভেতরের গ্রহগুলোকে ধূমকেতুর আঘাত থেকে রক্ষা করে।',
        },
        color: '#B45309',
      },
      {
        id: 'saturn',
        label: { en: 'Saturn & Rings', bn: 'শনি ও বলয়' },
        role: {
          en: 'Surrounded by thousands of bright rings composed mainly of water ice particles.',
          bn: 'মূলত বরফ ও পাথরের কণা দিয়ে তৈরি হাজারো উজ্জ্বল বলয় দ্বারা বেষ্টিত।',
        },
        color: '#CA8A04',
      },
      {
        id: 'asteroid_belt',
        label: { en: 'Asteroid Belt', bn: 'গ্রহাণুপুঞ্জ' },
        role: {
          en: 'Rocky remnants orbiting between Mars and Jupiter left over from planet formation.',
          bn: 'মঙ্গল ও বৃহস্পতির মাঝে অবস্থিত পাথুরে খণ্ডাংশ, যা গ্রহ গঠনের সময় অবশিষ্ট ছিল।',
        },
        color: '#64748B',
      },
    ],
    steps: [
      {
        id: 's1',
        title: { en: '1. Gravity at the Center', bn: '১. কেন্দ্রে মহাকর্ষ শক্তি' },
        explanation: {
          en: 'The Sun anchors the entire system. Because it holds almost all the mass, planets fall continuously around it in elliptical orbits rather than flying off into space.',
          bn: 'সূর্য পুরো সৌরজগতকে কেন্দ্র করে ধরে রাখে। মোট ভরের প্রায় সবটাই সূর্যে থাকায় গ্রহগুলো ছিটকে না গিয়ে উপবৃত্তাকার কক্ষপথে ঘুরতে থাকে।',
        },
        formula: 'F = G · (M · m) / r²',
        highlightPartId: 'sun',
        explodeTarget: 0,
        cameraPreset: 'default',
        boardFocusIndex: 0,
      },
      {
        id: 's2',
        title: { en: '2. Rocky Inner Planets', bn: '২. অভ্যন্তরীণ পাথুরে গ্রহ' },
        explanation: {
          en: 'Mercury, Venus, Earth, and Mars sit close to the Sun where intense heat prevented light gases from condensing, leaving dense rocky cores.',
          bn: 'বুধ, শুক্র, পৃথিবী ও মঙ্গল সূর্যের কাছে অবস্থিত। বেশি তাপমাত্রার কারণে হালকা গ্যাস জমে থাকতে পারেনি, ফলে এরা ঘন পাথুরে গ্রহ।',
        },
        highlightPartId: 'earth',
        explodeTarget: 0.25,
        cameraPreset: 'closeup',
        boardFocusIndex: 1,
      },
      {
        id: 's3',
        title: { en: '3. Asteroid Belt Boundary', bn: '৩. গ্রহাণুপুঞ্জের সীমানা' },
        explanation: {
          en: 'Between Mars and Jupiter lies a ring of rocky debris. Jupiter’s gravitational tugs kept these fragments from coalescing into another planet.',
          bn: 'মঙ্গল ও বৃহস্পতির মাঝে পাথুরে গ্রহাণুর বলয় রয়েছে। বৃহস্পতির প্রবল মহাকর্ষের কারণে এই টুকরোগুলো মিলে নতুন গ্রহ হতে পারেনি।',
        },
        highlightPartId: 'asteroid_belt',
        explodeTarget: 0.65,
        cameraPreset: 'top',
        boardFocusIndex: 2,
      },
      {
        id: 's4',
        title: { en: '4. Gas Giants & Rings', bn: '৪. গ্যাসীয় দানব ও বলয়' },
        explanation: {
          en: 'Beyond the frost line, Jupiter and Saturn captured huge hydrogen-helium atmospheres and developed icy ring systems.',
          bn: 'তুষার রেখার বাইরে বৃহস্পতি ও শনি বিশাল হাইড্রোজেন-হিলিয়াম বায়ুমণ্ডল ও বরফের বলয় তৈরি করেছে।',
        },
        formula: 'T² ∝ r³  (Kepler’s 3rd Law)',
        highlightPartId: 'saturn',
        explodeTarget: 0.9,
        cameraPreset: 'side',
        boardFocusIndex: 3,
      },
    ],
    boardCommands: {
      en: [
        { type: 'heading', id: 'h1', text: 'Solar System Architecture & Orbital Mechanics' },
        { type: 'node', id: 'n1', text: 'Sun (Star)', subtext: '99.86% total mass', color: '#D97706' },
        { type: 'node', id: 'n2', text: 'Inner Planets', subtext: 'Mercury · Venus · Earth · Mars', color: '#0284C7' },
        { type: 'node', id: 'n3', text: 'Outer Giants', subtext: 'Jupiter · Saturn (Rings)', color: '#4F46E5' },
        { type: 'arrow', id: 'a1', fromId: 'n1', toId: 'n2', color: '#D97706' },
        { type: 'arrow', id: 'a2', fromId: 'n2', toId: 'n3', color: '#4F46E5' },
        { type: 'formula', id: 'f1', text: 'F = G(M·m)/r²    |    T² ∝ r³' },
        { type: 'bullet', id: 'b1', text: 'Asteroid Belt separates rocky inner worlds from outer gas giants.' },
        { type: 'bullet', id: 'b2', text: 'Closer planets move faster in orbit due to stronger solar gravity.' },
        { type: 'callout', id: 'c1', text: 'Key Idea: Orbital period squared grows with the cube of orbital radius.' },
      ],
      bn: [
        { type: 'heading', id: 'h1', text: 'সৌরজগতের গঠন ও কক্ষপথের গতিবিধি' },
        { type: 'node', id: 'n1', text: 'সূর্য (নক্ষত্র)', subtext: 'মোট ভরের ৯৯.৮৬%', color: '#D97706' },
        { type: 'node', id: 'n2', text: 'অভ্যন্তরীণ গ্রহ', subtext: 'বুধ · শুক্র · পৃথিবী · মঙ্গল', color: '#0284C7' },
        { type: 'node', id: 'n3', text: 'গ্যাসীয় দানব', subtext: 'বৃহস্পতি · শনি (বলয়সহ)', color: '#4F46E5' },
        { type: 'arrow', id: 'a1', fromId: 'n1', toId: 'n2', color: '#D97706' },
        { type: 'arrow', id: 'a2', fromId: 'n2', toId: 'n3', color: '#4F46E5' },
        { type: 'formula', id: 'f1', text: 'F = G(M·m)/r²    |    T² ∝ r³' },
        { type: 'bullet', id: 'b1', text: 'গ্রহাণুপুঞ্জ পাথুরে গ্রহ ও গ্যাসীয় দানবদের আলাদা করে রেখেছে।' },
        { type: 'bullet', id: 'b2', text: 'সূর্যের কাছাকাছি গ্রহগুলোর কক্ষপথে ঘোরার গতি বেশি থাকে।' },
        { type: 'callout', id: 'c1', text: 'মূল ধারণা: গ্রহের আবর্তনকালের বর্গ, কক্ষপথের ব্যাসার্ধের ঘনের সমানুপাতিক।' },
      ],
    },
    notes: {
      summary: {
        en: 'The Solar System formed about 4.6 billion years ago from a rotating cloud of gas and dust. Gravity pulled most mass into the Sun while planets formed along the flattened protoplanetary disk.',
        bn: 'প্রায় ৪৬০ কোটি বছর আগে গ্যাস ও ধূলিকণার ঘূর্ণায়মান মেঘ থেকে সৌরজগত গঠিত হয়। মহাকর্ষ বল প্রায় সব ভর সূর্যের মধ্যে টেনে আনে এবং বাকি অংশ থেকে গ্রহগুলো তৈরি হয়।',
      },
      keyPoints: [
        { en: 'Inner terrestrial planets are rocky and compact.', bn: 'অভ্যন্তরীণ গ্রহগুলো পাথুরে, ছোট এবং বেশি ঘনত্বের।' },
        { en: 'The Asteroid Belt sits cleanly between Mars and Jupiter.', bn: 'মঙ্গল ও বৃহস্পতির মাঝে গ্রহাণুপুঞ্জ অবস্থিত।' },
        { en: 'Saturn’s bright rings consist largely of ice fragments.', bn: 'শনির উজ্জ্বল বলয় মূলত বরফ ও পাথরের কণা দিয়ে গঠিত।' },
      ],
      formulas: [
        {
          expression: 'F = G · (M · m) / r²',
          meaning: { en: 'Newton’s law of universal gravitation', bn: 'নিউটনের মহাকর্ষ সূত্র' },
        },
        {
          expression: 'T² = (4π² / GM) · r³',
          meaning: { en: 'Kepler’s third orbital law', bn: 'কেপলারের তৃতীয় সূত্র' },
        },
      ],
      examTip: {
        en: 'Always remember the planet order outward from the Sun and that orbital speed decreases with distance.',
        bn: 'সূর্য থেকে গ্রহের ক্রম এবং দূরত্ব বাড়লে কক্ষপথে বেগ কমে যায়—এই দুটি তথ্য পরীক্ষায় বারবার আসে।',
      },
    },
    flashcards: [
      {
        id: 'fc1',
        front: { en: 'Which object holds 99.86% of the Solar System’s mass?', bn: 'সৌরজগতের মোট ভরের ৯৯.৮৬% কার?' },
        back: { en: 'The Sun.', bn: 'সূর্য।' },
      },
      {
        id: 'fc2',
        front: { en: 'Where is the main Asteroid Belt located?', bn: 'প্রধান গ্রহাণুপুঞ্জ কোথায় অবস্থিত?' },
        back: { en: 'Between Mars and Jupiter.', bn: 'মঙ্গল এবং বৃহস্পতি গ্রহের মাঝখানে।' },
      },
      {
        id: 'fc3',
        front: { en: 'What are Saturn’s rings mostly made of?', bn: 'শনির বলয় মূলত কী দিয়ে তৈরি?' },
        back: { en: 'Water ice and rocky dust particles.', bn: 'পানির বরফ এবং পাথুরে ধূলিকণা।' },
      },
    ],
    quiz: [
      {
        id: 'q1',
        question: { en: 'What keeps planets moving in orbit around the Sun?', bn: 'কোন বল গ্রহগুলোকে সূর্যের চারপাশে কক্ষপথে ধরে রাখে?' },
        options: [
          { en: 'Magnetic repulsion', bn: 'চৌম্বক বিকর্ষণ' },
          { en: 'Gravitational attraction', bn: 'মহাকর্ষীয় আকর্ষণ' },
          { en: 'Solar wind pressure', bn: 'সৌর বায়ুর চাপ' },
          { en: 'Electric current', bn: 'তড়িৎ প্রবাহ' },
        ],
        correctIndex: 1,
        explanation: {
          en: 'Gravity between the Sun and each planet continuously bends the planet’s straight-line motion into an orbit.',
          bn: 'সূর্য ও গ্রহের মধ্যকার মহাকর্ষ বল গ্রহটিকে ক্রমাগত কেন্দ্রের দিকে টেনে রেখে কক্ষপথে ঘোরায়।',
        },
      },
      {
        id: 'q2',
        question: { en: 'Between which two planets is the Asteroid Belt found?', bn: 'কোন দুটি গ্রহের মাঝে গ্রহাণুপুঞ্জ অবস্থিত?' },
        options: [
          { en: 'Earth and Mars', bn: 'পৃথিবী ও মঙ্গল' },
          { en: 'Mars and Jupiter', bn: 'মঙ্গল ও বৃহস্পতি' },
          { en: 'Jupiter and Saturn', bn: 'বৃহস্পতি ও শনি' },
          { en: 'Venus and Earth', bn: 'শুক্র ও পৃথিবী' },
        ],
        correctIndex: 1,
        explanation: {
          en: 'The rocky debris band orbits between the outer rocky planet (Mars) and the first gas giant (Jupiter).',
          bn: 'পাথুরে গ্রহ মঙ্গল ও গ্যাসীয় দানব বৃহস্পতির মাঝখানে গ্রহাণুপুঞ্জের অবস্থান।',
        },
      },
    ],
  },
  {
    id: 'dna_helix',
    category: { en: 'Biology', bn: 'জীববিজ্ঞান' },
    title: { en: 'DNA Double Helix', bn: 'DNA দ্বিসূত্রক গঠন' },
    subtitle: {
      en: 'Sugar-phosphate backbones, base pairing, and genetic code',
      bn: 'শর্করা-ফসফেট কাঠামো, ক্ষারক যুগল ও জেনেটিক কোড',
    },
    accentColor: '#4F46E5',
    parts: [
      {
        id: 'backbone',
        label: { en: 'Sugar-Phosphate Backbone', bn: 'শর্করা-ফসফেট কাঠামো' },
        role: {
          en: 'Antiparallel outer ribbons giving DNA its mechanical twist and structural strength.',
          bn: 'বাইরের দুটি সমান্তরাল বিপরীতমুখী সূত্রক যা DNA-কে পেঁচানো ও দৃঢ় কাঠামো দেয়।',
        },
        color: '#4F46E5',
      },
      {
        id: 'at_pair',
        label: { en: 'Adenine – Thymine (A–T)', bn: 'অ্যাডেনিন – থাইমিন (A–T)' },
        role: {
          en: 'Complementary purine-pyrimidine pair joined by two hydrogen bonds.',
          bn: 'দুটি হাইড্রোজেন বন্ধনের মাধ্যমে যুক্ত পরস্পর পরিপূরক ক্ষারক যুগল।',
        },
        color: '#0284C7',
      },
      {
        id: 'gc_pair',
        label: { en: 'Guanine – Cytosine (G–C)', bn: 'গুয়ানিন – সাইটোসিন (G–C)' },
        role: {
          en: 'Stronger base pair linked by three hydrogen bonds, increasing thermal stability.',
          bn: 'তিনটি হাইড্রোজেন বন্ধনে যুক্ত শক্তিশালী ক্ষারক যুগল, যা DNA-এর স্থিতিশীলতা বাড়ায়।',
        },
        color: '#059669',
      },
      {
        id: 'hbonds',
        label: { en: 'Hydrogen Bonds', bn: 'হাইড্রোজেন বন্ধন' },
        role: {
          en: 'Weak central bonds allowing the helix to unzip easily during replication.',
          bn: 'মাঝখানের দুর্বল বন্ধন, যা প্রতিলিপনের সময় দুটি সূত্রককে সহজে আলাদা হতে সাহায্য করে।',
        },
        color: '#D97706',
      },
    ],
    steps: [
      {
        id: 'd1',
        title: { en: '1. Twin Helical Strands', bn: '১. দুটি পেঁচানো সূত্রক' },
        explanation: {
          en: 'DNA consists of two long chains twisted around a common axis like a spiral staircase, running in opposite 5’→3’ and 3’→5’ directions.',
          bn: 'DNA দুটি দীর্ঘ চেইন দিয়ে তৈরি, যা প্যাঁচানো সিঁড়ির মতো একটি অক্ষের চারপাশে ঘুরে থাকে এবং বিপরীত দিকে (5’→3’ ও 3’→5’) চলে।',
        },
        highlightPartId: 'backbone',
        explodeTarget: 0,
        cameraPreset: 'default',
        boardFocusIndex: 0,
      },
      {
        id: 'd2',
        title: { en: '2. Chargaff’s Base Pairing', bn: '২. ক্ষারক যুগল নিয়ম' },
        explanation: {
          en: 'Adenine always pairs with Thymine (A=T) using 2 hydrogen bonds, while Guanine always pairs with Cytosine (G≡C) using 3 hydrogen bonds.',
          bn: 'অ্যাডেনিন সর্বদা থাইমিনের সাথে ২টি হাইড্রোজেন বন্ধনে (A=T) এবং গুয়ানিন সাইটোসিনের সাথে ৩টি বন্ধনে (G≡C) যুক্ত হয়।',
        },
        formula: 'A = T (2 H-bonds)  ·  G ≡ C (3 H-bonds)',
        highlightPartId: 'at_pair',
        explodeTarget: 0.45,
        cameraPreset: 'closeup',
        boardFocusIndex: 1,
      },
      {
        id: 'd3',
        title: { en: '3. Unzipping for Replication', bn: '৩. প্রতিলিপনের জন্য খোলা' },
        explanation: {
          en: 'Notice when exploded how the two sides pull apart cleanly at the central hydrogen bonds so each strand can serve as a template.',
          bn: 'মডেলটি এক্সপ্লোড করলে দেখা যায় হাইড্রোজেন বন্ধনের জায়গা থেকে দুই পাশ আলাদা হয় এবং প্রতিটি সূত্রক নতুন DNA তৈরির ছাঁচ হিসেবে কাজ করে।',
        },
        highlightPartId: 'hbonds',
        explodeTarget: 0.9,
        cameraPreset: 'top',
        boardFocusIndex: 2,
      },
    ],
    boardCommands: {
      en: [
        { type: 'heading', id: 'h1', text: 'DNA Structure & Complementary Base Pairing' },
        { type: 'node', id: 'n1', text: 'Backbone', subtext: 'Deoxyribose + Phosphate', color: '#4F46E5' },
        { type: 'node', id: 'n2', text: 'A = T Pair', subtext: '2 Hydrogen Bonds', color: '#0284C7' },
        { type: 'node', id: 'n3', text: 'G ≡ C Pair', subtext: '3 Hydrogen Bonds', color: '#059669' },
        { type: 'arrow', id: 'a1', fromId: 'n1', toId: 'n2', color: '#4F46E5' },
        { type: 'arrow', id: 'a2', fromId: 'n2', toId: 'n3', color: '#059669' },
        { type: 'formula', id: 'f1', text: '5′—A—T—G—C—3′   ↔   3′—T—A—C—G—5′' },
        { type: 'bullet', id: 'b1', text: 'One full helical turn spans 3.4 nm (10 base pairs).' },
        { type: 'callout', id: 'c1', text: 'GC-rich regions require higher temperature to denature.' },
      ],
      bn: [
        { type: 'heading', id: 'h1', text: 'DNA গঠন ও পরিপূরক ক্ষারক যুগল' },
        { type: 'node', id: 'n1', text: 'কাঠামো (Backbone)', subtext: 'ডিঅক্সিরাইবোজ + ফসফেট', color: '#4F46E5' },
        { type: 'node', id: 'n2', text: 'A = T যুগল', subtext: '২টি হাইড্রোজেন বন্ধন', color: '#0284C7' },
        { type: 'node', id: 'n3', text: 'G ≡ C যুগল', subtext: '৩টি হাইড্রোজেন বন্ধন', color: '#059669' },
        { type: 'arrow', id: 'a1', fromId: 'n1', toId: 'n2', color: '#4F46E5' },
        { type: 'arrow', id: 'a2', fromId: 'n2', toId: 'n3', color: '#059669' },
        { type: 'formula', id: 'f1', text: '5′—A—T—G—C—3′   ↔   3′—T—A—C—G—5′' },
        { type: 'bullet', id: 'b1', text: 'একটি পূর্ণ প্যাঁচের দৈর্ঘ্য ৩.৪ ন্যানোমিটার (১০ জোড়া ক্ষারক)।' },
        { type: 'callout', id: 'c1', text: 'G≡C বন্ধন বেশি হওয়ায় এটি ভাঙতে বেশি তাপশক্তি প্রয়োজন হয়।' },
      ],
    },
    notes: {
      summary: {
        en: 'DNA stores genetic instructions in the sequence of four nitrogenous bases linked along two antiparallel sugar-phosphate strands.',
        bn: 'DNA দুটি বিপরীতমুখী শর্করা-ফসফেট সূত্রকের মাঝে চারটি নাইট্রোজেন ক্ষারকের ক্রমের মাধ্যমে জীবের সকল বংশগত তথ্য সংরক্ষণ করে।',
      },
      keyPoints: [
        { en: 'Purines (A, G) always bond with Pyrimidines (T, C).', bn: 'পিউরিন (A, G) সর্বদা পাইরিমিডিনের (T, C) সাথে যুক্ত হয়।' },
        { en: 'Two strands are antiparallel: 5′→3′ and 3′→5′.', bn: 'সূত্রক দুটি বিপরীতমুখী: 5′→3′ এবং 3′→5′।' },
      ],
      formulas: [
        {
          expression: '[A] = [T]  and  [G] = [C]',
          meaning: { en: 'Chargaff’s equivalence rule', bn: 'চার্গাফের সমতা নীতি' },
        },
      ],
      examTip: {
        en: 'Count hydrogen bonds carefully: A–T has 2, while G–C has 3.',
        bn: 'পরীক্ষায় হাইড্রোজেন বন্ধনের সংখ্যা ভুল করবেন না: A–T তে ২টি এবং G–C তে ৩টি।',
      },
    },
    flashcards: [
      {
        id: 'df1',
        front: { en: 'How many hydrogen bonds join Guanine and Cytosine?', bn: 'গুয়ানিন ও সাইটোসিনের মাঝে কয়টি হাইড্রোজেন বন্ধন থাকে?' },
        back: { en: 'Three hydrogen bonds (G≡C).', bn: 'তিনটি হাইড্রোজেন বন্ধন (G≡C)।' },
      },
      {
        id: 'df2',
        front: { en: 'What makes up the outer rails of DNA?', bn: 'DNA-এর বাইরের রেল বা কাঠামো কী দিয়ে তৈরি?' },
        back: { en: 'Alternating deoxyribose sugar and phosphate groups.', bn: 'পর্যায়ক্রমিক ডিঅক্সিরাইবোজ শর্করা এবং ফসফেট গ্রুপ।' },
      },
    ],
    quiz: [
      {
        id: 'dq1',
        question: { en: 'Which base pairs with Adenine in DNA?', bn: 'DNA-তে অ্যাডেনিনের সাথে কোন ক্ষারক যুক্ত হয়?' },
        options: [
          { en: 'Cytosine', bn: 'সাইটোসিন' },
          { en: 'Guanine', bn: 'গুয়ানিন' },
          { en: 'Thymine', bn: 'থাইমিন' },
          { en: 'Uracil', bn: 'ইউরাসিল' },
        ],
        correctIndex: 2,
        explanation: {
          en: 'In DNA, Adenine pairs with Thymine via two hydrogen bonds (Uracil appears only in RNA).',
          bn: 'DNA-তে অ্যাডেনিন দুটি হাইড্রোজেন বন্ধনের মাধ্যমে থাইমিনের সাথে যুক্ত হয়।',
        },
      },
    ],
  },
  {
    id: 'human_heart',
    category: { en: 'Anatomy', bn: 'শারীরবিদ্যা' },
    title: { en: 'The Human Heart', bn: 'মানব হৃৎপিণ্ড ও রক্ত সঞ্চালন' },
    subtitle: {
      en: 'Four chambers, major vessels, and double circulation',
      bn: 'চারটি প্রকোষ্ঠ, প্রধান ধমনী ও দ্বৈত রক্ত সঞ্চালন',
    },
    accentColor: '#DC2626',
    parts: [
      {
        id: 'left_ventricle',
        label: { en: 'Left Ventricle', bn: 'বাম নিলয়' },
        role: {
          en: 'Thickest muscular chamber that pumps oxygen-rich blood through the aorta to the whole body.',
          bn: 'সবচেয়ে পুরু পেশিযুক্ত প্রকোষ্ঠ, যা অক্সিজেনসমৃদ্ধ রক্ত মহাধমনীর মাধ্যমে সারা দেহে পাম্প করে।',
        },
        color: '#DC2626',
      },
      {
        id: 'right_ventricle',
        label: { en: 'Right Ventricle', bn: 'ডান নিলয়' },
        role: {
          en: 'Pumps deoxygenated blood upward to the lungs via the pulmonary artery.',
          bn: 'কার্বন ডাই অক্সাইডযুক্ত রক্ত ফুসফুসীয় ধমনীর মাধ্যমে ফুসফুসে পাঠায়।',
        },
        color: '#2563EB',
      },
      {
        id: 'aorta',
        label: { en: 'Aorta', bn: 'মহাধমনী (Aorta)' },
        role: {
          en: 'Largest artery in the body emerging from the left ventricle in a sweeping arch.',
          bn: 'দেহের সবচেয়ে বড় ধমনী যা বাম নিলয় থেকে খিলানের মতো বাঁকা হয়ে বের হয়।',
        },
        color: '#EF4444',
      },
      {
        id: 'vena_cava',
        label: { en: 'Superior Vena Cava', bn: 'উর্ধ্ব মহাশিরা' },
        role: {
          en: 'Returns oxygen-poor venous blood from the upper body into the right atrium.',
          bn: 'দেহের উপরের অংশ থেকে অক্সিজেনবিহীন রক্ত ডান অলিন্দে ফিরিয়ে আনে।',
        },
        color: '#1D4ED8',
      },
    ],
    steps: [
      {
        id: 'h1',
        title: { en: '1. Four-Chamber Pump', bn: '১. চার প্রকোষ্ঠের পাম্প' },
        explanation: {
          en: 'The right side handles blue deoxygenated blood bound for the lungs, while the left side pumps bright oxygenated blood to every organ.',
          bn: 'হৃৎপিণ্ডের ডান অংশ ফুসফুসে অক্সিজেনবিহীন রক্ত পাঠায়, আর বাম অংশ অক্সিজেনসমৃদ্ধ রক্ত সারা শরীরে পাম্প করে।',
        },
        highlightPartId: 'right_ventricle',
        explodeTarget: 0,
        cameraPreset: 'default',
        boardFocusIndex: 0,
      },
      {
        id: 'h2',
        title: { en: '2. Systemic Output via Aorta', bn: '২. মহাধমনী দিয়ে রক্ত সরবরাহ' },
        explanation: {
          en: 'The thick left ventricle contracts forcefully to send blood into the arched Aorta, creating your pulse.',
          bn: 'বাম নিলয়ের শক্তিশালী সংকোচনের ফলে রক্ত মহাধমনীতে প্রবাহিত হয় এবং এ থেকেই নাড়ির স্পন্দন তৈরি হয়।',
        },
        formula: 'CO = HR × SV',
        highlightPartId: 'aorta',
        explodeTarget: 0.55,
        cameraPreset: 'closeup',
        boardFocusIndex: 1,
      },
    ],
    boardCommands: {
      en: [
        { type: 'heading', id: 'h1', text: 'Double Circulation Pathway' },
        { type: 'node', id: 'n1', text: 'Right Side', subtext: 'Vena Cava → Lung Circuit', color: '#2563EB' },
        { type: 'node', id: 'n2', text: 'Lungs', subtext: 'O₂ Exchange', color: '#059669' },
        { type: 'node', id: 'n3', text: 'Left Side', subtext: 'Aorta → Body Organs', color: '#DC2626' },
        { type: 'arrow', id: 'a1', fromId: 'n1', toId: 'n2', color: '#2563EB' },
        { type: 'arrow', id: 'a2', fromId: 'n2', toId: 'n3', color: '#DC2626' },
        { type: 'formula', id: 'f1', text: 'Cardiac Output (CO) = Heart Rate × Stroke Volume' },
        { type: 'callout', id: 'c1', text: 'Left ventricle wall is ~3× thicker than right ventricle to overcome systemic pressure.' },
      ],
      bn: [
        { type: 'heading', id: 'h1', text: 'দ্বৈত রক্ত সঞ্চালন পথ' },
        { type: 'node', id: 'n1', text: 'ডান অংশ', subtext: 'মহাশিরা → ফুসফুস পথ', color: '#2563EB' },
        { type: 'node', id: 'n2', text: 'ফুসফুস', subtext: 'অক্সিজেন বিনিময়', color: '#059669' },
        { type: 'node', id: 'n3', text: 'বাম অংশ', subtext: 'মহাধমনী → সমগ্র দেহ', color: '#DC2626' },
        { type: 'arrow', id: 'a1', fromId: 'n1', toId: 'n2', color: '#2563EB' },
        { type: 'arrow', id: 'a2', fromId: 'n2', toId: 'n3', color: '#DC2626' },
        { type: 'formula', id: 'f1', text: 'কার্ডিয়াক আউটপুট (CO) = হৃদস্পন্দন হার × স্ট্রোক ভলিউম' },
        { type: 'callout', id: 'c1', text: 'সারা দেহে রক্ত পাঠাতে বাম নিলয়ের প্রাচীর ডান নিলয়ের চেয়ে প্রায় ৩ গুণ পুরু।' },
      ],
    },
    notes: {
      summary: {
        en: 'The human heart operates as two synchronized pumps separated by a muscular septum so oxygenated and deoxygenated blood never mix.',
        bn: 'মানব হৃৎপিণ্ড দুটি সমন্বিত পাম্প হিসেবে কাজ করে, যা পেশিবহুল সেপ্টাম দ্বারা পৃথক থাকায় অক্সিজেনযুক্ত ও বিহীন রক্ত মিশে যায় না।',
      },
      keyPoints: [
        { en: 'Normal resting heart rate averages 60–100 beats per minute.', bn: 'স্বাভাবিক বিশ্রাম অবস্থায় হৃদস্পন্দন মিনিটে ৬০–১০০ বার।' },
        { en: 'Aorta carries high-pressure oxygenated blood from the left ventricle.', bn: 'মহাধমনী বাম নিলয় থেকে উচ্চ চাপে অক্সিজেনযুক্ত রক্ত বহন করে।' },
      ],
      formulas: [
        {
          expression: 'CO = HR × SV',
          meaning: { en: 'Cardiac output (L/min)', bn: 'প্রতি মিনিটে পাম্পকৃত রক্তের পরিমাণ' },
        },
      ],
      examTip: {
        en: 'Remember: Pulmonary artery is the only artery carrying deoxygenated blood.',
        bn: 'মনে রাখবেন: ফুসফুসীয় ধমনী একমাত্র ধমনী যা কার্বন ডাই অক্সাইডযুক্ত রক্ত বহন করে।',
      },
    },
    flashcards: [
      {
        id: 'hf1',
        front: { en: 'Which chamber has the thickest muscular wall?', bn: 'হৃৎপিণ্ডের কোন প্রকোষ্ঠের প্রাচীর সবচেয়ে পুরু?' },
        back: { en: 'Left Ventricle.', bn: 'বাম নিলয়।' },
      },
    ],
    quiz: [
      {
        id: 'hq1',
        question: { en: 'Which vessel delivers oxygenated blood to the body?', bn: 'কোন রক্তনালী সারা দেহে অক্সিজেনসমৃদ্ধ রক্ত পৌঁছে দেয়?' },
        options: [
          { en: 'Vena Cava', bn: 'মহাশিরা' },
          { en: 'Pulmonary Artery', bn: 'ফুসফুসীয় ধমনী' },
          { en: 'Aorta', bn: 'মহাধমনী' },
          { en: 'Coronary Vein', bn: 'করোনারি শিরা' },
        ],
        correctIndex: 2,
        explanation: {
          en: 'The aorta exits the left ventricle and branches out to supply oxygenated blood systemically.',
          bn: 'মহাধমনী বাম নিলয় থেকে বেরিয়ে সারা দেহে অক্সিজেনযুক্ত রক্ত সরবরাহ করে।',
        },
      },
    ],
  },
  {
    id: 'bohr_atom',
    category: { en: 'Chemistry', bn: 'রসায়ন' },
    title: { en: 'Bohr Atomic Model', bn: 'বোর পরমাণু মডেল' },
    subtitle: {
      en: 'Quantized electron shells, nucleus, and energy transitions',
      bn: 'স্থির শক্তিস্তর, নিউক্লিয়াস ও ইলেকট্রনের শক্তি বিকিরণ',
    },
    accentColor: '#0284C7',
    parts: [
      {
        id: 'nucleus',
        label: { en: 'Nucleus', bn: 'নিউক্লিয়াস' },
        role: {
          en: 'Compact positively charged center packed with protons and neutrons.',
          bn: 'প্রোটন ও নিউট্রন দ্বারা গঠিত ধনাত্মক চার্জযুক্ত কেন্দ্র।',
        },
        color: '#DC2626',
      },
      {
        id: 'shells',
        label: { en: 'Quantized Shells (n = 1, 2, 3)', bn: 'স্থির শক্তিস্তর (K, L, M)' },
        role: {
          en: 'Discrete allowed energy orbits where electrons travel without radiating energy.',
          bn: 'নির্দিষ্ট শক্তিস্তর যেখানে ইলেকট্রন শক্তি বিকিরণ না করেই আবর্তন করে।',
        },
        color: '#0284C7',
      },
      {
        id: 'electrons',
        label: { en: 'Electrons', bn: 'ইলেকট্রন' },
        role: {
          en: 'Negatively charged particles jumping between shells by absorbing or emitting photons.',
          bn: 'ঋণাত্মক চার্জযুক্ত কণা যা ফোটন শোষণ বা বিকিরণ করে শক্তিস্তর পরিবর্তন করে।',
        },
        color: '#4F46E5',
      },
    ],
    steps: [
      {
        id: 'b1',
        title: { en: '1. Dense Central Nucleus', bn: '১. ঘন কেন্দ্রীয় নিউক্লিয়াস' },
        explanation: {
          en: 'Almost all of an atom’s mass sits in the tiny nucleus containing positively charged protons and neutral neutrons.',
          bn: 'পরমাণুর প্রায় সম্পূর্ণ ভর এর অতি ক্ষুদ্র নিউক্লিয়াসে প্রোটন ও নিউট্রনের মধ্যে কেন্দ্রীভূত থাকে।',
        },
        highlightPartId: 'nucleus',
        explodeTarget: 0,
        cameraPreset: 'closeup',
        boardFocusIndex: 0,
      },
      {
        id: 'b2',
        title: { en: '2. Quantized Energy Orbits', bn: '২. কোয়ান্টাইজড শক্তিস্তর' },
        explanation: {
          en: 'Electrons occupy fixed shells (K=1, L=2, M=3). Moving outward absorbs energy; dropping inward emits a photon.',
          bn: 'ইলেকট্রন নির্দিষ্ট কক্ষপথে (K=1, L=2, M=3) থাকে। নিচের স্তর থেকে উপরে উঠলে শক্তি শোষিত হয় এবং নামলে ফোটন নির্গত হয়।',
        },
        formula: 'ΔE = hν = E₂ − E₁',
        highlightPartId: 'shells',
        explodeTarget: 0.75,
        cameraPreset: 'default',
        boardFocusIndex: 1,
      },
    ],
    boardCommands: {
      en: [
        { type: 'heading', id: 'h1', text: 'Bohr’s Postulates & Shell Capacity' },
        { type: 'node', id: 'n1', text: 'K Shell (n=1)', subtext: 'Max 2 e⁻', color: '#0284C7' },
        { type: 'node', id: 'n2', text: 'L Shell (n=2)', subtext: 'Max 8 e⁻', color: '#4F46E5' },
        { type: 'node', id: 'n3', text: 'M Shell (n=3)', subtext: 'Max 18 e⁻', color: '#059669' },
        { type: 'arrow', id: 'a1', fromId: 'n1', toId: 'n2', color: '#0284C7' },
        { type: 'arrow', id: 'a2', fromId: 'n2', toId: 'n3', color: '#059669' },
        { type: 'formula', id: 'f1', text: 'mvr = n · (h / 2π)    |    Max Electrons = 2n²' },
        { type: 'callout', id: 'c1', text: 'A photon is emitted when an electron drops from a higher orbit to a lower orbit.' },
      ],
      bn: [
        { type: 'heading', id: 'h1', text: 'বোরের স্বীকার্য ও শক্তিস্তরের ধারণক্ষমতা' },
        { type: 'node', id: 'n1', text: 'K স্তর (n=1)', subtext: 'সর্বোচ্চ ২টি ইলেকট্রন', color: '#0284C7' },
        { type: 'node', id: 'n2', text: 'L স্তর (n=2)', subtext: 'সর্বোচ্চ ৮টি ইলেকট্রন', color: '#4F46E5' },
        { type: 'node', id: 'n3', text: 'M স্তর (n=3)', subtext: 'সর্বোচ্চ ১৮টি ইলেকট্রন', color: '#059669' },
        { type: 'arrow', id: 'a1', fromId: 'n1', toId: 'n2', color: '#0284C7' },
        { type: 'arrow', id: 'a2', fromId: 'n2', toId: 'n3', color: '#059669' },
        { type: 'formula', id: 'f1', text: 'mvr = n · (h / 2π)    |    সর্বোচ্চ ইলেকট্রন = 2n²' },
        { type: 'callout', id: 'c1', text: 'উচ্চ শক্তিস্তর থেকে নিম্ন শক্তিস্তরে নামলে নির্দিষ্ট শক্তির ফোটন নির্গত হয়।' },
      ],
    },
    notes: {
      summary: {
        en: 'Niels Bohr resolved atomic collapse by proposing quantized angular momentum orbits where electrons emit light only during transitions.',
        bn: 'নিলস বোর প্রস্তাব করেন যে ইলেকট্রন কেবল নির্দিষ্ট স্থির কক্ষপথে ঘোরে এবং শক্তিস্তর পরিবর্তনের সময়ই কেবল আলো বা ফোটন বিকিরণ করে।',
      },
      keyPoints: [
        { en: 'Each shell holds up to 2n² electrons.', bn: 'প্রতিটি শক্তিস্তরে সর্বোচ্চ 2n² টি ইলেকট্রন থাকতে পারে।' },
        { en: 'Angular momentum is quantized in multiples of h/2π.', bn: 'কৌণিক ভরবেগ সর্বদা h/2π এর পূর্ণ গুণিতক।' },
      ],
      formulas: [
        { expression: 'ΔE = E₂ − E₁ = hν', meaning: { en: 'Energy of emitted photon', bn: 'নির্গত ফোটনের শক্তি' } },
        { expression: '2n²', meaning: { en: 'Maximum electrons in shell n', bn: 'n-তম শক্তিস্তরে সর্বোচ্চ ইলেকট্রন' } },
      ],
      examTip: {
        en: 'Bohr’s model works accurately for hydrogen and single-electron ions (He⁺, Li²⁺).',
        bn: 'বোরের মডেল কেবল এক ইলেকট্রনবিশিষ্ট পরমাণু বা আয়নের (H, He⁺) ক্ষেত্রে পুরোপুরি সফল।',
      },
    },
    flashcards: [
      {
        id: 'bf1',
        front: { en: 'What is the maximum number of electrons in shell n=3?', bn: 'n=3 শক্তিস্তরে সর্বোচ্চ কয়টি ইলেকট্রন থাকতে পারে?' },
        back: { en: '2 × 3² = 18 electrons.', bn: '2 × 3² = ১৮টি ইলেকট্রন।' },
      },
    ],
    quiz: [
      {
        id: 'bq1',
        question: { en: 'Which formula gives shell electron capacity?', bn: 'কোন সূত্রের মাধ্যমে শক্তিস্তরে ইলেকট্রন ধারণক্ষমতা বের করা হয়?' },
        options: [
          { en: 'n²', bn: 'n²' },
          { en: '2n', bn: '2n' },
          { en: '2n²', bn: '2n²' },
          { en: '4n²', bn: '4n²' },
        ],
        correctIndex: 2,
        explanation: {
          en: 'The 2n² rule yields 2, 8, and 18 electrons for shells n = 1, 2, and 3.',
          bn: '2n² সূত্র অনুযায়ী প্রথম, দ্বিতীয় ও তৃতীয় স্তরে যথাক্রমে ২, ৮ ও ১৮টি ইলেকট্রন থাকে।',
        },
      },
    ],
  },
  {
    id: 'plant_cell',
    category: { en: 'Biology', bn: 'জীববিজ্ঞান' },
    title: { en: 'Plant Cell Structure', bn: 'উদ্ভিদ কোষের গঠন' },
    subtitle: {
      en: 'Cell wall, central vacuole, chloroplasts, and nucleus',
      bn: 'কোষপ্রাচীর, কেন্দ্রীয় গহ্বর, ক্লোরোপ্লাস্ট ও নিউক্লিয়াস',
    },
    accentColor: '#059669',
    parts: [
      {
        id: 'cell_wall',
        label: { en: 'Cell Wall', bn: 'কোষপ্রাচীর' },
        role: {
          en: 'Rigid cellulose frame giving the plant cell its hexagonal shape and structural support.',
          bn: 'সেলুলোজ নির্মিত দৃঢ় আবরণ যা উদ্ভিদ কোষকে নির্দিষ্ট আকৃতি ও সুরক্ষা দেয়।',
        },
        color: '#15803D',
      },
      {
        id: 'vacuole',
        label: { en: 'Central Vacuole', bn: 'কেন্দ্রীয় কোষগহ্বর' },
        role: {
          en: 'Large fluid sac maintaining turgor pressure so stems and leaves stand upright.',
          bn: 'তরলপূর্ণ বড় গহ্বর যা কোষের স্ফীতি বজায় রাখে এবং উদ্ভিদকে খাড়া থাকতে সাহায্য করে।',
        },
        color: '#0EA5E9',
      },
      {
        id: 'chloroplast',
        label: { en: 'Chloroplasts', bn: 'ক্লোরোপ্লাস্ট' },
        role: {
          en: 'Green organelles housing chlorophyll where sunlight converts CO₂ and water into glucose.',
          bn: 'ক্লোরোফিলযুক্ত অঙ্গাণু যেখানে সূর্যের আলোতে সালোকসংশ্লেষণ ঘটে।',
        },
        color: '#10B981',
      },
      {
        id: 'nucleus',
        label: { en: 'Nucleus', bn: 'নিউক্লিয়াস' },
        role: {
          en: 'Control center protecting chromosomal DNA and regulating protein synthesis.',
          bn: 'কোষের নিয়ন্ত্রণ কেন্দ্র যেখানে DNA সুরক্ষিত থাকে।',
        },
        color: '#7C3AED',
      },
    ],
    steps: [
      {
        id: 'p1',
        title: { en: '1. Rigid Cellulose Wall', bn: '১. দৃঢ় কোষপ্রাচীর' },
        explanation: {
          en: 'Unlike animal cells, plants surround their soft membrane with a thick cellulose wall that prevents bursting under water pressure.',
          bn: 'প্রাণিকোষের বিপরীতে উদ্ভিদ কোষের বাইরে শক্ত সেলুলোজ প্রাচীর থাকে, যা অতিরিক্ত পানির চাপে কোষ ফেটে যাওয়া রোধ করে।',
        },
        highlightPartId: 'cell_wall',
        explodeTarget: 0,
        cameraPreset: 'default',
        boardFocusIndex: 0,
      },
      {
        id: 'p2',
        title: { en: '2. Photosynthesis Engine', bn: '২. সালোকসংশ্লেষণ কেন্দ্র' },
        explanation: {
          en: 'Explode the cell to inspect the green chloroplasts and large central vacuole working together to store water and produce sugars.',
          bn: 'কোষটি এক্সপ্লোড করে দেখুন সবুজ ক্লোরোপ্লাস্ট কীভাবে খাদ্য তৈরি করে এবং কোষগহ্বর পানি জমা রাখে।',
        },
        formula: '6CO₂ + 6H₂O → C₆H₁₂O₆ + 6O₂',
        highlightPartId: 'chloroplast',
        explodeTarget: 0.85,
        cameraPreset: 'top',
        boardFocusIndex: 1,
      },
    ],
    boardCommands: {
      en: [
        { type: 'heading', id: 'h1', text: 'Plant Cell Organelles & Photosynthesis' },
        { type: 'node', id: 'n1', text: 'Cell Wall', subtext: 'Cellulose rigidity', color: '#15803D' },
        { type: 'node', id: 'n2', text: 'Chloroplast', subtext: 'Light → Glucose', color: '#10B981' },
        { type: 'node', id: 'n3', text: 'Central Vacuole', subtext: 'Turgor & Storage', color: '#0284C7' },
        { type: 'arrow', id: 'a1', fromId: 'n1', toId: 'n2', color: '#15803D' },
        { type: 'arrow', id: 'a2', fromId: 'n2', toId: 'n3', color: '#0284C7' },
        { type: 'formula', id: 'f1', text: '6CO₂ + 6H₂O + Light → C₆H₁₂O₆ + 6O₂' },
      ],
      bn: [
        { type: 'heading', id: 'h1', text: 'উদ্ভিদ কোষের অঙ্গাণু ও সালোকসংশ্লেষণ' },
        { type: 'node', id: 'n1', text: 'কোষপ্রাচীর', subtext: 'সেলুলোজ দৃঢ়তা', color: '#15803D' },
        { type: 'node', id: 'n2', text: 'ক্লোরোপ্লাস্ট', subtext: 'আলো → গ্লুকোজ', color: '#10B981' },
        { type: 'node', id: 'n3', text: 'কোষগহ্বর', subtext: 'পানি ও চাপ নিয়ন্ত্রণ', color: '#0284C7' },
        { type: 'arrow', id: 'a1', fromId: 'n1', toId: 'n2', color: '#15803D' },
        { type: 'arrow', id: 'a2', fromId: 'n2', toId: 'n3', color: '#0284C7' },
        { type: 'formula', id: 'f1', text: '6CO₂ + 6H₂O + আলো → C₆H₁₂O₆ + 6O₂' },
      ],
    },
    notes: {
      summary: {
        en: 'Plant cells combine rigid outer support (cell wall), water storage (vacuole), and solar energy capture (chloroplasts) to sustain plant life.',
        bn: 'উদ্ভিদ কোষের কোষপ্রাচীর দৃঢ়তা দেয়, কোষগহ্বর পানি ধরে রাখে এবং ক্লোরোপ্লাস্ট সৌরশক্তি দিয়ে খাদ্য তৈরি করে।',
      },
      keyPoints: [
        { en: 'Chloroplasts are unique to plants and photosynthetic algae.', bn: 'ক্লোরোপ্লাস্ট কেবল উদ্ভিদ ও শৈবালের কোষে পাওয়া যায়।' },
      ],
      formulas: [
        {
          expression: '6CO₂ + 6H₂O → C₆H₁₂O₆ + 6O₂',
          meaning: { en: 'Balanced photosynthesis equation', bn: 'সালোকসংশ্লেষণের সমতাযুক্ত বিক্রিয়া' },
        },
      ],
      examTip: {
        en: 'Contrast plant vs. animal cells: cell wall, chloroplasts, and a large central vacuole.',
        bn: 'উদ্ভিদ ও প্রাণিকোষের প্রধান ৩টি পার্থক্য: কোষপ্রাচীর, ক্লোরোপ্লাস্ট এবং বড় কেন্দ্রীয় কোষগহ্বর।',
      },
    },
    flashcards: [
      {
        id: 'pf1',
        front: { en: 'Which organelle performs photosynthesis?', bn: 'কোন অঙ্গাণুতে সালোকসংশ্লেষণ ঘটে?' },
        back: { en: 'Chloroplast.', bn: 'ক্লোরোপ্লাস্ট।' },
      },
    ],
    quiz: [
      {
        id: 'pq1',
        question: { en: 'What polymer forms the rigid plant cell wall?', bn: 'উদ্ভিদের কোষপ্রাচীর মূলত কী দিয়ে তৈরি?' },
        options: [
          { en: 'Cellulose', bn: 'সেলুলোজ' },
          { en: 'Keratin', bn: 'কেরাটিন' },
          { en: 'Glycogen', bn: 'গ্লাইকোজেন' },
          { en: 'Starch', bn: 'শ্বেতসার' },
        ],
        correctIndex: 0,
        explanation: {
          en: 'Cellulose fibers form a cross-linked mesh outside the plasma membrane.',
          bn: 'সেলুলোজ তন্তু প্লাজমা ঝিল্লির বাইরে দৃঢ় জালিকার মতো প্রাচীর গঠন করে।',
        },
      },
    ],
  },
  {
    id: 'earth_layers',
    category: { en: 'Earth Science', bn: 'ভূগোল' },
    title: { en: 'Earth’s Internal Layers', bn: 'পৃথিবীর অভ্যন্তরীণ গঠন' },
    subtitle: {
      en: 'Crust, mantle, molten outer core, and solid inner core',
      bn: 'ভূত্বক, গুরুমণ্ডল, বহিঃকেন্দ্রমণ্ডল ও অন্তঃকেন্দ্রমণ্ডল',
    },
    accentColor: '#EA580C',
    parts: [
      {
        id: 'crust',
        label: { en: 'Crust', bn: 'ভূত্বক (Crust)' },
        role: {
          en: 'Thin outermost solid rock shell (5–70 km thick) supporting oceans and continents.',
          bn: 'সবচেয়ে বাইরের পাতলা কঠিন স্তর (৫–৭০ কিমি পুরু), যেখানে মহাদেশ ও মহাসাগর অবস্থিত।',
        },
        color: '#0284C7',
      },
      {
        id: 'mantle',
        label: { en: 'Mantle', bn: 'গুরুমণ্ডল (Mantle)' },
        role: {
          en: 'Dense silicate layer driving plate tectonics through slow thermal convection.',
          bn: 'ঘন সিলিকেট শিলাস্তর যার তাপীয় পরিচলন স্রোতের ফলে টেকটোনিক প্লেট সরে যায়।',
        },
        color: '#EA580C',
      },
      {
        id: 'outer_core',
        label: { en: 'Liquid Outer Core', bn: 'তরল বহিঃকেন্দ্রমণ্ডল' },
        role: {
          en: 'Swirling molten iron-nickel generating Earth’s protective geomagnetic field.',
          bn: 'গলিত লোহা ও নিকেলের ঘূর্ণন পৃথিবীর সুরক্ষামূলক চৌম্বকক্ষেত্র তৈরি করে।',
        },
        color: '#F59E0B',
      },
      {
        id: 'inner_core',
        label: { en: 'Solid Inner Core', bn: 'কঠিন অন্তঃকেন্দ্রমণ্ডল' },
        role: {
          en: 'Extreme pressure keeps this ~5,400 °C iron-nickel sphere completely solid.',
          bn: 'অতিরিক্ত চাপের কারণে প্রায় ৫৪০০°সে তাপমাত্রাতেও এটি সম্পূর্ণ কঠিন অবস্থায় থাকে।',
        },
        color: '#FEF08A',
      },
    ],
    steps: [
      {
        id: 'e1',
        title: { en: '1. Cutaway Overview', bn: '১. প্রস্থচ্ছেদ পরিচিতি' },
        explanation: {
          en: 'Earth is sorted by density: lighter silicate rocks float on top as the crust while heavy iron and nickel sink to the core.',
          bn: 'ঘনত্ব অনুযায়ী পৃথিবীর স্তর বিন্যস্ত: হালকা শিলা উপরে ভূত্বকে এবং ভারী লোহা-নিকেল কেন্দ্রে জমা হয়েছে।',
        },
        highlightPartId: 'crust',
        explodeTarget: 0,
        cameraPreset: 'default',
        boardFocusIndex: 0,
      },
      {
        id: 'e2',
        title: { en: '2. Magnetic Dynamo Core', bn: '২. চৌম্বকক্ষেত্র সৃষ্টিকারী কেন্দ্র' },
        explanation: {
          en: 'Explode the hemisphere to inspect how the liquid outer core churns around the solid inner core to shield us from solar radiation.',
          bn: 'স্তরগুলো আলাদা করে দেখুন কীভাবে তরল বহিঃকেন্দ্রমণ্ডল কঠিন কেন্দ্রের চারপাশে ঘুরে চৌম্বকক্ষেত্র তৈরি করে।',
        },
        highlightPartId: 'outer_core',
        explodeTarget: 0.85,
        cameraPreset: 'closeup',
        boardFocusIndex: 1,
      },
    ],
    boardCommands: {
      en: [
        { type: 'heading', id: 'h1', text: 'Earth Layers by Depth & State' },
        { type: 'node', id: 'n1', text: 'Crust', subtext: '5–70 km · Solid Rock', color: '#0284C7' },
        { type: 'node', id: 'n2', text: 'Mantle', subtext: '~2,900 km · Convection', color: '#EA580C' },
        { type: 'node', id: 'n3', text: 'Core (Outer + Inner)', subtext: 'Iron-Nickel · Magnetic', color: '#D97706' },
        { type: 'arrow', id: 'a1', fromId: 'n1', toId: 'n2', color: '#0284C7' },
        { type: 'arrow', id: 'a2', fromId: 'n2', toId: 'n3', color: '#EA580C' },
        { type: 'callout', id: 'c1', text: 'Convection inside the Mantle drives earthquakes and continental drift.' },
      ],
      bn: [
        { type: 'heading', id: 'h1', text: 'গভীরতা ও অবস্থা অনুযায়ী পৃথিবীর স্তর' },
        { type: 'node', id: 'n1', text: 'ভূত্বক', subtext: '৫–৭০ কিমি · কঠিন শিলা', color: '#0284C7' },
        { type: 'node', id: 'n2', text: 'গুরুমণ্ডল', subtext: '~২৯০০ কিমি · পরিচলন স্রোত', color: '#EA580C' },
        { type: 'node', id: 'n3', text: 'কেন্দ্রমণ্ডল', subtext: 'লোহা-নিকেল · চৌম্বকক্ষেত্র', color: '#D97706' },
        { type: 'arrow', id: 'a1', fromId: 'n1', toId: 'n2', color: '#0284C7' },
        { type: 'arrow', id: 'a2', fromId: 'n2', toId: 'n3', color: '#EA580C' },
        { type: 'callout', id: 'c1', text: 'গুরুমণ্ডলের পরিচলন স্রোতের কারণে ভূমিকম্প ও মহাদেশীয় প্লেটের সঞ্চালন ঘটে।' },
      ],
    },
    notes: {
      summary: {
        en: 'Scientists mapped Earth’s four major concentric layers using seismic P-waves and S-waves from earthquakes.',
        bn: 'ভূমিকম্পের P ও S তরঙ্গের গতিপথ বিশ্লেষণ করে বিজ্ঞানীরা পৃথিবীর অভ্যন্তরীণ ৪টি প্রধান স্তর আবিষ্কার করেছেন।',
      },
      keyPoints: [
        { en: 'The outer core is liquid; S-waves cannot pass through it.', bn: 'বহিঃকেন্দ্রমণ্ডল তরল হওয়ায় S-তরঙ্গ এর ভেতর দিয়ে যেতে পারে না।' },
      ],
      formulas: [],
      examTip: {
        en: 'Remember the inner core stays solid due to immense pressure despite extreme heat.',
        bn: 'প্রচণ্ড তাপ থাকা সত্ত্বেও অত্যাধিক চাপের কারণে অন্তঃকেন্দ্রমণ্ডল কঠিন অবস্থায় থাকে।',
      },
    },
    flashcards: [
      {
        id: 'ef1',
        front: { en: 'Which layer generates Earth’s magnetic field?', bn: 'কোন স্তর পৃথিবীর চৌম্বকক্ষেত্র তৈরি করে?' },
        back: { en: 'The molten liquid Outer Core.', bn: 'তরল গলিত বহিঃকেন্দ্রমণ্ডল।' },
      },
    ],
    quiz: [
      {
        id: 'eq1',
        question: { en: 'Why is the inner core solid despite being ~5,400 °C?', bn: 'প্রায় ৫৪০০°সে তাপমাত্রাতেও অন্তঃকেন্দ্রমণ্ডল কঠিন কেন?' },
        options: [
          { en: 'Low temperature', bn: 'কম তাপমাত্রা' },
          { en: 'Extreme pressure', bn: 'অত্যধিক চাপ' },
          { en: 'Lack of metal', bn: 'ধাতুর অভাব' },
          { en: 'Water cooling', bn: 'পানির শীতলতা' },
        ],
        correctIndex: 1,
        explanation: {
          en: 'Overlying weight produces millions of atmospheres of pressure, forcing iron atoms into a solid lattice.',
          bn: 'উপরের স্তরগুলোর বিশাল ওজনের চাপে লোহার পরমাণুগুলো কঠিন অবস্থায় জমে থাকে।',
        },
      },
    ],
  },
];

export function getLessonById(id: ModelId): LessonDefinition {
  return LESSONS.find((l) => l.id === id) ?? LESSONS[0];
}
