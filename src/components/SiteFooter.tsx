import { useState } from 'react';
import { ShieldCheck, X } from 'lucide-react';
import { PWAInstallButton } from './PWAInstallButton';

interface SiteFooterProps {
  language: 'bn' | 'en';
  onNavigate: (tab: 'video' | 'studio' | 'whiteboard' | 'notes' | 'dashboard' | 'admin') => void;
  isAdmin: boolean;
}

const LOGO_PATH = '/assets/aistudio/photo_2026-07-19_01-35-00_8d4fdb9b.jpg';

export function SiteFooter({ language, onNavigate, isAdmin }: SiteFooterProps) {
  const [legalModal, setLegalModal] = useState<'privacy' | 'terms' | 'about' | null>(null);

  return (
    <>
      <footer className="mt-10 border-t border-[#D8CEBB] bg-[#ECE5D5]">
        <div className="mx-auto max-w-[1440px] px-4 py-8 sm:px-6 lg:px-8">
          <div className="grid grid-cols-2 gap-8 md:grid-cols-4">
            {/* Brand */}
            <div className="col-span-2 md:col-span-1">
              <div className="flex items-center gap-2">
                <span className="flex h-7 w-[108px] items-center justify-center overflow-hidden rounded-md bg-[#231F1B] px-1.5 shadow-sm">
                  <img
                    src={LOGO_PATH}
                    alt="RESTART AI"
                    className="h-[96px] w-[96px] max-w-none scale-[1.16] object-contain mix-blend-screen"
                  />
                </span>
                <span className="rounded border border-[#A6382C]/35 bg-[#A6382C]/10 px-1.5 py-0.5 font-mono text-[10px] font-bold text-[#A6382C]">
                  AI
                </span>
              </div>
              <p className="mt-3 max-w-xs text-xs leading-relaxed text-[#63594B]">
                {language === 'bn'
                  ? 'বাংলাদেশের শিক্ষার্থীদের জন্য ২ডি হোয়াইটবোর্ড, ৩ডি ল্যাব ও বাংলা ভয়েসসহ স্মার্ট শিক্ষা স্টুডিও।'
                  : 'A warm bilingual classroom combining live 2D sketches, interactive 3D models, and structured study notes.'}
              </p>
            </div>

            {/* Learning */}
            <div>
              <h3 className="font-mono text-[11px] font-bold uppercase tracking-wider text-[#231F1B]">
                {language === 'bn' ? 'শেখার মাধ্যম' : 'Learning'}
              </h3>
              <ul className="mt-3 space-y-2 text-xs font-medium text-[#63594B]">
                <li>
                  <button type="button" onClick={() => onNavigate('video')} className="hover:text-[#A6382C] transition-colors">
                    {language === 'bn' ? 'ক্লাসরুম স্টুডিও' : 'Classroom Studio'}
                  </button>
                </li>
                <li>
                  <button type="button" onClick={() => onNavigate('studio')} className="hover:text-[#A6382C] transition-colors">
                    {language === 'bn' ? '৩ডি সায়েন্স ল্যাব' : '3D Science Lab'}
                  </button>
                </li>
                <li>
                  <button type="button" onClick={() => onNavigate('whiteboard')} className="hover:text-[#A6382C] transition-colors">
                    {language === 'bn' ? 'হোয়াইটবোর্ড' : 'Whiteboard'}
                  </button>
                </li>
                <li>
                  <button type="button" onClick={() => onNavigate('notes')} className="hover:text-[#A6382C] transition-colors">
                    {language === 'bn' ? 'স্টাডি নোটস' : 'Study Notes'}
                  </button>
                </li>
              </ul>
            </div>

            {/* Account */}
            <div>
              <h3 className="font-mono text-[11px] font-bold uppercase tracking-wider text-[#231F1B]">
                {language === 'bn' ? 'অ্যাকাউন্ট ও অ্যাপ' : 'Account'}
              </h3>
              <ul className="mt-3 space-y-2 text-xs font-medium text-[#63594B]">
                <li>
                  <button type="button" onClick={() => onNavigate('dashboard')} className="hover:text-[#A6382C] transition-colors">
                    {language === 'bn' ? 'স্টুডেন্ট ড্যাশবোর্ড' : 'Student Dashboard'}
                  </button>
                </li>
                {isAdmin && (
                  <li>
                    <button type="button" onClick={() => onNavigate('admin')} className="hover:text-[#A6382C] transition-colors">
                      {language === 'bn' ? 'অ্যাডমিন প্যানেল' : 'Admin Console'}
                    </button>
                  </li>
                )}
                <li>
                  <PWAInstallButton language={language} variant="footer" />
                </li>
                <li>
                  <button type="button" onClick={() => setLegalModal('about')} className="hover:text-[#A6382C] transition-colors">
                    {language === 'bn' ? 'আমাদের সম্পর্কে' : 'About RESTART AI'}
                  </button>
                </li>
              </ul>
            </div>

            {/* Legal & Trust */}
            <div>
              <h3 className="font-mono text-[11px] font-bold uppercase tracking-wider text-[#231F1B]">
                {language === 'bn' ? 'নীতিমালা ও নিরাপত্তা' : 'Legal & Privacy'}
              </h3>
              <ul className="mt-3 space-y-2 text-xs font-medium text-[#63594B]">
                <li>
                  <button type="button" onClick={() => setLegalModal('privacy')} className="hover:text-[#A6382C] transition-colors">
                    {language === 'bn' ? 'গোপনীয়তা নীতি' : 'Privacy Policy'}
                  </button>
                </li>
                <li>
                  <button type="button" onClick={() => setLegalModal('terms')} className="hover:text-[#A6382C] transition-colors">
                    {language === 'bn' ? 'ব্যবহারের শর্তাবলি' : 'Terms of Service'}
                  </button>
                </li>
                <li className="flex items-center gap-1.5 pt-1 font-mono text-[11px] font-semibold text-[#2D6E4E]">
                  <ShieldCheck className="h-3.5 w-3.5 shrink-0" />
                  <span>{language === 'bn' ? 'সুরক্ষিত ডেটা ব্যবস্থা' : 'Secured Auth & Rules'}</span>
                </li>
              </ul>
            </div>
          </div>

          <div className="mt-7 flex flex-wrap items-center justify-between gap-3 border-t border-[#D8CEBB] pt-4 font-mono text-[11px] text-[#7A6F5E]">
            <span>© {new Date().getFullYear()} RESTART AI · {language === 'bn' ? 'সর্বস্বত্ব সংরক্ষিত' : 'All rights reserved'}</span>
            <span>{language === 'bn' ? 'শিক্ষার্থীদের জন্য নির্মিত' : 'Built for focused learners'}</span>
          </div>
        </div>
      </footer>

      {legalModal && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-[#231F1B]/55 p-4 backdrop-blur-[2px]"
          role="dialog"
          aria-modal="true"
        >
          <div className="restart-brackets w-full max-w-lg rounded-xl border border-[#D8CEBB] bg-[#FBF8F1] p-6 shadow-2xl">
            <div className="flex items-center justify-between gap-3">
              <h3 className="font-display text-lg font-bold text-[#231F1B]">
                {legalModal === 'privacy'
                  ? language === 'bn' ? 'গোপনীয়তা নীতি' : 'Privacy Policy'
                  : legalModal === 'terms'
                    ? language === 'bn' ? 'ব্যবহারের শর্তাবলি' : 'Terms of Service'
                    : language === 'bn' ? 'RESTART AI সম্পর্কে' : 'About RESTART AI'}
              </h3>
              <button
                type="button"
                onClick={() => setLegalModal(null)}
                className="rounded-lg p-1.5 text-[#7A6F5E] hover:bg-[#ECE5D5] hover:text-[#231F1B]"
                aria-label="Close"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <div className="mt-3 space-y-2.5 text-sm leading-relaxed text-[#4E453B]">
              {legalModal === 'privacy' && (
                <>
                  <p>
                    {language === 'bn'
                      ? 'তোমার ইমেইল ও ব্যক্তিগত তথ্য আলাদা সুরক্ষিত সংগ্রহশালায় রাখা হয়—অন্য কোনো শিক্ষার্থী তা দেখতে পারে না।'
                      : 'Your email and account metadata are isolated strictly to your own account and administrators.'}
                  </p>
                  <p>
                    {language === 'bn'
                      ? 'সব AI রিকোয়েস্ট নিরাপদ সার্ভার প্রক্সির মাধ্যমে প্রসেস হয়; কোনো গোপন চাবি ব্রাউজারে প্রকাশ করা হয় না।'
                      : 'All AI generation requests are routed securely through the backend server without exposing private credentials.'}
                  </p>
                </>
              )}
              {legalModal === 'terms' && (
                <>
                  <p>
                    {language === 'bn'
                      ? 'RESTART AI শুধুমাত্র শিক্ষামূলক কাজে ব্যবহারের জন্য। প্রতিটি অ্যাকাউন্টে দৈনিক ন্যায্য ব্যবহারের কোটা প্রযোজ্য।'
                      : 'RESTART AI is intended strictly for educational use with fair daily usage quotas per account.'}
                  </p>
                  <p>
                    {language === 'bn'
                      ? 'অপব্যবহার, অটোমেটেড স্প্যাম বা অননুমোদিত অ্যাক্সেসের চেষ্টা করলে অ্যাকাউন্ট স্থগিত হতে পারে।'
                      : 'Automated abuse, spam, or attempts to bypass quotas may result in account suspension.'}
                  </p>
                </>
              )}
              {legalModal === 'about' && (
                <p>
                  {language === 'bn'
                    ? 'RESTART AI শিক্ষার্থীদের জটিল বিজ্ঞান ও গণিতের বিষয়গুলো সহজ বাংলায়, পরিষ্কার ২ডি চিত্র ও বাস্তবসম্মত ৩ডি অ্যানিমেশনের মাধ্যমে শেখাতে তৈরি।'
                    : 'RESTART AI makes science and math intuitive through teacher-style 2D diagrams, interactive 3D scenes, and structured study notes.'}
                </p>
              )}
            </div>
            <button
              type="button"
              onClick={() => setLegalModal(null)}
              className="mt-5 w-full rounded-lg bg-[#231F1B] py-2.5 text-sm font-semibold text-[#FBF8F1] hover:bg-[#3A332C]"
            >
              {language === 'bn' ? 'বন্ধ করুন' : 'Close'}
            </button>
          </div>
        </div>
      )}
    </>
  );
}
