import { useState } from 'react';
import { FileText, Send, Volume2, VolumeX, X } from 'lucide-react';
import type { ChatMessage, Language } from '../types/studio';

interface TutorDrawerProps {
  open: boolean;
  onClose: () => void;
  language: Language;
  messages: ChatMessage[];
  isThinking: boolean;
  errorText: string | null;
  speechEnabled: boolean;
  onToggleSpeech: () => void;
  studyContext: string;
  onStudyContextChange: (val: string) => void;
  onSubmitPrompt: (prompt: string) => void;
}

const SAMPLE_PROMPTS = {
  en: [
    'Explain DNA double helix base pairing step by step',
    'Draw double circulation of the human heart on the board',
    'Show the asteroid belt and explain Kepler’s 3rd law',
    'Summarize Bohr atomic shell formula 2n² with flashcards',
  ],
  bn: [
    'DNA দ্বিসূত্রক গঠন ধাপে ধাপে বুঝিয়ে দাও',
    'বোর্ডে মানব হৃৎপিণ্ডের দ্বৈত রক্ত সঞ্চালন আঁকো',
    'সৌরজগতের গ্রহাণুপুঞ্জ ও কেপলারের সূত্র দেখাও',
    'বোর পরমাণু মডেলের 2n² সূত্র ও নোট তৈরি করো',
  ],
};

export function TutorDrawer({
  open,
  onClose,
  language,
  messages,
  isThinking,
  errorText,
  speechEnabled,
  onToggleSpeech,
  studyContext,
  onStudyContextChange,
  onSubmitPrompt,
}: TutorDrawerProps) {
  const [input, setInput] = useState('');
  const [showContext, setShowContext] = useState(false);

  if (!open) return null;

  const handleSend = (e: React.FormEvent) => {
    e.preventDefault();
    const clean = input.trim();
    if (!clean || isThinking) return;
    onSubmitPrompt(clean);
    setInput('');
  };

  return (
    <div
      className="fixed inset-0 z-50 flex justify-end bg-[#231F1B]/35"
      role="dialog"
      aria-modal="true"
      aria-label={language === 'bn' ? 'RESTART AI টিউটর চ্যাট' : 'RESTART AI Tutor Drawer'}
    >
      <div className="flex h-full w-full max-w-md flex-col border-l border-[#D8CEBB] bg-[#F3EDE0] shadow-2xl">
        {/* Header */}
        <div className="flex items-center justify-between border-b border-[#D8CEBB] bg-[#ECE5D5] px-5 py-4">
          <div>
            <h2 className="font-display text-base font-bold text-[#231F1B]">
              {language === 'bn' ? 'টিউটরকে জিজ্ঞাসা করুন' : 'Ask RESTART AI'}
            </h2>
            <p className="text-xs text-[#6B5D4D]">
              {language === 'bn'
                ? '৩ডি মডেল, বোর্ড ও নোট একসাথে আপডেট হবে'
                : 'Updates the 3D scene, whiteboard, and notes live'}
            </p>
          </div>
          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={onToggleSpeech}
              aria-label={speechEnabled ? 'Mute voice replies' : 'Enable voice replies'}
              className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-[#C6B9A0] bg-[#FBF8F1] text-[#5B4F40] hover:text-[#231F1B]"
            >
              {speechEnabled ? <Volume2 className="h-4 w-4 text-[#A6382C]" /> : <VolumeX className="h-4 w-4" />}
            </button>
            <button
              type="button"
              onClick={onClose}
              aria-label="Close tutor panel"
              className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-[#C6B9A0] bg-[#FBF8F1] text-[#5B4F40] hover:text-[#231F1B]"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        </div>

        {/* Optional Study Material Paste */}
        <div className="border-b border-[#D8CEBB] bg-[#F6F1E5] px-5 py-2.5">
          <button
            type="button"
            onClick={() => setShowContext((v) => !v)}
            className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#A6382C] hover:underline"
          >
            <FileText className="h-3.5 w-3.5" />
            <span>
              {showContext
                ? language === 'bn'
                  ? 'পাঠ্যবইয়ের টেক্সট লুকান'
                  : 'Hide textbook context'
                : language === 'bn'
                  ? 'বই বা পিডিএফ টেক্সট পেস্ট করুন'
                  : 'Paste textbook or notes context'}
            </span>
          </button>
          {showContext && (
            <textarea
              rows={3}
              value={studyContext}
              onChange={(e) => onStudyContextChange(e.target.value)}
              placeholder={
                language === 'bn'
                  ? 'যে অংশটি বুঝতে চান তা এখানে পেস্ট করুন...'
                  : 'Paste a textbook paragraph, formula, or lecture excerpt...'
              }
              className="mt-2 w-full resize-none rounded-lg border border-[#C6B9A0] bg-[#FBF8F1] p-2.5 text-xs text-[#231F1B] placeholder:text-[#9A8E7D] focus:border-[#A6382C] focus:outline-none"
            />
          )}
        </div>

        {/* Conversation */}
        <div className="flex-1 space-y-3 overflow-y-auto px-5 py-4">
          {messages.length === 0 && (
            <div className="space-y-2">
              <p className="font-mono text-[11px] font-bold uppercase tracking-wide text-[#7A6F5E]">
                {language === 'bn' ? 'একটি উদাহরণ নির্বাচন করুন:' : 'Try asking:'}
              </p>
              {SAMPLE_PROMPTS[language].map((sample) => (
                <button
                  key={sample}
                  type="button"
                  onClick={() => onSubmitPrompt(sample)}
                  className="block w-full rounded-xl border border-[#D8CEBB] bg-[#FBF8F1] px-3.5 py-2.5 text-left text-xs font-medium text-[#231F1B] hover:border-[#A6382C] hover:bg-[#F5EACF] transition-colors"
                >
                  {sample}
                </button>
              ))}
            </div>
          )}

          {messages.map((m) => (
            <div
              key={m.id}
              className={`rounded-xl px-4 py-3 text-sm leading-relaxed ${
                m.role === 'user'
                  ? 'ml-8 bg-[#231F1B] text-[#FBF8F1]'
                  : 'mr-4 border border-[#D8CEBB] bg-[#FBF8F1] text-[#231F1B]'
              }`}
            >
              <div>{m.text}</div>
              <div
                className={`mt-1 font-mono text-[10px] tabular-nums ${
                  m.role === 'user' ? 'text-[#D8CEBB]' : 'text-[#7A6F5E]'
                }`}
              >
                {m.timestamp}
              </div>
            </div>
          ))}

          {isThinking && (
            <div className="mr-8 rounded-xl border border-[#D4B876] bg-[#F5EACF] px-4 py-3 text-xs font-medium text-[#4E453B]">
              {language === 'bn'
                ? 'টিউটর ৩ডি মডেল ও বোর্ড প্রস্তুত করছে...'
                : 'Preparing your 3D view, whiteboard sketch, and notes...'}
            </div>
          )}

          {errorText && (
            <div className="rounded-xl border border-[#D9A79F] bg-[#F5DCD7] px-3.5 py-2.5 text-xs font-medium text-[#882C22]">
              {errorText}
            </div>
          )}
        </div>

        {/* Input */}
        <form onSubmit={handleSend} className="border-t border-[#D8CEBB] bg-[#ECE5D5] p-4">
          <div className="flex items-center gap-2">
            <input
              type="text"
              value={input}
              onChange={(e) => setInput(e.target.value)}
              placeholder={
                language === 'bn'
                  ? 'যেকোনো প্রশ্ন লিখুন...'
                  : 'Ask any study question...'
              }
              className="flex-1 rounded-xl border border-[#C6B9A0] bg-[#FBF8F1] px-3.5 py-2.5 text-sm text-[#231F1B] placeholder:text-[#9A8E7D] focus:border-[#A6382C] focus:outline-none"
            />
            <button
              type="submit"
              disabled={isThinking || !input.trim()}
              aria-label="Send question"
              className="inline-flex h-10 w-10 items-center justify-center rounded-xl bg-[#231F1B] text-[#FBF8F1] hover:bg-[#3A332C] disabled:bg-[#D8CEBB] disabled:text-[#7A6F5E]"
            >
              <Send className="h-4 w-4" />
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
