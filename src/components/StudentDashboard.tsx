import { useEffect, useState } from 'react';
import {
  Bookmark,
  BookOpen,
  CheckCircle2,
  Clock,
  Flame,
  LogIn,
  Play,
  Shield,
  Sparkles,
  Trash2,
} from 'lucide-react';
import {
  collection,
  deleteDoc,
  doc,
  getDocs,
  limit,
  orderBy,
  query,
  updateDoc,
  where,
  serverTimestamp,
} from 'firebase/firestore';
import { db, handleFirestoreError, OperationType } from '../lib/firebase';
import { useAuth } from '../contexts/AuthContext';
import { PWAInstallButton } from './PWAInstallButton';

interface CloudLessonRow {
  id: string;
  title: string;
  subjectTag: string;
  language: 'bn' | 'en';
  summary: string;
  stepCount: number;
  bookmarked: boolean;
}

interface StudentDashboardProps {
  language: 'bn' | 'en';
  onOpenTopic: (topic: string) => void;
  cachedCount: number;
}

export function StudentDashboard({ language, onOpenTopic, cachedCount }: StudentDashboardProps) {
  const {
    user,
    profile,
    isAdmin,
    signingIn,
    signInWithGoogle,
    effectiveDailyUsed,
    effectiveDailyLimit,
    remainingToday,
  } = useAuth();

  const [savedLessons, setSavedLessons] = useState<CloudLessonRow[]>([]);
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    if (!user) {
      setSavedLessons([]);
      return;
    }
    let active = true;
    const load = async () => {
      setLoading(true);
      try {
        const q = query(
          collection(db, 'saved_lessons'),
          where('ownerId', '==', user.uid),
          orderBy('updatedAt', 'desc'),
          limit(24)
        );
        const snap = await getDocs(q);
        if (!active) return;
        setSavedLessons(
          snap.docs.map((d) => {
            const x = d.data();
            return {
              id: d.id,
              title: String(x.title || ''),
              subjectTag: String(x.subjectTag || 'General'),
              language: x.language === 'en' ? 'en' : 'bn',
              summary: String(x.summary || ''),
              stepCount: Number(x.stepCount || 5),
              bookmarked: Boolean(x.bookmarked),
            };
          })
        );
      } catch (err) {
        // Fallback without orderBy index if index isn't ready yet
        try {
          const fallbackQ = query(
            collection(db, 'saved_lessons'),
            where('ownerId', '==', user.uid),
            limit(24)
          );
          const snap = await getDocs(fallbackQ);
          if (!active) return;
          setSavedLessons(
            snap.docs.map((d) => {
              const x = d.data();
              return {
                id: d.id,
                title: String(x.title || ''),
                subjectTag: String(x.subjectTag || 'General'),
                language: x.language === 'en' ? 'en' : 'bn',
                summary: String(x.summary || ''),
                stepCount: Number(x.stepCount || 5),
                bookmarked: Boolean(x.bookmarked),
              };
            })
          );
        } catch (fallbackErr) {
          handleFirestoreError(fallbackErr, OperationType.LIST, 'saved_lessons');
        }
        console.warn('Index fallback used for saved_lessons:', err);
      } finally {
        if (active) setLoading(false);
      }
    };
    void load();
    return () => {
      active = false;
    };
  }, [user]);

  const toggleBookmark = async (row: CloudLessonRow) => {
    try {
      await updateDoc(doc(db, 'saved_lessons', row.id), {
        bookmarked: !row.bookmarked,
        updatedAt: serverTimestamp(),
      });
      setSavedLessons((prev) =>
        prev.map((item) => (item.id === row.id ? { ...item, bookmarked: !row.bookmarked } : item))
      );
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, `saved_lessons/${row.id}`);
    }
  };

  const removeLesson = async (id: string) => {
    try {
      await deleteDoc(doc(db, 'saved_lessons', id));
      setSavedLessons((prev) => prev.filter((item) => item.id !== id));
    } catch (err) {
      handleFirestoreError(err, OperationType.DELETE, `saved_lessons/${id}`);
    }
  };

  const usagePercent = Math.min(100, Math.round((effectiveDailyUsed / Math.max(1, effectiveDailyLimit)) * 100));

  const recommended =
    language === 'bn'
      ? [
          { title: 'স্যাটেলাইট কীভাবে চলে?', tag: 'পদার্থবিজ্ঞান' },
          { title: 'রকেট কীভাবে উড়ে?', tag: 'গতিসূত্র' },
          { title: 'বৃষ্টি কীভাবে হয়?', tag: 'পানিচক্র' },
          { title: 'বিদ্যুৎ কীভাবে তৈরি হয়?', tag: 'তড়িৎ বিজ্ঞান' },
          { title: 'হৃৎপিণ্ড কীভাবে কাজ করে?', tag: 'জীববিজ্ঞান' },
          { title: 'ওহমের সূত্র ও সার্কিট', tag: 'পদার্থবিজ্ঞান' },
        ]
      : [
          { title: 'How do satellites stay in orbit?', tag: 'Physics' },
          { title: 'How does photosynthesis work?', tag: 'Biology' },
          { title: 'How does a rocket launch?', tag: 'Mechanics' },
          { title: 'How is electricity generated?', tag: 'Energy' },
        ];

  return (
    <div className="space-y-5">
      {/* Hero Profile Banner */}
      <section className="restart-brackets rounded-xl border border-[#D8CEBB] bg-[#FBF8F1] p-6 shadow-sm">
        <div className="flex flex-col gap-5 md:flex-row md:items-center md:justify-between">
          <div className="flex items-center gap-4">
            {user?.photoURL ? (
              <img
                src={user.photoURL}
                alt={profile?.displayName || 'Student'}
                className="h-14 w-14 rounded-xl border border-[#D8CEBB] object-cover"
              />
            ) : (
              <div className="flex h-14 w-14 items-center justify-center rounded-xl bg-[#231F1B] font-mono text-xl font-bold text-[#FBF8F1]">
                {(profile?.displayName || 'S').charAt(0).toUpperCase()}
              </div>
            )}
            <div>
              <div className="flex flex-wrap items-center gap-2">
                <h1 className="font-display text-xl font-bold text-[#231F1B]">
                  {user
                    ? language === 'bn'
                      ? `স্বাগতম, ${profile?.displayName || 'শিক্ষার্থী'}`
                      : `Welcome back, ${profile?.displayName || 'Student'}`
                    : language === 'bn'
                      ? 'স্টুডেন্ট ড্যাশবোর্ড'
                      : 'Student Dashboard'}
                </h1>
                {isAdmin && (
                  <span className="inline-flex items-center gap-1 rounded border border-[#A6382C]/35 bg-[#A6382C]/10 px-2 py-0.5 font-mono text-[10px] font-bold uppercase text-[#A6382C]">
                    <Shield className="h-3 w-3" />
                    Admin
                  </span>
                )}
              </div>
              <p className="mt-0.5 text-sm text-[#63594B]">
                {user
                  ? language === 'bn'
                    ? 'তোমার প্রতিদিনের পড়াশোনা, সংরক্ষিত লেসন ও ১০০+ দৈনিক কোটা এখানে ট্র্যাক করো।'
                    : 'Track your daily learning quota, saved lessons, and study progress across devices.'
                  : language === 'bn'
                    ? 'ক্লাউডে লেসন সেভ ও দৈনিক ১০০+ AI ক্লাস আনলক করতে Google অ্যাকাউন্টে সাইন ইন করো।'
                    : 'Sign in with Google to sync saved lessons and track your 100/day learning quota.'}
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            <PWAInstallButton language={language} variant="card" />
            {!user && (
              <button
                type="button"
                onClick={signInWithGoogle}
                disabled={signingIn}
                className="inline-flex items-center gap-2 rounded-lg bg-[#231F1B] px-4 py-2 text-sm font-semibold text-[#FBF8F1] hover:bg-[#3A332C] disabled:opacity-60"
              >
                <LogIn className="h-4 w-4 text-[#F5C77E]" />
                {language === 'bn' ? 'Google সাইন ইন' : 'Sign in with Google'}
              </button>
            )}
          </div>
        </div>
      </section>

      {/* Metrics Grid */}
      <section className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <div className="rounded-xl border border-[#D8CEBB] bg-[#FBF8F1] p-5 shadow-sm">
          <div className="flex items-center justify-between font-mono text-[11px] font-bold uppercase tracking-wider text-[#7A6F5E]">
            <span>{language === 'bn' ? 'আজকের ব্যবহার' : 'USED TODAY'}</span>
            <Flame className="h-4 w-4 text-[#A6382C]" />
          </div>
          <p className="mt-2 font-mono text-2xl font-bold text-[#231F1B] tabular-nums">
            {effectiveDailyUsed} <span className="text-sm font-medium text-[#8E8372]">/ {effectiveDailyLimit}</span>
          </p>
          <div className="mt-3 h-1.5 w-full overflow-hidden rounded-full bg-[#ECE5D5]">
            <div
              className="h-full rounded-full bg-[#A6382C] transition-all"
              style={{ width: `${Math.max(4, usagePercent)}%` }}
            />
          </div>
        </div>

        <div className="rounded-xl border border-[#D8CEBB] bg-[#FBF8F1] p-5 shadow-sm">
          <div className="flex items-center justify-between font-mono text-[11px] font-bold uppercase tracking-wider text-[#7A6F5E]">
            <span>{language === 'bn' ? 'বাকি আছে আজ' : 'REMAINING'}</span>
            <CheckCircle2 className="h-4 w-4 text-[#2D6E4E]" />
          </div>
          <p className="mt-2 font-mono text-2xl font-bold text-[#2D6E4E] tabular-nums">{remainingToday}</p>
          <p className="mt-1 text-xs text-[#7A6F5E]">
            {language === 'bn' ? 'ক্যাশ করা লেসনে কোটা কাটে না' : 'Cached lessons use 0 quota'}
          </p>
        </div>

        <div className="rounded-xl border border-[#D8CEBB] bg-[#FBF8F1] p-5 shadow-sm">
          <div className="flex items-center justify-between font-mono text-[11px] font-bold uppercase tracking-wider text-[#7A6F5E]">
            <span>{language === 'bn' ? 'মোট সম্পন্ন লেসন' : 'TOTAL LESSONS'}</span>
            <BookOpen className="h-4 w-4 text-[#231F1B]" />
          </div>
          <p className="mt-2 font-mono text-2xl font-bold text-[#231F1B] tabular-nums">
            {profile?.totalLessons ?? 0}
          </p>
          <p className="mt-1 text-xs text-[#7A6F5E]">
            {language === 'bn' ? 'ক্লাউডে সংরক্ষিত হিসাব' : 'Synced with your account'}
          </p>
        </div>

        <div className="rounded-xl border border-[#D8CEBB] bg-[#FBF8F1] p-5 shadow-sm">
          <div className="flex items-center justify-between font-mono text-[11px] font-bold uppercase tracking-wider text-[#7A6F5E]">
            <span>{language === 'bn' ? 'অফলাইন ক্যাশ' : 'OFFLINE CACHE'}</span>
            <Clock className="h-4 w-4 text-[#B88625]" />
          </div>
          <p className="mt-2 font-mono text-2xl font-bold text-[#231F1B] tabular-nums">{cachedCount}</p>
          <p className="mt-1 text-xs text-[#7A6F5E]">
            {language === 'bn' ? 'ইন্টারনেট ছাড়াও চালু হবে' : 'Ready for instant replay'}
          </p>
        </div>
      </section>

      {/* Recommended Quick Topics */}
      <section className="rounded-xl border border-[#D8CEBB] bg-[#FBF8F1] p-6 shadow-sm">
        <div className="flex items-center justify-between gap-2">
          <h2 className="flex items-center gap-2 font-display text-base font-bold text-[#231F1B]">
            <Sparkles className="h-4 w-4 text-[#A6382C]" />
            {language === 'bn' ? 'জনপ্রিয় বিষয় শুরু করো' : 'Recommended Topics'}
          </h2>
        </div>
        <div className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {recommended.map((item) => (
            <button
              key={item.title}
              type="button"
              onClick={() => onOpenTopic(item.title)}
              className="group flex items-center justify-between rounded-xl border border-[#D8CEBB] bg-[#F6F1E5] px-4 py-3 text-left transition-all hover:border-[#A6382C]/55 hover:bg-[#FCF9F2]"
            >
              <div>
                <p className="text-sm font-semibold text-[#231F1B] group-hover:text-[#A6382C]">
                  {item.title}
                </p>
                <p className="mt-0.5 font-mono text-[11px] text-[#7A6F5E]">{item.tag}</p>
              </div>
              <Play className="h-4 w-4 shrink-0 text-[#8E8372] group-hover:text-[#A6382C]" />
            </button>
          ))}
        </div>
      </section>

      {/* Saved Cloud Lessons */}
      <section className="rounded-xl border border-[#D8CEBB] bg-[#FBF8F1] p-6 shadow-sm">
        <h2 className="font-display text-base font-bold text-[#231F1B]">
          {language === 'bn' ? 'তোমার সংরক্ষিত লেসন' : 'Your Saved Lessons'}
        </h2>
        {!user ? (
          <p className="mt-2 text-sm text-[#7A6F5E]">
            {language === 'bn'
              ? 'সাইন ইন করলে তোমার সব লেসন এখানে সংরক্ষিত থাকবে।'
              : 'Sign in above to save and access your study history from any device.'}
          </p>
        ) : loading ? (
          <p className="mt-3 text-sm text-[#7A6F5E]">
            {language === 'bn' ? 'লোড হচ্ছে...' : 'Loading saved lessons...'}
          </p>
        ) : savedLessons.length === 0 ? (
          <p className="mt-2 text-sm text-[#7A6F5E]">
            {language === 'bn'
              ? 'এখনো কোনো লেসন সংরক্ষিত নেই। স্টুডিও থেকে যেকোনো প্রশ্ন তৈরি করলেই এখানে যুক্ত হবে।'
              : 'No saved lessons yet. Generate any topic from the Studio to see it here.'}
          </p>
        ) : (
          <div className="mt-4 grid grid-cols-1 gap-3 md:grid-cols-2">
            {savedLessons.map((row) => (
              <div
                key={row.id}
                className="flex items-start justify-between gap-3 rounded-xl border border-[#D8CEBB] bg-[#F6F1E5] p-4 hover:border-[#C6B9A0]"
              >
                <button
                  type="button"
                  onClick={() => onOpenTopic(row.title)}
                  className="min-w-0 flex-1 text-left"
                >
                  <p className="truncate text-sm font-semibold text-[#231F1B] hover:text-[#A6382C]">
                    {row.title}
                  </p>
                  <p className="mt-0.5 font-mono text-[11px] text-[#7A6F5E]">
                    {row.subjectTag} · {row.stepCount} {language === 'bn' ? 'ধাপ' : 'steps'}
                  </p>
                  {row.summary && (
                    <p className="mt-1.5 line-clamp-2 text-xs text-[#63594B]">{row.summary}</p>
                  )}
                </button>
                <div className="flex shrink-0 items-center gap-1">
                  <button
                    type="button"
                    onClick={() => void toggleBookmark(row)}
                    className={`rounded-lg p-1.5 transition-colors ${
                      row.bookmarked
                        ? 'bg-[#F5EACF] text-[#9B6D16]'
                        : 'text-[#8E8372] hover:bg-[#ECE5D5] hover:text-[#231F1B]'
                    }`}
                    aria-label="Toggle bookmark"
                  >
                    <Bookmark className="h-4 w-4" fill={row.bookmarked ? 'currentColor' : 'none'} />
                  </button>
                  <button
                    type="button"
                    onClick={() => void removeLesson(row.id)}
                    className="rounded-lg p-1.5 text-[#8E8372] hover:bg-[#A6382C]/10 hover:text-[#A6382C]"
                    aria-label="Delete saved lesson"
                  >
                    <Trash2 className="h-4 w-4" />
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}
      </section>
    </div>
  );
}
