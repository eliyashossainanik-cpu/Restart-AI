import { useCallback, useEffect, useState } from 'react';
import {
  Activity,
  Ban,
  BookMarked,
  CheckCircle2,
  Database,
  Lock,
  Plus,
  RefreshCw,
  Save,
  ShieldCheck,
  Trash2,
  Users,
} from 'lucide-react';
import {
  collection,
  deleteDoc,
  doc,
  getDocs,
  limit,
  orderBy,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
} from 'firebase/firestore';
import { db, handleFirestoreError, OperationType } from '../lib/firebase';
import { useAuth } from '../contexts/AuthContext';

interface AdminUserRow {
  uid: string;
  displayName: string;
  role: 'student' | 'admin';
  status: 'active' | 'suspended';
  dailyLimit: number;
  dailyUsed: number;
  usageDate: string;
  totalLessons: number;
}

interface UsageLogRow {
  id: string;
  ownerId: string;
  action: string;
  topic: string;
  cacheHit: boolean;
  dayKey: string;
}

interface CatalogRow {
  id: string;
  title: string;
  subjectTag: string;
  language: 'bn' | 'en';
  summary: string;
  featured: boolean;
}

interface AdminDashboardProps {
  language: 'bn' | 'en';
}

export function AdminDashboard({ language }: AdminDashboardProps) {
  const { user, isAdmin, settings, refreshProfile } = useAuth();
  const [users, setUsers] = useState<AdminUserRow[]>([]);
  const [logs, setLogs] = useState<UsageLogRow[]>([]);
  const [catalog, setCatalog] = useState<CatalogRow[]>([]);
  const [loading, setLoading] = useState(false);
  const [statusMsg, setStatusMsg] = useState<string | null>(null);
  const [limitEdits, setLimitEdits] = useState<Record<string, string>>({});

  // Global settings form
  const [defaultLimit, setDefaultLimit] = useState(String(settings.defaultDailyLimit));
  const [announcementBn, setAnnouncementBn] = useState(settings.announcementBn);
  const [announcementEn, setAnnouncementEn] = useState(settings.announcementEn);
  const [maintenanceMode, setMaintenanceMode] = useState(settings.maintenanceMode);

  // Add catalog topic form
  const [catTitle, setCatTitle] = useState('');
  const [catSubject, setCatSubject] = useState('পদার্থবিজ্ঞান');
  const [catSummary, setCatSummary] = useState('');

  useEffect(() => {
    setDefaultLimit(String(settings.defaultDailyLimit));
    setAnnouncementBn(settings.announcementBn);
    setAnnouncementEn(settings.announcementEn);
    setMaintenanceMode(settings.maintenanceMode);
  }, [settings]);

  const loadAll = useCallback(async () => {
    if (!user || !isAdmin) return;
    setLoading(true);
    try {
      const [uSnap, lSnap, cSnap] = await Promise.all([
        getDocs(query(collection(db, 'users'), limit(50))),
        getDocs(query(collection(db, 'usage_logs'), orderBy('createdAt', 'desc'), limit(40))).catch(
          () => getDocs(query(collection(db, 'usage_logs'), limit(40)))
        ),
        getDocs(query(collection(db, 'shared_catalog'), limit(30))),
      ]);

      const mappedUsers: AdminUserRow[] = uSnap.docs.map((d) => {
        const x = d.data();
        return {
          uid: d.id,
          displayName: String(x.displayName || 'Student'),
          role: x.role === 'admin' ? 'admin' : 'student',
          status: x.status === 'suspended' ? 'suspended' : 'active',
          dailyLimit: Number(x.dailyLimit ?? 100),
          dailyUsed: Number(x.dailyUsed ?? 0),
          usageDate: String(x.usageDate || ''),
          totalLessons: Number(x.totalLessons ?? 0),
        };
      });
      setUsers(mappedUsers);
      const nextEdits: Record<string, string> = {};
      mappedUsers.forEach((u) => {
        nextEdits[u.uid] = String(u.dailyLimit);
      });
      setLimitEdits(nextEdits);

      setLogs(
        lSnap.docs.map((d) => {
          const x = d.data();
          return {
            id: d.id,
            ownerId: String(x.ownerId || ''),
            action: String(x.action || ''),
            topic: String(x.topic || ''),
            cacheHit: Boolean(x.cacheHit),
            dayKey: String(x.dayKey || ''),
          };
        })
      );

      setCatalog(
        cSnap.docs.map((d) => {
          const x = d.data();
          return {
            id: d.id,
            title: String(x.title || ''),
            subjectTag: String(x.subjectTag || ''),
            language: x.language === 'en' ? 'en' : 'bn',
            summary: String(x.summary || ''),
            featured: Boolean(x.featured),
          };
        })
      );
    } catch (err) {
      handleFirestoreError(err, OperationType.LIST, 'admin_console');
    } finally {
      setLoading(false);
    }
  }, [isAdmin, user]);

  useEffect(() => {
    void loadAll();
  }, [loadAll]);

  if (!user || !isAdmin) {
    return (
      <div className="restart-brackets mx-auto max-w-lg rounded-xl border border-[#D8CEBB] bg-[#FBF8F1] p-10 text-center shadow-sm">
        <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-xl bg-[#ECE5D5] text-[#63594B]">
          <Lock className="h-6 w-6" />
        </div>
        <h2 className="mt-4 font-display text-lg font-bold text-[#231F1B]">
          {language === 'bn' ? 'অ্যাডমিন অ্যাক্সেস সংরক্ষিত' : 'Admin Access Required'}
        </h2>
        <p className="mt-1.5 text-sm text-[#63594B]">
          {language === 'bn'
            ? 'এই প্যানেলটি শুধুমাত্র যাচাইকৃত RESTART AI অ্যাডমিনদের জন্য উন্মুক্ত।'
            : 'This console is strictly restricted to verified RESTART AI administrators.'}
        </p>
      </div>
    );
  }

  const showToast = (msg: string) => {
    setStatusMsg(msg);
    window.setTimeout(() => setStatusMsg(null), 3200);
  };

  const updateStudentLimit = async (row: AdminUserRow) => {
    const parsed = Math.max(0, Math.min(5000, Math.round(Number(limitEdits[row.uid] || 100))));
    try {
      await updateDoc(doc(db, 'users', row.uid), {
        dailyLimit: parsed,
        updatedAt: serverTimestamp(),
      });
      setUsers((prev) => prev.map((u) => (u.uid === row.uid ? { ...u, dailyLimit: parsed } : u)));
      showToast(language === 'bn' ? `${row.displayName}-এর দৈনিক লিমিট ${parsed} করা হয়েছে।` : `Updated ${row.displayName}'s daily limit to ${parsed}.`);
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, `users/${row.uid}`);
    }
  };

  const toggleSuspend = async (row: AdminUserRow) => {
    const nextStatus = row.status === 'active' ? 'suspended' : 'active';
    try {
      await updateDoc(doc(db, 'users', row.uid), {
        status: nextStatus,
        updatedAt: serverTimestamp(),
      });
      setUsers((prev) => prev.map((u) => (u.uid === row.uid ? { ...u, status: nextStatus } : u)));
      showToast(language === 'bn' ? `অ্যাকাউন্ট স্ট্যাটাস আপডেট হয়েছে: ${nextStatus}` : `Status changed to ${nextStatus}.`);
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, `users/${row.uid}`);
    }
  };

  const saveSettings = async (e: React.FormEvent) => {
    e.preventDefault();
    const limitVal = Math.max(10, Math.min(5000, Math.round(Number(defaultLimit || 100))));
    try {
      await setDoc(doc(db, 'platform_settings', 'global'), {
        defaultDailyLimit: limitVal,
        maintenanceMode,
        announcementBn: announcementBn.trim().slice(0, 240),
        announcementEn: announcementEn.trim().slice(0, 240),
        updatedBy: user.uid,
        updatedAt: serverTimestamp(),
      });
      await refreshProfile();
      showToast(language === 'bn' ? 'প্ল্যাটফর্ম সেটিংস সংরক্ষিত হয়েছে!' : 'Platform settings saved.');
    } catch (err) {
      handleFirestoreError(err, OperationType.WRITE, 'platform_settings/global');
    }
  };

  const addCatalogItem = async (e: React.FormEvent) => {
    e.preventDefault();
    const title = catTitle.trim();
    if (!title) return;
    const id = `cat-${Date.now()}`;
    try {
      await setDoc(doc(db, 'shared_catalog', id), {
        id,
        title: title.slice(0, 160),
        subjectTag: (catSubject.trim() || 'বিজ্ঞান').slice(0, 80),
        language,
        summary: (catSummary.trim() || 'Curated interactive classroom lesson').slice(0, 600),
        featured: true,
        createdBy: user.uid,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
      setCatTitle('');
      setCatSummary('');
      await loadAll();
      showToast(language === 'bn' ? 'শেয়ার্ড ক্যাটালগে লেসন যুক্ত হয়েছে।' : 'Added to shared catalog.');
    } catch (err) {
      handleFirestoreError(err, OperationType.CREATE, `shared_catalog/${id}`);
    }
  };

  const removeCatalog = async (id: string) => {
    try {
      await deleteDoc(doc(db, 'shared_catalog', id));
      setCatalog((prev) => prev.filter((c) => c.id !== id));
    } catch (err) {
      handleFirestoreError(err, OperationType.DELETE, `shared_catalog/${id}`);
    }
  };

  const cacheHits = logs.filter((l) => l.cacheHit).length;
  const cacheRate = logs.length > 0 ? Math.round((cacheHits / logs.length) * 100) : 0;

  return (
    <div className="space-y-5">
      <div className="restart-brackets flex flex-wrap items-center justify-between gap-3 rounded-xl border border-[#D8CEBB] bg-[#FBF8F1] p-6 shadow-sm">
        <div>
          <div className="flex items-center gap-2">
            <ShieldCheck className="h-5 w-5 text-[#A6382C]" />
            <h1 className="font-display text-xl font-bold text-[#231F1B]">
              {language === 'bn' ? 'RESTART AI অ্যাডমিন কনসোল' : 'RESTART AI Admin Console'}
            </h1>
          </div>
          <p className="mt-1 text-sm text-[#63594B]">
            {language === 'bn'
              ? 'শিক্ষার্থী ব্যবস্থাপনা, দৈনিক ১০০+ কোটা কন্ট্রোল, ক্যাশ সাশ্রয় ও অডিট লগ।'
              : 'Manage students, daily 100+ lesson quotas, shared cache catalog, and audit activity.'}
          </p>
        </div>
        <button
          type="button"
          onClick={() => void loadAll()}
          disabled={loading}
          className="inline-flex items-center gap-1.5 rounded-lg border border-[#C6B9A0] bg-[#F6F1E5] px-3.5 py-2 font-mono text-xs font-semibold text-[#231F1B] hover:border-[#A6382C]"
        >
          <RefreshCw className={`h-3.5 w-3.5 ${loading ? 'animate-spin' : ''}`} />
          {language === 'bn' ? 'রিফ্রেশ' : 'REFRESH'}
        </button>
      </div>

      {statusMsg && (
        <div className="rounded-xl border border-[#2D6E4E]/35 bg-[#E6EFEA] px-4 py-2.5 text-sm font-medium text-[#215239]">
          {statusMsg}
        </div>
      )}

      {/* KPIs */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <div className="rounded-xl border border-[#D8CEBB] bg-[#FBF8F1] p-5 shadow-sm">
          <div className="flex items-center justify-between font-mono text-[11px] font-bold uppercase tracking-wider text-[#7A6F5E]">
            <span>{language === 'bn' ? 'মোট শিক্ষার্থী' : 'STUDENTS'}</span>
            <Users className="h-4 w-4 text-[#A6382C]" />
          </div>
          <p className="mt-2 font-mono text-2xl font-bold text-[#231F1B] tabular-nums">{users.length}</p>
        </div>
        <div className="rounded-xl border border-[#D8CEBB] bg-[#FBF8F1] p-5 shadow-sm">
          <div className="flex items-center justify-between font-mono text-[11px] font-bold uppercase tracking-wider text-[#7A6F5E]">
            <span>{language === 'bn' ? 'সাম্প্রতিক অ্যাক্টিভিটি' : 'REQUESTS'}</span>
            <Activity className="h-4 w-4 text-[#231F1B]" />
          </div>
          <p className="mt-2 font-mono text-2xl font-bold text-[#231F1B] tabular-nums">{logs.length}</p>
        </div>
        <div className="rounded-xl border border-[#D8CEBB] bg-[#FBF8F1] p-5 shadow-sm">
          <div className="flex items-center justify-between font-mono text-[11px] font-bold uppercase tracking-wider text-[#7A6F5E]">
            <span>{language === 'bn' ? 'ক্যাশ সাশ্রয়' : 'CACHE RATE'}</span>
            <Database className="h-4 w-4 text-[#2D6E4E]" />
          </div>
          <p className="mt-2 font-mono text-2xl font-bold text-[#2D6E4E] tabular-nums">{cacheRate}%</p>
        </div>
        <div className="rounded-xl border border-[#D8CEBB] bg-[#FBF8F1] p-5 shadow-sm">
          <div className="flex items-center justify-between font-mono text-[11px] font-bold uppercase tracking-wider text-[#7A6F5E]">
            <span>{language === 'bn' ? 'শেয়ার্ড ক্যাটালগ' : 'CATALOG'}</span>
            <BookMarked className="h-4 w-4 text-[#B88625]" />
          </div>
          <p className="mt-2 font-mono text-2xl font-bold text-[#231F1B] tabular-nums">{catalog.length}</p>
        </div>
      </div>

      {/* Students Table */}
      <section className="overflow-hidden rounded-xl border border-[#D8CEBB] bg-[#FBF8F1] shadow-sm">
        <div className="border-b border-[#D8CEBB] bg-[#F6F1E5] px-6 py-4">
          <h2 className="font-display text-base font-bold text-[#231F1B]">
            {language === 'bn' ? 'শিক্ষার্থী ও দৈনিক কোটা কন্ট্রোল' : 'Students & Daily Quotas'}
          </h2>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead className="bg-[#ECE5D5]/70 font-mono text-[11px] font-bold uppercase tracking-wider text-[#7A6F5E]">
              <tr>
                <th className="px-5 py-3">{language === 'bn' ? 'শিক্ষার্থী' : 'Student'}</th>
                <th className="px-5 py-3">{language === 'bn' ? 'স্ট্যাটাস' : 'Status'}</th>
                <th className="px-5 py-3">{language === 'bn' ? 'আজ ব্যবহৃত' : 'Used Today'}</th>
                <th className="px-5 py-3">{language === 'bn' ? 'দৈনিক লিমিট' : 'Daily Limit'}</th>
                <th className="px-5 py-3 text-right">{language === 'bn' ? 'অ্যাকশন' : 'Actions'}</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#E4DAC7]">
              {users.map((row) => (
                <tr key={row.uid} className="hover:bg-[#F6F1E5]/70">
                  <td className="px-5 py-3">
                    <p className="font-semibold text-[#231F1B]">{row.displayName}</p>
                    <p className="font-mono text-[11px] text-[#8E8372]">{row.uid.slice(0, 14)}…</p>
                  </td>
                  <td className="px-5 py-3">
                    <span
                      className={`inline-flex items-center gap-1 rounded px-2 py-0.5 font-mono text-[11px] font-bold uppercase ${
                        row.status === 'active'
                          ? 'bg-[#E6EFEA] text-[#2D6E4E]'
                          : 'bg-[#A6382C]/12 text-[#A6382C]'
                      }`}
                    >
                      {row.status === 'active' ? <CheckCircle2 className="h-3 w-3" /> : <Ban className="h-3 w-3" />}
                      {row.status}
                    </span>
                  </td>
                  <td className="px-5 py-3 font-mono text-xs text-[#4E453B]">
                    {row.dailyUsed} / {row.dailyLimit}
                  </td>
                  <td className="px-5 py-3">
                    <div className="flex items-center gap-1.5">
                      <input
                        type="number"
                        min={0}
                        max={5000}
                        value={limitEdits[row.uid] ?? String(row.dailyLimit)}
                        onChange={(e) => setLimitEdits((p) => ({ ...p, [row.uid]: e.target.value }))}
                        className="w-20 rounded-lg border border-[#C6B9A0] bg-[#FDFBF6] px-2 py-1 font-mono text-xs text-[#231F1B]"
                      />
                      <button
                        type="button"
                        onClick={() => void updateStudentLimit(row)}
                        className="rounded-lg bg-[#231F1B] px-2.5 py-1 text-xs font-semibold text-[#FBF8F1] hover:bg-[#3A332C]"
                      >
                        {language === 'bn' ? 'সেভ' : 'Save'}
                      </button>
                    </div>
                  </td>
                  <td className="px-5 py-3 text-right">
                    {row.uid !== user.uid && (
                      <button
                        type="button"
                        onClick={() => void toggleSuspend(row)}
                        className={`rounded-lg border px-2.5 py-1 text-xs font-semibold ${
                          row.status === 'active'
                            ? 'border-[#A6382C]/40 text-[#A6382C] hover:bg-[#A6382C]/10'
                            : 'border-[#2D6E4E]/40 text-[#2D6E4E] hover:bg-[#E6EFEA]'
                        }`}
                      >
                        {row.status === 'active'
                          ? language === 'bn' ? 'স্থগিত' : 'Suspend'
                          : language === 'bn' ? 'সক্রিয়' : 'Activate'}
                      </button>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      {/* Settings + Shared Catalog */}
      <div className="grid grid-cols-1 gap-5 lg:grid-cols-2">
        <form onSubmit={saveSettings} className="space-y-4 rounded-xl border border-[#D8CEBB] bg-[#FBF8F1] p-6 shadow-sm">
          <h2 className="font-display text-base font-bold text-[#231F1B]">
            {language === 'bn' ? 'গ্লোবাল প্ল্যাটফর্ম সেটিংস' : 'Global Platform Settings'}
          </h2>
          <div>
            <label className="block font-mono text-[11px] font-bold uppercase tracking-wide text-[#7A6F5E]">
              {language === 'bn' ? 'ডিফল্ট দৈনিক লিমিট (নতুন শিক্ষার্থী)' : 'Default Daily Limit'}
            </label>
            <input
              type="number"
              min={10}
              max={5000}
              value={defaultLimit}
              onChange={(e) => setDefaultLimit(e.target.value)}
              className="mt-1 w-full rounded-lg border border-[#C6B9A0] bg-[#FDFBF6] px-3 py-2 text-sm text-[#231F1B]"
            />
          </div>
          <div>
            <label className="block font-mono text-[11px] font-bold uppercase tracking-wide text-[#7A6F5E]">
              {language === 'bn' ? 'ঘোষণা ব্যানার (বাংলা)' : 'Announcement Banner (BN)'}
            </label>
            <input
              type="text"
              maxLength={240}
              value={announcementBn}
              onChange={(e) => setAnnouncementBn(e.target.value)}
              placeholder="উদা: পরীক্ষা প্রস্তুতির নতুন লেসন যুক্ত হয়েছে"
              className="mt-1 w-full rounded-lg border border-[#C6B9A0] bg-[#FDFBF6] px-3 py-2 text-sm text-[#231F1B]"
            />
          </div>
          <div>
            <label className="block font-mono text-[11px] font-bold uppercase tracking-wide text-[#7A6F5E]">
              {language === 'bn' ? 'ঘোষণা ব্যানার (English)' : 'Announcement Banner (EN)'}
            </label>
            <input
              type="text"
              maxLength={240}
              value={announcementEn}
              onChange={(e) => setAnnouncementEn(e.target.value)}
              placeholder="Optional English announcement"
              className="mt-1 w-full rounded-lg border border-[#C6B9A0] bg-[#FDFBF6] px-3 py-2 text-sm text-[#231F1B]"
            />
          </div>
          <label className="flex items-center gap-2 text-sm text-[#4E453B]">
            <input
              type="checkbox"
              checked={maintenanceMode}
              onChange={(e) => setMaintenanceMode(e.target.checked)}
              className="rounded border-[#C6B9A0] accent-[#A6382C]"
            />
            {language === 'bn' ? 'মেইনটেন্যান্স মোড চালু রাখো' : 'Enable Maintenance Mode'}
          </label>
          <button
            type="submit"
            className="inline-flex items-center gap-2 rounded-lg bg-[#231F1B] px-4 py-2 text-sm font-semibold text-[#FBF8F1] hover:bg-[#3A332C]"
          >
            <Save className="h-4 w-4 text-[#F5C77E]" />
            {language === 'bn' ? 'সেটিংস সংরক্ষণ' : 'Save Settings'}
          </button>
        </form>

        <div className="space-y-4 rounded-xl border border-[#D8CEBB] bg-[#FBF8F1] p-6 shadow-sm">
          <h2 className="font-display text-base font-bold text-[#231F1B]">
            {language === 'bn' ? 'শেয়ার্ড ক্যাটালগ ম্যানেজার' : 'Shared Lesson Catalog'}
          </h2>
          <form onSubmit={addCatalogItem} className="space-y-2.5">
            <input
              type="text"
              required
              maxLength={160}
              value={catTitle}
              onChange={(e) => setCatTitle(e.target.value)}
              placeholder={language === 'bn' ? 'লেসনের শিরোনাম...' : 'Lesson title...'}
              className="w-full rounded-lg border border-[#C6B9A0] bg-[#FDFBF6] px-3 py-2 text-sm text-[#231F1B]"
            />
            <div className="flex gap-2">
              <input
                type="text"
                maxLength={80}
                value={catSubject}
                onChange={(e) => setCatSubject(e.target.value)}
                placeholder={language === 'bn' ? 'বিষয়' : 'Subject'}
                className="flex-1 rounded-lg border border-[#C6B9A0] bg-[#FDFBF6] px-3 py-2 text-sm text-[#231F1B]"
              />
              <button
                type="submit"
                className="inline-flex items-center gap-1 rounded-lg bg-[#A6382C] px-3.5 py-2 text-xs font-semibold text-[#FBF8F1] hover:bg-[#882C22]"
              >
                <Plus className="h-3.5 w-3.5" />
                {language === 'bn' ? 'যোগ করুন' : 'Add'}
              </button>
            </div>
            <input
              type="text"
              maxLength={600}
              value={catSummary}
              onChange={(e) => setCatSummary(e.target.value)}
              placeholder={language === 'bn' ? 'সংক্ষিপ্ত বিবরণ (ঐচ্ছিক)' : 'Short summary (optional)'}
              className="w-full rounded-lg border border-[#C6B9A0] bg-[#FDFBF6] px-3 py-2 text-sm text-[#231F1B]"
            />
          </form>
          <div className="max-h-48 space-y-2 overflow-y-auto pt-1">
            {catalog.map((c) => (
              <div key={c.id} className="flex items-center justify-between gap-2 rounded-lg border border-[#D8CEBB] bg-[#F6F1E5] px-3 py-2 text-sm">
                <div className="min-w-0">
                  <p className="truncate font-semibold text-[#231F1B]">{c.title}</p>
                  <p className="font-mono text-[11px] text-[#7A6F5E]">{c.subjectTag}</p>
                </div>
                <button
                  type="button"
                  onClick={() => void removeCatalog(c.id)}
                  className="rounded p-1 text-[#8E8372] hover:bg-[#A6382C]/10 hover:text-[#A6382C]"
                  aria-label="Remove catalog item"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                </button>
              </div>
            ))}
            {catalog.length === 0 && (
              <p className="text-xs text-[#8E8372]">
                {language === 'bn' ? 'এখনো কোনো কাস্টম ক্যাটালগ লেসন নেই।' : 'No custom catalog lessons yet.'}
              </p>
            )}
          </div>
        </div>
      </div>

      {/* Audit Logs */}
      <section className="overflow-hidden rounded-xl border border-[#D8CEBB] bg-[#FBF8F1] shadow-sm">
        <div className="border-b border-[#D8CEBB] bg-[#F6F1E5] px-6 py-4">
          <h2 className="font-display text-base font-bold text-[#231F1B]">
            {language === 'bn' ? 'সাম্প্রতিক ব্যবহারের অডিট লগ' : 'Recent Usage Audit Logs'}
          </h2>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="bg-[#ECE5D5]/70 font-mono text-[10px] font-bold uppercase tracking-wider text-[#7A6F5E]">
              <tr>
                <th className="px-5 py-2.5">{language === 'bn' ? 'বিষয়' : 'Topic'}</th>
                <th className="px-5 py-2.5">{language === 'bn' ? 'অ্যাকশন' : 'Action'}</th>
                <th className="px-5 py-2.5">{language === 'bn' ? 'ক্যাশ' : 'Cache'}</th>
                <th className="px-5 py-2.5">{language === 'bn' ? 'তারিখ' : 'Date'}</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#E4DAC7]">
              {logs.slice(0, 20).map((l) => (
                <tr key={l.id}>
                  <td className="max-w-[280px] truncate px-5 py-2.5 font-medium text-[#231F1B]">{l.topic}</td>
                  <td className="px-5 py-2.5 font-mono text-[#63594B]">{l.action}</td>
                  <td className="px-5 py-2.5">
                    <span className={`rounded px-2 py-0.5 font-mono text-[10px] font-bold ${l.cacheHit ? 'bg-[#E6EFEA] text-[#2D6E4E]' : 'bg-[#A6382C]/10 text-[#A6382C]'}`}>
                      {l.cacheHit ? 'HIT' : 'LIVE'}
                    </span>
                  </td>
                  <td className="px-5 py-2.5 font-mono text-[#7A6F5E]">{l.dayKey}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
}
