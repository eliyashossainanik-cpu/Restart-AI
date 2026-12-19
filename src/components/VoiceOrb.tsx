import { Check, Mic, MicOff, X } from 'lucide-react';
import type { Language } from '../types/studio';

interface VoiceOrbProps {
  language: Language;
  isListening: boolean;
  isThinking: boolean;
  transcriptPreview: string;
  liveDraft?: string;
  activeQuestion?: string;
  voiceSupported: boolean;
  onToggleListen: () => void;
  onDoneListening?: () => void;
  onCancelListening?: () => void;
}

export function VoiceOrb({
  language,
  isListening,
  isThinking,
  transcriptPreview,
  liveDraft = '',
  activeQuestion,
  voiceSupported,
  onToggleListen,
  onDoneListening,
  onCancelListening,
}: VoiceOrbProps) {
  const pillText = isThinking
    ? language === 'bn'
      ? '২ডি ও ৩ডি লেসন তৈরি হচ্ছে...'
      : 'Building 2D & 3D lesson...'
    : isListening
      ? language === 'bn'
        ? 'শুনছি... কথা শেষে সম্পন্ন চাপুন'
        : 'Listening... tap Done when finished'
      : activeQuestion
        ? activeQuestion
        : voiceSupported
          ? language === 'bn'
            ? 'কথা বলতে চাপুন'
            : 'Tap to speak'
          : language === 'bn'
            ? 'যেকোনো প্রশ্ন করুন'
            : 'Ask anything';

  return (
    <div className="flex w-full flex-col items-center gap-2">
      <button
        type="button"
        onClick={isListening ? onDoneListening : onToggleListen}
        aria-label={isListening ? 'Finish voice listening' : 'Start voice listening'}
        aria-pressed={isListening}
        className={`relative flex h-13 w-13 items-center justify-center rounded-full border border-[#E5E3DC] bg-white shadow-md transition-transform hover:scale-105 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#4F46E5] ${
          isListening ? 'orb-listening border-[#DC2626]/50' : ''
        }`}
      >
        <svg viewBox="0 0 48 48" className="h-7 w-7" aria-hidden="true">
          <defs>
            <linearGradient id="protivaStarGrad" x1="0" y1="0" x2="1" y2="1">
              <stop offset="0%" stopColor="#6366F1" />
              <stop offset="50%" stopColor="#EC4899" />
              <stop offset="100%" stopColor="#F59E0B" />
            </linearGradient>
          </defs>
          <path
            d="M24 4 L29 19 L44 24 L29 29 L24 44 L19 29 L4 24 L19 19 Z"
            fill="url(#protivaStarGrad)"
          />
          <circle cx="24" cy="24" r="4" fill="#FFFFFF" />
        </svg>

        <span
          className={`absolute -bottom-0.5 -right-0.5 flex h-6 w-6 items-center justify-center rounded-full border-2 border-white text-white shadow-sm ${
            isListening ? 'bg-[#DC2626]' : 'bg-[#6D28D9]'
          }`}
          aria-hidden="true"
        >
          {isListening ? <Mic className="h-3.5 w-3.5" /> : <MicOff className="h-3 w-3 opacity-90" />}
        </span>
      </button>

      {/* Dark charcoal status pill */}
      <div
        className={`max-w-[90vw] truncate rounded-full px-4 py-1 text-xs font-medium tracking-wide text-white shadow-sm ${
          isListening ? 'bg-[#DC2626]' : 'bg-[#1E1B2E]'
        }`}
      >
        {pillText}
      </div>

      {/* Live Continuous Voice Capture Card with Cancel & Done */}
      {isListening && (
        <div className="flex w-full max-w-[680px] flex-wrap items-center justify-between gap-2 rounded-2xl border border-[#FCA5A5] bg-white px-4 py-2.5 shadow-sm">
          <div className="min-w-0 flex-1 text-left">
            <p className="text-[11px] font-semibold text-[#DC2626]">
              {language === 'bn' ? 'লাইভ ভয়েস ইনপুট চালু' : 'Live Voice Capture'}
            </p>
            <p className="mt-0.5 truncate text-xs sm:text-sm text-[#18181B]">
              {liveDraft.trim() ||
                (language === 'bn'
                  ? 'আপনার পুরো প্রশ্নটি বলুন — থামবে না যতক্ষণ না আপনি “সম্পন্ন” চাপেন...'
                  : 'Keep speaking your full question — press Done when ready...')}
            </p>
          </div>
          <div className="flex shrink-0 items-center gap-1.5">
            <button
              type="button"
              onClick={onCancelListening}
              className="inline-flex items-center gap-1 rounded-full border border-[#E5E3DC] bg-[#F7F6F2] px-3 py-1.5 text-xs font-medium text-[#52525B] hover:bg-[#ECEAE4]"
            >
              <X className="h-3.5 w-3.5" />
              <span>{language === 'bn' ? 'বাতিল' : 'Cancel'}</span>
            </button>
            <button
              type="button"
              onClick={onDoneListening}
              className="inline-flex items-center gap-1 rounded-full bg-[#15803D] px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-[#166534]"
            >
              <Check className="h-3.5 w-3.5" />
              <span>{language === 'bn' ? 'সম্পন্ন' : 'Done'}</span>
            </button>
          </div>
        </div>
      )}

      {!isListening && transcriptPreview && transcriptPreview !== activeQuestion && (
        <p className="max-w-md text-center text-xs text-[#52525B] line-clamp-2">
          “{transcriptPreview}”
        </p>
      )}
    </div>
  );
}
