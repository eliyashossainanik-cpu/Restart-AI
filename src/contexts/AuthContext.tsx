import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useState,
  type ReactNode,
} from 'react';
import {
  onAuthStateChanged,
  signInWithPopup,
  signOut,
  type User,
} from 'firebase/auth';
import {
  addDoc,
  collection,
  doc,
  getDoc,
  serverTimestamp,
  setDoc,
  updateDoc,
} from 'firebase/firestore';
import {
  auth,
  db,
  DEFAULT_DAILY_LIMIT,
  getTodayKey,
  googleProvider,
  handleFirestoreError,
  INITIAL_ADMIN_EMAIL,
  OperationType,
  testFirestoreConnection,
} from '../lib/firebase';

export interface UserProfile {
  uid: string;
  displayName: string;
  photoUrl?: string;
  role: 'student' | 'admin';
  status: 'active' | 'suspended';
  dailyLimit: number;
  dailyUsed: number;
  usageDate: string;
  totalLessons: number;
}

export interface PlatformSettings {
  defaultDailyLimit: number;
  maintenanceMode: boolean;
  announcementBn: string;
  announcementEn: string;
}

interface AuthContextValue {
  user: User | null;
  profile: UserProfile | null;
  isAdmin: boolean;
  authReady: boolean;
  signingIn: boolean;
  authError: string | null;
  settings: PlatformSettings;
  effectiveDailyUsed: number;
  effectiveDailyLimit: number;
  remainingToday: number;
  signInWithGoogle: () => Promise<void>;
  logout: () => Promise<void>;
  refreshProfile: () => Promise<void>;
  consumeQuotaAndLog: (
    action: 'live_sketch' | 'video_lesson' | 'tutor_chat' | 'tts_voice',
    topic: string,
    cacheHit: boolean
  ) => Promise<{ allowed: boolean; reason?: string }>;
  saveLessonMeta: (input: {
    id: string;
    title: string;
    subjectTag: string;
    language: 'bn' | 'en';
    summary: string;
    stepCount: number;
    bookmarked?: boolean;
    noteText?: string;
  }) => Promise<void>;
  getIdToken: () => Promise<string | null>;
}

const DEFAULT_SETTINGS: PlatformSettings = {
  defaultDailyLimit: DEFAULT_DAILY_LIMIT,
  maintenanceMode: false,
  announcementBn: '',
  announcementEn: '',
};

const AuthContext = createContext<AuthContextValue | null>(null);

const GUEST_QUOTA_KEY = 'restart_ai_guest_quota_v1';

function readGuestQuota(): { date: string; used: number } {
  const today = getTodayKey();
  try {
    const raw = localStorage.getItem(GUEST_QUOTA_KEY);
    if (!raw) return { date: today, used: 0 };
    const parsed = JSON.parse(raw) as { date?: string; used?: number };
    if (parsed.date !== today) return { date: today, used: 0 };
    return { date: today, used: Math.max(0, Number(parsed.used) || 0) };
  } catch {
    return { date: today, used: 0 };
  }
}

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<User | null>(null);
  const [profile, setProfile] = useState<UserProfile | null>(null);
  const [isAdmin, setIsAdmin] = useState(false);
  const [authReady, setAuthReady] = useState(false);
  const [signingIn, setSigningIn] = useState(false);
  const [authError, setAuthError] = useState<string | null>(null);
  const [settings, setSettings] = useState<PlatformSettings>(DEFAULT_SETTINGS);
  const [guestQuota, setGuestQuota] = useState<{ date: string; used: number }>(() => readGuestQuota());

  const loadPlatformSettings = useCallback(async () => {
    try {
      const snap = await getDoc(doc(db, 'platform_settings', 'global'));
      if (snap.exists()) {
        const d = snap.data();
        setSettings({
          defaultDailyLimit:
            typeof d.defaultDailyLimit === 'number' ? d.defaultDailyLimit : DEFAULT_DAILY_LIMIT,
          maintenanceMode: Boolean(d.maintenanceMode),
          announcementBn: typeof d.announcementBn === 'string' ? d.announcementBn : '',
          announcementEn: typeof d.announcementEn === 'string' ? d.announcementEn : '',
        });
      }
    } catch {
      // Unconfigured global settings simply keep defaults
    }
  }, []);

  const ensureProfileAndAdmin = useCallback(async (u: User) => {
    const today = getTodayKey();
    let adminFlag = false;

    // 1. Check / bootstrap admin record strictly for verified initial owner email
    const adminRef = doc(db, 'admins', u.uid);
    try {
      const adminSnap = await getDoc(adminRef);
      if (adminSnap.exists()) {
        adminFlag = true;
      } else if (u.emailVerified && u.email === INITIAL_ADMIN_EMAIL) {
        await setDoc(adminRef, {
          uid: u.uid,
          label: (u.displayName || 'Primary Admin').slice(0, 100),
          createdAt: serverTimestamp(),
        });
        adminFlag = true;
      }
    } catch (err) {
      console.warn('Admin status check skipped:', err);
    }
    setIsAdmin(adminFlag);

    // 2. Load or create student profile (non-PII)
    const userRef = doc(db, 'users', u.uid);
    try {
      const snap = await getDoc(userRef);
      if (snap.exists()) {
        const d = snap.data();
        const loaded: UserProfile = {
          uid: u.uid,
          displayName: String(d.displayName || u.displayName || 'Student').slice(0, 80),
          photoUrl: typeof d.photoUrl === 'string' ? d.photoUrl : u.photoURL || undefined,
          role: d.role === 'admin' || adminFlag ? 'admin' : 'student',
          status: d.status === 'suspended' ? 'suspended' : 'active',
          dailyLimit: typeof d.dailyLimit === 'number' ? d.dailyLimit : DEFAULT_DAILY_LIMIT,
          dailyUsed: d.usageDate === today && typeof d.dailyUsed === 'number' ? d.dailyUsed : 0,
          usageDate: typeof d.usageDate === 'string' ? d.usageDate : today,
          totalLessons: typeof d.totalLessons === 'number' ? d.totalLessons : 0,
        };
        setProfile(loaded);

        // Ensure PII doc exists
        if (u.email) {
          const privRef = doc(db, 'users', u.uid, 'private', 'info');
          const privSnap = await getDoc(privRef).catch(() => null);
          if (!privSnap || !privSnap.exists()) {
            await setDoc(privRef, {
              uid: u.uid,
              email: u.email.slice(0, 160),
              updatedAt: serverTimestamp(),
            }).catch(() => undefined);
          }
        }
      } else {
        const safeName = (u.displayName || u.email?.split('@')[0] || 'Student').slice(0, 80);
        const safePhoto = u.photoURL ? u.photoURL.slice(0, 400) : '';
        await setDoc(userRef, {
          uid: u.uid,
          displayName: safeName,
          ...(safePhoto ? { photoUrl: safePhoto } : {}),
          role: 'student',
          status: 'active',
          dailyLimit: DEFAULT_DAILY_LIMIT,
          dailyUsed: 0,
          usageDate: today,
          totalLessons: 0,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
        if (u.email) {
          await setDoc(doc(db, 'users', u.uid, 'private', 'info'), {
            uid: u.uid,
            email: u.email.slice(0, 160),
            updatedAt: serverTimestamp(),
          });
        }
        setProfile({
          uid: u.uid,
          displayName: safeName,
          photoUrl: safePhoto || undefined,
          role: adminFlag ? 'admin' : 'student',
          status: 'active',
          dailyLimit: DEFAULT_DAILY_LIMIT,
          dailyUsed: 0,
          usageDate: today,
          totalLessons: 0,
        });
      }
    } catch (error) {
      handleFirestoreError(error, OperationType.GET, `users/${u.uid}`);
    }
  }, []);

  useEffect(() => {
    void testFirestoreConnection();
    void loadPlatformSettings();

    const unsub = onAuthStateChanged(auth, async (u) => {
      setUser(u);
      if (u) {
        try {
          await ensureProfileAndAdmin(u);
        } catch (err) {
          console.error('Profile sync error:', err);
        }
      } else {
        setProfile(null);
        setIsAdmin(false);
      }
      setAuthReady(true);
    });
    return unsub;
  }, [ensureProfileAndAdmin, loadPlatformSettings]);

  const signInWithGoogle = useCallback(async () => {
    setSigningIn(true);
    setAuthError(null);
    try {
      await signInWithPopup(auth, googleProvider);
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Sign-in cancelled.';
      setAuthError(msg.includes('popup-closed') ? null : msg);
    } finally {
      setSigningIn(false);
    }
  }, []);

  const logout = useCallback(async () => {
    await signOut(auth);
    setProfile(null);
    setIsAdmin(false);
  }, []);

  const refreshProfile = useCallback(async () => {
    if (auth.currentUser) {
      await ensureProfileAndAdmin(auth.currentUser);
    }
    await loadPlatformSettings();
  }, [ensureProfileAndAdmin, loadPlatformSettings]);

  const today = getTodayKey();
  const effectiveDailyUsed = user && profile
    ? profile.usageDate === today
      ? profile.dailyUsed
      : 0
    : guestQuota.date === today
      ? guestQuota.used
      : 0;
  const effectiveDailyLimit = user && profile ? profile.dailyLimit : 100;
  const remainingToday = Math.max(0, effectiveDailyLimit - effectiveDailyUsed);

  const consumeQuotaAndLog = useCallback(
    async (
      action: 'live_sketch' | 'video_lesson' | 'tutor_chat' | 'tts_voice',
      topic: string,
      cacheHit: boolean
    ): Promise<{ allowed: boolean; reason?: string }> => {
      const dayKey = getTodayKey();
      const safeTopic = (topic.trim() || 'Study Topic').slice(0, 160);

      if (!user || !profile) {
        // Guest allowance keeps app immediately explorable while enforcing a fair 100/day cap
        const cur = readGuestQuota();
        if (cur.used >= 100 && !cacheHit) {
          return {
            allowed: false,
            reason: 'দৈনিক ১০০টি গেস্ট লিমিট শেষ হয়েছে। অনুগ্রহ করে Google অ্যাকাউন্ট দিয়ে সাইন ইন করুন।',
          };
        }
        const next = { date: dayKey, used: cacheHit ? cur.used : cur.used + 1 };
        setGuestQuota(next);
        try {
          localStorage.setItem(GUEST_QUOTA_KEY, JSON.stringify(next));
        } catch {
          // ignore
        }
        return { allowed: true };
      }

      if (profile.status === 'suspended' && !isAdmin) {
        return {
          allowed: false,
          reason: 'তোমার অ্যাকাউন্টটি সাময়িকভাবে স্থগিত রয়েছে। অ্যাডমিনের সাথে যোগাযোগ করো।',
        };
      }

      const currentUsed = profile.usageDate === dayKey ? profile.dailyUsed : 0;
      if (!isAdmin && currentUsed >= profile.dailyLimit && !cacheHit) {
        return {
          allowed: false,
          reason: `আজকের দৈনিক লিমিট (${profile.dailyLimit}) পূর্ণ হয়েছে। আগামীকাল আবার রিসেট হবে অথবা অ্যাডমিনের কাছে লিমিট বাড়াতে বলো।`,
        };
      }

      // Cache hits never consume daily lesson quota!
      const nextUsed = cacheHit ? currentUsed : Math.min(profile.dailyLimit, currentUsed + 1);
      const nextTotal = cacheHit ? profile.totalLessons : profile.totalLessons + 1;

      try {
        if (!cacheHit) {
          await updateDoc(doc(db, 'users', user.uid), {
            dailyUsed: nextUsed,
            usageDate: dayKey,
            totalLessons: nextTotal,
            updatedAt: serverTimestamp(),
          });
          setProfile((prev) =>
            prev
              ? { ...prev, dailyUsed: nextUsed, usageDate: dayKey, totalLessons: nextTotal }
              : prev
          );
        }
        await addDoc(collection(db, 'usage_logs'), {
          ownerId: user.uid,
          action,
          topic: safeTopic,
          cacheHit,
          dayKey,
          createdAt: serverTimestamp(),
        });
      } catch (err) {
        console.warn('Quota sync warning:', err);
      }

      return { allowed: true };
    },
    [isAdmin, profile, user]
  );

  const saveLessonMeta = useCallback(
    async (input: {
      id: string;
      title: string;
      subjectTag: string;
      language: 'bn' | 'en';
      summary: string;
      stepCount: number;
      bookmarked?: boolean;
      noteText?: string;
    }) => {
      if (!user) return;
      const safeId = input.id.replace(/[^a-zA-Z0-9_\-]/g, '-').slice(0, 100) || `lesson-${Date.now()}`;
      const path = `saved_lessons/${safeId}`;
      try {
        const ref = doc(db, 'saved_lessons', safeId);
        const existing = await getDoc(ref);
        if (existing.exists() && existing.data().ownerId === user.uid) {
          await updateDoc(ref, {
            title: input.title.slice(0, 160),
            bookmarked: input.bookmarked ?? existing.data().bookmarked ?? false,
            ...(input.noteText !== undefined ? { noteText: input.noteText.slice(0, 4000) } : {}),
            updatedAt: serverTimestamp(),
          });
        } else if (!existing.exists()) {
          await setDoc(ref, {
            id: safeId,
            ownerId: user.uid,
            title: input.title.slice(0, 160),
            subjectTag: (input.subjectTag || 'General').slice(0, 80),
            language: input.language,
            summary: (input.summary || '').slice(0, 600),
            stepCount: Math.max(1, Math.min(20, Math.round(input.stepCount || 5))),
            bookmarked: Boolean(input.bookmarked),
            ...(input.noteText ? { noteText: input.noteText.slice(0, 4000) } : {}),
            createdAt: serverTimestamp(),
            updatedAt: serverTimestamp(),
          });
        }
      } catch (err) {
        console.warn('Cloud save skipped:', path, err);
      }
    },
    [user]
  );

  const getIdToken = useCallback(async (): Promise<string | null> => {
    try {
      return auth.currentUser ? await auth.currentUser.getIdToken() : null;
    } catch {
      return null;
    }
  }, []);

  return (
    <AuthContext.Provider
      value={{
        user,
        profile,
        isAdmin,
        authReady,
        signingIn,
        authError,
        settings,
        effectiveDailyUsed,
        effectiveDailyLimit,
        remainingToday,
        signInWithGoogle,
        logout,
        refreshProfile,
        consumeQuotaAndLog,
        saveLessonMeta,
        getIdToken,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used inside AuthProvider');
  return ctx;
}
