import { useState } from 'react';
import { Download, Smartphone, WifiOff, X } from 'lucide-react';
import { useOnlineStatus, usePWAInstall } from '../hooks/usePWAInstall';

interface PWAInstallButtonProps {
  language: 'bn' | 'en';
  variant?: 'header' | 'card' | 'footer' | 'sidebar';
}

export function PWAInstallButton({ language, variant = 'header' }: PWAInstallButtonProps) {
  const { isInstallable, isInstalled, isIOS, install } = usePWAInstall();
  const [showGuide, setShowGuide] = useState(false);

  if (isInstalled) return null;

  const label = language === 'bn' ? 'অ্যাপ ইনস্টল' : 'Install App';

  const handleClick = async () => {
    if (isInstallable) {
      await install();
    } else {
      setShowGuide(true);
    }
  };

  const buttonClass =
    variant === 'footer'
      ? 'inline-flex items-center gap-1.5 text-sm text-[#63594B] hover:text-[#A6382C] transition-colors'
      : variant === 'sidebar'
        ? 'flex w-full items-center gap-2.5 rounded-lg px-3 py-2 text-[13px] font-medium text-[#5A5043] hover:bg-[#E5DCC9] hover:text-[#231F1B] transition-colors'
        : variant === 'card'
          ? 'inline-flex items-center justify-center gap-2 rounded-lg border border-[#A6382C]/35 bg-[#FBF8F1] px-4 py-2 text-sm font-semibold text-[#A6382C] hover:bg-[#A6382C] hover:text-[#FBF8F1] transition-colors'
          : 'hidden sm:inline-flex items-center gap-1.5 rounded-lg border border-[#D8CEBB] bg-[#FBF8F1] px-2.5 py-1.5 text-xs font-semibold text-[#4E453B] hover:border-[#A6382C]/50 hover:text-[#A6382C] transition-colors whitespace-nowrap shrink-0';

  return (
    <>
      <button type="button" onClick={handleClick} className={buttonClass}>
        <Download className="h-3.5 w-3.5 shrink-0" />
        <span>{label}</span>
      </button>

      {showGuide && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-[#231F1B]/55 p-4 backdrop-blur-[2px]"
          role="dialog"
          aria-modal="true"
          aria-label={language === 'bn' ? 'RESTART AI অ্যাপ ইনস্টল গাইড' : 'Install RESTART AI App'}
        >
          <div className="restart-brackets w-full max-w-md rounded-xl border border-[#D8CEBB] bg-[#FBF8F1] p-6 shadow-2xl">
            <div className="flex items-start justify-between gap-3">
              <div className="flex items-center gap-3">
                <img
                  src="/pwa-192x192.png"
                  alt="RESTART AI"
                  className="h-12 w-12 rounded-xl border border-[#D8CEBB] shadow-sm"
                />
                <div>
                  <h3 className="font-display text-base font-bold text-[#231F1B]">
                    {language === 'bn' ? 'RESTART AI ইনস্টল করুন' : 'Install RESTART AI'}
                  </h3>
                  <p className="text-xs text-[#6F6556]">
                    {language === 'bn'
                      ? 'হোম স্ক্রিনে রাখুন, দ্রুত ও অফলাইনে পড়ুন'
                      : 'Fast app launch & offline cached lessons'}
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setShowGuide(false)}
                className="rounded-lg p-1.5 text-[#7A6F5E] hover:bg-[#ECE5D5] hover:text-[#231F1B]"
                aria-label="Close"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="mt-4 space-y-2.5 rounded-xl border border-[#D8CEBB] bg-[#F3EDE0] p-4 text-sm text-[#3F382F]">
              {isIOS ? (
                <>
                  <p className="flex items-center gap-2 font-semibold text-[#231F1B]">
                    <Smartphone className="h-4 w-4 text-[#A6382C]" />
                    {language === 'bn' ? 'iPhone / iPad (Safari):' : 'iPhone / iPad (Safari):'}
                  </p>
                  <ol className="list-inside list-decimal space-y-1 text-[#5A5043]">
                    <li>
                      {language === 'bn'
                        ? 'Safari-এর নিচের Share আইকনে ট্যাপ করুন।'
                        : 'Tap the Share icon in Safari.'}
                    </li>
                    <li>
                      {language === 'bn'
                        ? '“Add to Home Screen” নির্বাচন করে Add চাপুন।'
                        : 'Choose “Add to Home Screen” and tap Add.'}
                    </li>
                  </ol>
                </>
              ) : (
                <>
                  <p className="font-semibold text-[#231F1B]">
                    {language === 'bn' ? 'Android বা কম্পিউটার (Chrome / Edge):' : 'Android / Desktop (Chrome / Edge):'}
                  </p>
                  <ol className="list-inside list-decimal space-y-1 text-[#5A5043]">
                    <li>
                      {language === 'bn'
                        ? 'ব্রাউজারের অ্যাড্রেস বারের ডানদিকে Install আইকন বা মেনু (⋮) খুলুন।'
                        : 'Open the Install icon in the address bar or browser menu (⋮).'}
                    </li>
                    <li>
                      {language === 'bn'
                        ? '“Install app” / “Add to Home screen” ক্লিক করুন।'
                        : 'Select “Install app” or “Add to Home screen”.'}
                    </li>
                  </ol>
                </>
              )}
            </div>

            <button
              type="button"
              onClick={() => setShowGuide(false)}
              className="mt-4 w-full rounded-lg bg-[#231F1B] py-2.5 text-sm font-semibold text-[#FBF8F1] hover:bg-[#3A332C] transition-colors"
            >
              {language === 'bn' ? 'বুঝেছি' : 'Got it'}
            </button>
          </div>
        </div>
      )}
    </>
  );
}

export function OfflineBanner({ language }: { language: 'bn' | 'en' }) {
  const isOnline = useOnlineStatus();
  if (isOnline) return null;

  return (
    <div className="fixed bottom-4 right-4 z-50 flex items-center gap-2 rounded-lg border border-[#B88625]/50 bg-[#F5EACF] px-3.5 py-2 text-xs font-semibold text-[#5E4410] shadow-lg">
      <WifiOff className="h-3.5 w-3.5 text-[#B88625]" />
      <span>
        {language === 'bn'
          ? 'অফলাইন মোড — সংরক্ষিত লেসন চালু আছে'
          : 'Offline mode — showing cached lessons'}
      </span>
    </div>
  );
}
