import { useState } from 'react';
import { BookOpen, CheckCircle2, Copy, Download, Plus, RotateCw, Trash2 } from 'lucide-react';
import type { CustomSavedNote, Language, LessonDefinition } from '../types/studio';
import { calculateQuizScore, formatLessonAsMarkdown } from '../utils/lessonLogic';

interface NotesQuizPanelProps {
  lesson: LessonDefinition;
  language: Language;
  customNotes: CustomSavedNote[];
  aiNoteBullets: string[];
  aiFormulas: { expression: string; meaning: string }[];
  aiFlashcards: { front: string; back: string }[];
  onAddNote: (title: string, content: string) => void;
  onDeleteNote: (id: string) => void;
}

type InnerTab = 'notes' | 'flashcards' | 'quiz';

export function NotesQuizPanel({
  lesson,
  language,
  customNotes,
  aiNoteBullets,
  aiFormulas,
  aiFlashcards,
  onAddNote,
  onDeleteNote,
}: NotesQuizPanelProps) {
  const [innerTab, setInnerTab] = useState<InnerTab>('notes');
  const [flippedMap, setFlippedMap] = useState<Record<string, boolean>>({});
  const [answers, setAnswers] = useState<Record<number, number>>({});
  const [newTitle, setNewTitle] = useState('');
  const [newContent, setNewContent] = useState('');
  const [copied, setCopied] = useState(false);

  const allFlashcards = [
    ...lesson.flashcards.map((fc) => ({
      id: fc.id,
      front: fc.front[language],
      back: fc.back[language],
    })),
    ...aiFlashcards.map((fc, idx) => ({
      id: `ai-fc-${idx}`,
      front: fc.front,
      back: fc.back,
    })),
  ];

  const quizScore = calculateQuizScore(
    lesson.quiz.map((q) => q.correctIndex),
    answers
  );

  const handleSaveNote = (e: React.FormEvent) => {
    e.preventDefault();
    const cleanTitle = newTitle.trim();
    const cleanBody = newContent.trim();
    if (!cleanTitle || !cleanBody) return;
    onAddNote(cleanTitle, cleanBody);
    setNewTitle('');
    setNewContent('');
  };

  const handleExportMd = () => {
    const md = formatLessonAsMarkdown(lesson, language, customNotes);
    const blob = new Blob([md], { type: 'text/markdown;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${lesson.id}-notes.md`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const handleCopyMd = async () => {
    const md = formatLessonAsMarkdown(lesson, language, customNotes);
    await navigator.clipboard?.writeText(md);
    setCopied(true);
    window.setTimeout(() => setCopied(false), 1800);
  };

  return (
    <div className="mx-auto max-w-5xl space-y-6">
      {/* Sub-navigation + Export */}
      <div className="flex flex-wrap items-center justify-between gap-4 border-b border-[#D8CEBB] pb-4">
        <div className="flex items-center gap-1 rounded-lg border border-[#D8CEBB] bg-[#ECE5D5] p-1" role="tablist">
          {([
            ['notes', language === 'bn' ? 'অটো নোট' : 'Auto Notes'],
            ['flashcards', language === 'bn' ? 'ফ্ল্যাশকার্ড' : 'Flashcards'],
            ['quiz', language === 'bn' ? 'কুইজ' : 'Quick Quiz'],
          ] as [InnerTab, string][]).map(([tab, label]) => (
            <button
              key={tab}
              type="button"
              role="tab"
              aria-selected={innerTab === tab}
              onClick={() => setInnerTab(tab)}
              className={`rounded-md px-3.5 py-1.5 text-xs font-semibold transition-colors whitespace-nowrap shrink-0 ${
                innerTab === tab
                  ? 'bg-[#FBF8F1] text-[#A6382C] shadow-sm border border-[#D8CEBB]'
                  : 'text-[#6B5D4D] hover:text-[#231F1B] border border-transparent'
              }`}
            >
              {label}
            </button>
          ))}
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={handleCopyMd}
            className="inline-flex items-center gap-1.5 rounded-lg border border-[#C6B9A0] bg-[#FBF8F1] px-3 py-1.5 text-xs font-semibold text-[#231F1B] hover:border-[#A6382C] hover:text-[#A6382C] whitespace-nowrap shrink-0 transition-colors"
          >
            <Copy className="h-3.5 w-3.5" />
            <span>{copied ? (language === 'bn' ? 'কপি হয়েছে' : 'Copied') : language === 'bn' ? 'কপি' : 'Copy'}</span>
          </button>
          <button
            type="button"
            onClick={handleExportMd}
            className="inline-flex items-center gap-1.5 rounded-lg bg-[#231F1B] px-3 py-1.5 text-xs font-semibold text-[#FBF8F1] hover:bg-[#3A332C] whitespace-nowrap shrink-0 transition-colors"
          >
            <Download className="h-3.5 w-3.5" />
            <span>{language === 'bn' ? 'ডাউনলোড .md' : 'Export .md'}</span>
          </button>
        </div>
      </div>

      {/* NOTES VIEW */}
      {innerTab === 'notes' && (
        <div className="grid gap-6 lg:grid-cols-3">
          <div className="space-y-5 lg:col-span-2">
            <section className="rounded-xl border border-[#D8CEBB] bg-[#FBF8F1] p-6 shadow-xs">
              <div className="flex items-center gap-2 font-mono text-[11px] font-semibold uppercase tracking-wide text-[#7A6F5E]">
                <BookOpen className="h-3.5 w-3.5 text-[#A6382C]" />
                <span>{lesson.category[language]} · {language === 'bn' ? 'স্বয়ংক্রিয় সারাংশ' : 'Auto Summary'}</span>
              </div>
              <h2 className="mt-2 font-display text-2xl font-bold text-[#231F1B]">
                {lesson.title[language]}
              </h2>
              <p className="mt-3 text-sm leading-relaxed text-[#4E453B]">
                {lesson.notes.summary[language]}
              </p>

              <div className="mt-5 border-t border-[#D8CEBB] pt-4">
                <h3 className="text-sm font-bold text-[#231F1B]">
                  {language === 'bn' ? 'মূল পয়েন্টসমূহ' : 'Key Takeaways'}
                </h3>
                <ul className="mt-3 space-y-2 text-sm text-[#4E453B]">
                  {lesson.notes.keyPoints.map((pt, i) => (
                    <li key={i} className="flex items-start gap-2.5">
                      <span className="mt-2 h-1.5 w-1.5 rounded-full bg-[#A6382C] shrink-0" />
                      <span>{pt[language]}</span>
                    </li>
                  ))}
                  {aiNoteBullets.map((pt, i) => (
                    <li key={`ai-${i}`} className="flex items-start gap-2.5">
                      <span className="mt-2 h-1.5 w-1.5 rounded-full bg-[#2D6E4E] shrink-0" />
                      <span>{pt}</span>
                    </li>
                  ))}
                </ul>
              </div>

              {(lesson.notes.formulas.length > 0 || aiFormulas.length > 0) && (
                <div className="mt-5 border-t border-[#D8CEBB] pt-4">
                  <h3 className="text-sm font-bold text-[#231F1B]">
                    {language === 'bn' ? 'গুরুত্বপূর্ণ সূত্র' : 'Key Formulas'}
                  </h3>
                  <div className="mt-3 grid gap-2.5 sm:grid-cols-2">
                    {lesson.notes.formulas.map((f, i) => (
                      <div key={i} className="rounded-xl border border-[#D8CEBB] bg-[#F6F1E5] p-3">
                        <div className="font-mono text-sm font-bold text-[#A6382C] tabular-nums">
                          {f.expression}
                        </div>
                        <div className="mt-1 text-xs text-[#6B5D4D]">{f.meaning[language]}</div>
                      </div>
                    ))}
                    {aiFormulas.map((f, i) => (
                      <div key={`af-${i}`} className="rounded-xl border border-[#D4B876] bg-[#F5EACF] p-3">
                        <div className="font-mono text-sm font-bold text-[#882C22] tabular-nums">
                          {f.expression}
                        </div>
                        <div className="mt-1 text-xs text-[#5B4F40]">{f.meaning}</div>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              <div className="mt-5 rounded-xl border border-[#D4B876] bg-[#F5EACF] p-4 text-xs leading-relaxed text-[#4E453B]">
                <strong className="font-bold text-[#231F1B]">
                  {language === 'bn' ? 'পরীক্ষার টিপস: ' : 'Exam Tip: '}
                </strong>
                {lesson.notes.examTip[language]}
              </div>
            </section>

            {/* Saved custom notes list */}
            <section className="rounded-xl border border-[#D8CEBB] bg-[#FBF8F1] p-6 shadow-xs">
              <h3 className="text-base font-bold text-[#231F1B]">
                {language === 'bn' ? 'আমার সংরক্ষিত নোট' : 'My Saved Notes'} ({customNotes.length})
              </h3>
              {customNotes.length === 0 ? (
                <p className="mt-2 text-sm text-[#7A6F5E]">
                  {language === 'bn'
                    ? 'এখনো কোনো নিজস্ব নোট সংরক্ষণ করা হয়নি। ডানপাশের ফর্ম থেকে যোগ করুন।'
                    : 'No custom notes saved yet. Add one using the notebook form.'}
                </p>
              ) : (
                <div className="mt-4 space-y-3">
                  {customNotes.map((note) => (
                    <div
                      key={note.id}
                      className="flex items-start justify-between gap-3 border-b border-[#D8CEBB] pb-3 last:border-b-0 last:pb-0"
                    >
                      <div>
                        <div className="text-sm font-bold text-[#231F1B]">{note.title}</div>
                        <p className="mt-1 text-xs leading-relaxed text-[#4E453B] whitespace-pre-wrap">
                          {note.content}
                        </p>
                        <div className="mt-1 font-mono text-[11px] text-[#7A6F5E] tabular-nums">{note.createdAt}</div>
                      </div>
                      <button
                        type="button"
                        onClick={() => onDeleteNote(note.id)}
                        aria-label={`Delete note ${note.title}`}
                        className="rounded-lg p-1.5 text-[#7A6F5E] hover:bg-[#F5DCD7] hover:text-[#A6382C]"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  ))}
                </div>
              )}
            </section>
          </div>

          {/* Add Custom Note Form */}
          <form
            onSubmit={handleSaveNote}
            className="h-fit space-y-3.5 rounded-xl border border-[#D8CEBB] bg-[#FBF8F1] p-5 shadow-xs"
          >
            <h3 className="text-sm font-bold text-[#231F1B]">
              {language === 'bn' ? 'নতুন নোট যোগ করুন' : 'Add Study Note'}
            </h3>
            <div>
              <label htmlFor="note-title" className="block text-xs font-semibold text-[#6B5D4D]">
                {language === 'bn' ? 'শিরোনাম' : 'Title'}
              </label>
              <input
                id="note-title"
                type="text"
                required
                value={newTitle}
                onChange={(e) => setNewTitle(e.target.value)}
                placeholder={language === 'bn' ? 'যেমন: নিউটনের মহাকর্ষ সূত্র' : 'e.g. Kepler 3rd Law'}
                className="mt-1 w-full rounded-lg border border-[#C6B9A0] bg-[#F6F1E5] px-3 py-2 text-sm text-[#231F1B] placeholder:text-[#9A8E7D] focus:border-[#A6382C] focus:bg-[#FBF8F1] focus:outline-none"
              />
            </div>
            <div>
              <label htmlFor="note-body" className="block text-xs font-semibold text-[#6B5D4D]">
                {language === 'bn' ? 'বিস্তারিত' : 'Note details'}
              </label>
              <textarea
                id="note-body"
                required
                rows={4}
                value={newContent}
                onChange={(e) => setNewContent(e.target.value)}
                placeholder={language === 'bn' ? 'গুরুত্বপূর্ণ তথ্য লিখুন...' : 'Write key facts to remember...'}
                className="mt-1 w-full resize-none rounded-lg border border-[#C6B9A0] bg-[#F6F1E5] px-3 py-2 text-sm text-[#231F1B] placeholder:text-[#9A8E7D] focus:border-[#A6382C] focus:bg-[#FBF8F1] focus:outline-none"
              />
            </div>
            <button
              type="submit"
              className="inline-flex w-full items-center justify-center gap-1.5 rounded-lg border border-[#A6382C]/40 bg-[#231F1B] px-4 py-2 text-xs font-semibold text-[#FBF8F1] hover:bg-[#3A332C] transition-colors"
            >
              <Plus className="h-3.5 w-3.5 text-[#F5C77E]" />
              <span>{language === 'bn' ? 'নোট সংরক্ষণ করুন' : 'Save Note'}</span>
            </button>
          </form>
        </div>
      )}

      {/* FLASHCARDS VIEW */}
      {innerTab === 'flashcards' && (
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {allFlashcards.map((fc) => {
            const flipped = Boolean(flippedMap[fc.id]);
            return (
              <button
                key={fc.id}
                type="button"
                onClick={() => setFlippedMap((prev) => ({ ...prev, [fc.id]: !prev[fc.id] }))}
                className={`flex min-h-[168px] flex-col justify-between rounded-xl border p-5 text-left transition-all shadow-xs ${
                  flipped
                    ? 'border-[#D4B876] bg-[#F5EACF]'
                    : 'border-[#D8CEBB] bg-[#FBF8F1] hover:border-[#A6382C]/50'
                }`}
              >
                <div className="flex items-center justify-between font-mono text-[11px] font-bold uppercase tracking-wide text-[#7A6F5E]">
                  <span className={flipped ? 'text-[#A6382C]' : ''}>
                    {flipped
                      ? language === 'bn'
                        ? 'উত্তর'
                        : 'Answer'
                      : language === 'bn'
                        ? 'প্রশ্ন'
                        : 'Question'}
                  </span>
                  <RotateCw className="h-3.5 w-3.5" />
                </div>
                <div className="mt-3 text-sm font-semibold leading-relaxed text-[#231F1B]">
                  {flipped ? fc.back : fc.front}
                </div>
                <div className="mt-4 text-[11px] text-[#7A6F5E]">
                  {language === 'bn' ? 'উল্টাতে ক্লিক করুন' : 'Click to flip'}
                </div>
              </button>
            );
          })}
        </div>
      )}

      {/* QUIZ VIEW */}
      {innerTab === 'quiz' && (
        <div className="space-y-5">
          <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-[#D8CEBB] bg-[#FBF8F1] px-5 py-4 shadow-xs">
            <div>
              <div className="font-mono text-[11px] uppercase tracking-wide text-[#7A6F5E]">
                {language === 'bn' ? 'বর্তমান ফলাফল' : 'Live Quiz Score'}
              </div>
              <div className="mt-0.5 font-mono text-xl font-bold text-[#231F1B] tabular-nums">
                {quizScore.correct} / {quizScore.total} <span className="text-[#A6382C]">({quizScore.percent}%)</span>
              </div>
            </div>
            <button
              type="button"
              onClick={() => setAnswers({})}
              className="rounded-lg border border-[#C6B9A0] bg-[#F6F1E5] px-3 py-1.5 text-xs font-semibold text-[#231F1B] hover:border-[#A6382C] hover:text-[#A6382C]"
            >
              {language === 'bn' ? 'আবার শুরু করুন' : 'Reset Quiz'}
            </button>
          </div>

          {lesson.quiz.map((q, qIdx) => {
            const chosen = answers[qIdx];
            const isAnswered = chosen !== undefined;
            const isCorrect = chosen === q.correctIndex;
            return (
              <div key={q.id} className="rounded-xl border border-[#D8CEBB] bg-[#FBF8F1] p-5 shadow-xs">
                <h3 className="text-sm font-bold text-[#231F1B]">
                  {qIdx + 1}. {q.question[language]}
                </h3>
                <div className="mt-3 grid gap-2 sm:grid-cols-2">
                  {q.options.map((opt, oIdx) => {
                    const picked = chosen === oIdx;
                    let cls =
                      'border-[#D8CEBB] bg-[#F6F1E5] text-[#231F1B] hover:border-[#A6382C]/60';
                    if (isAnswered) {
                      if (oIdx === q.correctIndex) {
                        cls = 'border-[#2D6E4E] bg-[#E3EFE8] text-[#1E4F37]';
                      } else if (picked) {
                        cls = 'border-[#A6382C] bg-[#F5DCD7] text-[#882C22]';
                      }
                    }
                    return (
                      <button
                        key={oIdx}
                        type="button"
                        onClick={() => setAnswers((prev) => ({ ...prev, [qIdx]: oIdx }))}
                        className={`rounded-xl border px-3.5 py-2.5 text-left text-xs font-semibold transition-colors ${cls}`}
                      >
                        {opt[language]}
                      </button>
                    );
                  })}
                </div>
                {isAnswered && (
                  <div className="mt-3 flex items-start gap-2 rounded-xl border border-[#D4B876] bg-[#F5EACF] p-3 text-xs text-[#4E453B]">
                    <CheckCircle2
                      className={`mt-0.5 h-4 w-4 shrink-0 ${
                        isCorrect ? 'text-[#2D6E4E]' : 'text-[#A6382C]'
                      }`}
                    />
                    <span>
                      <strong className="text-[#231F1B]">
                        {isCorrect
                          ? language === 'bn'
                            ? 'সঠিক! '
                            : 'Correct! '
                          : language === 'bn'
                            ? 'আবার দেখুন: '
                            : 'Review: '}
                      </strong>
                      {q.explanation[language]}
                    </span>
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
