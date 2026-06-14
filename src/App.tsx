import { useCallback, useEffect, useMemo, useState } from 'react';
import type { FormEvent, ReactNode } from 'react';
import type { Session } from '@supabase/supabase-js';
import {
  BookOpen,
  CheckCircle2,
  Cloud,
  CloudOff,
  Database,
  Edit2,
  LogOut,
  Plus,
  RefreshCw,
  Save,
  Trash2,
  Upload,
  X,
  Users,
  Wifi,
  WifiOff,
} from 'lucide-react';
import { db } from './lib/localDb';
import { isSupabaseConfigured, supabase } from './lib/supabase';
import { pullAcademicData } from './lib/sync';
import type { Course, Grade, GradeDraft, Group, Profile, Student, SyncState } from './lib/types';
import { cacheAcademicData } from './lib/localDb';
import { parseRosterFile } from './lib/importRoster';
import { useLiveQuery } from './hooks/useLiveQuery';
import { useSyncController } from './hooks/useSyncController';

type Tab = 'grading' | 'recap' | 'admin';

const blankCourse = { name: '', code: '', has_groups: false };
const blankGroup = { name: '' };
const blankStudent = { student_number: '', name: '', course_id: '', group_id: '' };

function App() {
  const [session, setSession] = useState<Session | null>(null);
  const [profile, setProfile] = useState<Profile | null>(null);
  const [profileLoading, setProfileLoading] = useState(false);
  const [profileError, setProfileError] = useState<string | null>(null);
  const [authLoading, setAuthLoading] = useState(true);
  const [tab, setTab] = useState<Tab>('grading');

  useEffect(() => {
    supabase.auth.getSession().then(({ data }) => {
      setSession(data.session);
      setAuthLoading(false);
    });

    const { data } = supabase.auth.onAuthStateChange((_event, nextSession) => {
      setSession(nextSession);
    });

    return () => data.subscription.unsubscribe();
  }, []);

  const loadProfile = useCallback(async () => {
    if (!session?.user.id) {
      setProfile(null);
      setProfileError(null);
      return;
    }

    setProfileLoading(true);
    setProfileError(null);
    const { data, error } = await supabase
      .from('profiles')
      .select('id,email,role')
      .eq('id', session.user.id)
      .single();

    if (error) {
      setProfile(null);
      setProfileError(error.message);
    } else {
      setProfile((data as Profile | null) ?? null);
    }
    setProfileLoading(false);
  }, [session?.user.id]);

  useEffect(() => {
    void loadProfile();
  }, [loadProfile]);

  const sync = useSyncController(session?.user.id);

  if (authLoading) {
    return <FullScreenMessage title="Memuat sesi" body="Menyiapkan EduSync..." />;
  }

  if (!isSupabaseConfigured) {
    return (
      <FullScreenMessage
        title="Supabase belum dikonfigurasi"
        body="Salin .env.example menjadi .env, isi VITE_SUPABASE_URL dan VITE_SUPABASE_ANON_KEY, lalu jalankan ulang dev server."
      />
    );
  }

  if (!session) {
    return <LoginScreen />;
  }

  return (
    <div className="min-h-screen bg-slate-50">
      <header className="border-b border-slate-200 bg-white">
        <div className="mx-auto flex max-w-7xl flex-col gap-4 px-4 py-4 sm:px-6 lg:flex-row lg:items-center lg:justify-between">
          <div>
            <div className="flex items-center gap-3">
              <div className="flex h-10 w-10 items-center justify-center rounded-lg bg-teal-700 text-white">
                <BookOpen size={22} />
              </div>
              <div>
                <h1 className="text-xl font-bold text-slate-900">EduSync</h1>
                <p className="text-sm text-slate-500">Offline-first academic grading</p>
              </div>
            </div>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <SyncBadge state={sync.syncState} pendingCount={sync.pendingCount} />
            <button className="btn-secondary" onClick={() => void sync.runSync()} disabled={!sync.isOnline}>
              <RefreshCw size={16} />
              Sync
            </button>
            <div className="rounded-md border border-slate-200 px-3 py-2 text-sm text-slate-600">
              {profile?.email ?? session.user.email} · {profileLoading ? 'memuat role...' : profile?.role ?? 'role tidak terbaca'}
            </div>
            <button className="btn-secondary" onClick={() => void loadProfile()} disabled={profileLoading}>
              <RefreshCw size={16} />
              Role
            </button>
            <button className="btn-secondary" onClick={() => supabase.auth.signOut()}>
              <LogOut size={16} />
              Logout
            </button>
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-7xl px-4 py-6 sm:px-6">
        {profileError ? (
          <div className="mb-4 rounded-md border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">
            Profile error: {profileError}. Cek RLS policy public.profiles dan pastikan app memakai Supabase project yang sama.
          </div>
        ) : null}

        {sync.lastError ? (
          <div className="mb-4 rounded-md border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">
            Sync error: {sync.lastError}
          </div>
        ) : null}

        <div className="mb-6 flex gap-2 border-b border-slate-200">
          <TabButton active={tab === 'grading'} onClick={() => setTab('grading')} icon={<Users size={16} />}>
            Grading
          </TabButton>
          <TabButton active={tab === 'recap'} onClick={() => setTab('recap')} icon={<BookOpen size={16} />}>
            Rekap Nilai
          </TabButton>
          <TabButton active={tab === 'admin'} onClick={() => setTab('admin')} icon={<Database size={16} />}>
            Admin Data
          </TabButton>
        </div>

        {tab === 'grading' ? (
          <GradingWorkspace graderId={session.user.id} onAfterSave={sync.runSync} />
        ) : tab === 'recap' ? (
          <GradeRecap />
        ) : (
          <AdminWorkspace role={profile?.role ?? 'unknown'} onDataChanged={sync.runSync} />
        )}
      </main>
    </div>
  );
}

function LoginScreen() {
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [mode, setMode] = useState<'login' | 'signup'>('login');
  const [loading, setLoading] = useState(false);
  const [message, setMessage] = useState<string | null>(null);

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setLoading(true);
    setMessage(null);
    const result =
      mode === 'login'
        ? await supabase.auth.signInWithPassword({ email, password })
        : await supabase.auth.signUp({ email, password });
    setLoading(false);
    if (result.error) {
      setMessage(result.error.message);
      return;
    }
    if (mode === 'signup') {
      setMessage('Akun dibuat. Cek email jika Supabase mengaktifkan konfirmasi email.');
    }
  }

  async function handlePasswordReset() {
    if (!email) {
      setMessage('Isi email dulu untuk mengirim link reset password.');
      return;
    }

    setLoading(true);
    setMessage(null);
    const { error } = await supabase.auth.resetPasswordForEmail(email, {
      redirectTo: window.location.origin,
    });
    setLoading(false);
    setMessage(error ? error.message : 'Link reset password sudah dikirim jika email terdaftar.');
  }

  return (
    <div className="flex min-h-screen items-center justify-center bg-slate-50 px-4">
      <div className="panel w-full max-w-md p-6">
        <div className="mb-6 flex items-center gap-3">
          <div className="flex h-11 w-11 items-center justify-center rounded-lg bg-teal-700 text-white">
            <BookOpen size={24} />
          </div>
          <div>
            <h1 className="text-2xl font-bold text-slate-900">EduSync</h1>
            <p className="text-sm text-slate-500">Masuk untuk mulai menilai offline.</p>
          </div>
        </div>

        <form className="space-y-4" onSubmit={handleSubmit}>
          <div>
            <label className="label" htmlFor="email">
              Email
            </label>
            <input id="email" className="field mt-1" type="email" value={email} onChange={(e) => setEmail(e.target.value)} required />
          </div>
          <div>
            <label className="label" htmlFor="password">
              Password
            </label>
            <input
              id="password"
              className="field mt-1"
              type="password"
              value={password}
              minLength={6}
              onChange={(e) => setPassword(e.target.value)}
              required
            />
          </div>
          {message ? <p className="rounded-md bg-slate-100 px-3 py-2 text-sm text-slate-700">{message}</p> : null}
          <button className="btn-primary w-full" disabled={loading}>
            {loading ? 'Memproses...' : mode === 'login' ? 'Login' : 'Buat Akun'}
          </button>
        </form>

        <button className="mt-4 w-full text-sm font-semibold text-teal-700" onClick={() => setMode(mode === 'login' ? 'signup' : 'login')}>
          {mode === 'login' ? 'Buat akun asisten baru' : 'Sudah punya akun? Login'}
        </button>
        <button className="mt-3 w-full text-sm font-semibold text-slate-500" onClick={() => void handlePasswordReset()} disabled={loading}>
          Lupa password?
        </button>
      </div>
    </div>
  );
}

function GradingWorkspace({ graderId, onAfterSave }: { graderId: string; onAfterSave: () => Promise<void> }) {
  const courses = useLiveQuery(useCallback(() => db.courses.orderBy('code').toArray(), []), []);
  const groups = useLiveQuery(useCallback(() => db.groups.orderBy('name').toArray(), []), []);
  const students = useLiveQuery(useCallback(() => db.students.orderBy('student_number').toArray(), []), []);
  const grades = useLiveQuery(useCallback(() => db.grades.toArray(), []), []);
  const drafts = useLiveQuery(useCallback(() => db.gradeDrafts.toArray(), []), []);
  const pending = useLiveQuery(useCallback(() => db.gradeMutations.reverse().sortBy('updated_at'), []), []);

  const [selectedCourseId, setSelectedCourseId] = useState('');
  const [selectedGroupId, setSelectedGroupId] = useState('all');
  const [assignmentName, setAssignmentName] = useState('Live Coding Modul 1');

  useEffect(() => {
    if (!selectedCourseId && courses[0]) setSelectedCourseId(courses[0].id);
  }, [courses, selectedCourseId]);

  const selectedCourse = courses.find((course) => course.id === selectedCourseId);
  const courseGroups = groups.filter((group) => group.course_id === selectedCourseId);
  const roster = students.filter((student) => {
    if (student.course_id !== selectedCourseId) return false;
    if (selectedCourse?.has_groups && selectedGroupId !== 'all') return student.group_id === selectedGroupId;
    return true;
  });

  const draftMap = useMemo(() => {
    const map = new Map<string, GradeDraft>();
    drafts.forEach((draft) => map.set(`${draft.student_id}:${draft.assignment_name}`, draft));
    return map;
  }, [drafts]);

  const gradeMap = useMemo(() => {
    const map = new Map<string, Grade>();
    grades.forEach((grade) => map.set(`${grade.student_id}:${grade.assignment_name}`, grade));
    return map;
  }, [grades]);

  return (
    <div className="grid gap-6 lg:grid-cols-[320px_1fr]">
      <aside className="space-y-4">
        <section className="panel p-4">
          <h2 className="mb-4 text-sm font-bold uppercase tracking-wide text-slate-500">Sesi Penilaian</h2>
          <div className="space-y-4">
            <div>
              <label className="label">Course</label>
              <select className="field mt-1" value={selectedCourseId} onChange={(event) => setSelectedCourseId(event.target.value)}>
                {courses.map((course) => (
                  <option key={course.id} value={course.id}>
                    {course.code} - {course.name}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="label">Assignment</label>
              <input className="field mt-1" value={assignmentName} onChange={(event) => setAssignmentName(event.target.value)} />
            </div>
            {selectedCourse?.has_groups ? (
              <div>
                <label className="label">Kelompok</label>
                <select className="field mt-1" value={selectedGroupId} onChange={(event) => setSelectedGroupId(event.target.value)}>
                  <option value="all">Semua kelompok</option>
                  {courseGroups.map((group) => (
                    <option key={group.id} value={group.id}>
                      {group.name}
                    </option>
                  ))}
                </select>
              </div>
            ) : null}
          </div>
        </section>

        <section className="panel p-4">
          <h2 className="mb-3 text-sm font-bold uppercase tracking-wide text-slate-500">Pending Sync</h2>
          <div className="space-y-2">
            {pending.length === 0 ? (
              <p className="text-sm text-slate-500">Tidak ada antrean lokal.</p>
            ) : (
              pending.slice(0, 8).map((item) => (
                <div key={item.local_id} className="rounded-md bg-amber-50 px-3 py-2 text-xs text-amber-800">
                  {item.assignment_name}: {item.score} untuk {studentName(students, item.student_id)}
                  {item.last_error ? <div className="mt-1 text-red-700">{item.last_error}</div> : null}
                </div>
              ))
            )}
          </div>
        </section>
      </aside>

      <section className="panel overflow-hidden">
        <div className="border-b border-slate-200 px-4 py-3">
          <h2 className="text-lg font-bold text-slate-900">{selectedCourse ? selectedCourse.name : 'Belum ada course'}</h2>
          <p className="text-sm text-slate-500">{roster.length} mahasiswa tersedia dari cache lokal.</p>
        </div>
        <div className="overflow-x-auto">
          <table className="min-w-full divide-y divide-slate-200">
            <thead className="bg-slate-50">
              <tr>
                <TableHead>NIM</TableHead>
                <TableHead>Nama</TableHead>
                <TableHead>Nilai</TableHead>
                <TableHead>Feedback</TableHead>
                <TableHead>Aksi</TableHead>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 bg-white">
              {roster.map((student) => {
                const draft = draftMap.get(`${student.id}:${assignmentName}`);
                const grade = gradeMap.get(`${student.id}:${assignmentName}`);
                return (
                  <GradeRow
                    key={student.id}
                    student={student}
                    draft={draft}
                    grade={grade}
                    assignmentName={assignmentName}
                    graderId={graderId}
                    onAfterSave={onAfterSave}
                  />
                );
              })}
            </tbody>
          </table>
        </div>
        {roster.length === 0 ? (
          <div className="px-4 py-10 text-center text-sm text-slate-500">
            Data roster belum ada di cache. Saat online, klik Sync atau buat data dari tab Admin Data.
          </div>
        ) : null}
      </section>
    </div>
  );
}

function GradeRow({
  student,
  draft,
  grade,
  assignmentName,
  graderId,
  onAfterSave,
}: {
  student: Student;
  draft?: GradeDraft;
  grade?: Grade;
  assignmentName: string;
  graderId: string;
  onAfterSave: () => Promise<void>;
}) {
  const [score, setScore] = useState(draft?.score?.toString() ?? grade?.score?.toString() ?? '');
  const [feedback, setFeedback] = useState(draft?.feedback ?? grade?.feedback ?? '');
  const [saved, setSaved] = useState(false);

  useEffect(() => {
    setScore(draft?.score?.toString() ?? grade?.score?.toString() ?? '');
    setFeedback(draft?.feedback ?? grade?.feedback ?? '');
  }, [draft?.score, draft?.feedback, grade?.score, grade?.feedback, assignmentName]);

  async function saveGrade() {
    const parsedScore = Number(score);
    if (!Number.isFinite(parsedScore) || parsedScore < 0 || parsedScore > 100) return;

    const now = new Date().toISOString();
    await db.transaction('rw', db.gradeDrafts, db.gradeMutations, async () => {
      await db.gradeDrafts.put({
        student_id: student.id,
        assignment_name: assignmentName,
        score: parsedScore,
        feedback,
        updated_at: now,
      });
      await db.gradeMutations.add({
        student_id: student.id,
        grader_id: graderId,
        assignment_name: assignmentName,
        score: parsedScore,
        feedback: feedback || null,
        created_at: now,
        updated_at: now,
        attempts: 0,
      });
    });
    setSaved(true);
    window.setTimeout(() => setSaved(false), 1200);
    if (navigator.onLine) void onAfterSave();
  }

  return (
    <tr className="align-top">
      <td className="whitespace-nowrap px-4 py-3 text-sm font-semibold text-slate-800">{student.student_number}</td>
      <td className="min-w-48 px-4 py-3 text-sm text-slate-700">{student.name}</td>
      <td className="w-28 px-4 py-3">
        <input
          className="field"
          inputMode="decimal"
          value={score}
          onChange={(event) => setScore(event.target.value)}
          onKeyDown={(event) => {
            if (event.key === 'Enter') void saveGrade();
          }}
          placeholder="0-100"
        />
      </td>
      <td className="min-w-64 px-4 py-3">
        <textarea className="field min-h-10" value={feedback} onChange={(event) => setFeedback(event.target.value)} placeholder="Catatan evaluasi" />
      </td>
      <td className="whitespace-nowrap px-4 py-3">
        <button className="btn-primary" onClick={saveGrade}>
          {saved ? <CheckCircle2 size={16} /> : <Save size={16} />}
          {saved ? 'Saved' : 'Save'}
        </button>
      </td>
    </tr>
  );
}

function GradeRecap() {
  const courses = useLiveQuery(useCallback(() => db.courses.orderBy('code').toArray(), []), []);
  const students = useLiveQuery(useCallback(() => db.students.orderBy('student_number').toArray(), []), []);
  const grades = useLiveQuery(useCallback(() => db.grades.toArray(), []), []);
  const drafts = useLiveQuery(useCallback(() => db.gradeDrafts.toArray(), []), []);
  const pending = useLiveQuery(useCallback(() => db.gradeMutations.toArray(), []), []);
  const [selectedCourseId, setSelectedCourseId] = useState('');
  const [selectedAssignment, setSelectedAssignment] = useState('all');

  useEffect(() => {
    if (!selectedCourseId && courses[0]) setSelectedCourseId(courses[0].id);
  }, [courses, selectedCourseId]);

  const courseStudents = students.filter((student) => student.course_id === selectedCourseId);
  const studentIds = new Set(courseStudents.map((student) => student.id));
  const assignments = Array.from(
    new Set(
      [...grades, ...drafts]
        .filter((item) => studentIds.has(item.student_id))
        .map((item) => item.assignment_name)
        .filter(Boolean),
    ),
  ).sort();

  const pendingKeys = new Set(pending.map((item) => `${item.student_id}:${item.assignment_name}`));
  const draftMap = new Map(drafts.map((draft) => [`${draft.student_id}:${draft.assignment_name}`, draft]));
  const gradeMap = new Map(grades.map((grade) => [`${grade.student_id}:${grade.assignment_name}`, grade]));

  const rows = courseStudents.flatMap((student) =>
    assignments
      .filter((assignment) => selectedAssignment === 'all' || assignment === selectedAssignment)
      .map((assignment) => {
        const key = `${student.id}:${assignment}`;
        const draft = draftMap.get(key);
        const grade = gradeMap.get(key);
        return {
          key,
          student,
          assignment,
          score: draft?.score ?? grade?.score,
          feedback: draft?.feedback ?? grade?.feedback ?? '',
          status: pendingKeys.has(key) ? 'Pending sync' : grade ? 'Synced' : 'Draft lokal',
        };
      })
      .filter((row) => row.score !== undefined),
  );

  return (
    <section className="panel overflow-hidden">
      <div className="flex flex-col gap-3 border-b border-slate-200 px-4 py-4 lg:flex-row lg:items-end lg:justify-between">
        <div>
          <h2 className="text-lg font-bold text-slate-900">Rekap Nilai</h2>
          <p className="text-sm text-slate-500">Menampilkan nilai dari cache lokal, termasuk draft offline yang belum tersinkron.</p>
        </div>
        <div className="grid gap-3 sm:grid-cols-2">
          <div>
            <label className="label">Course</label>
            <select className="field mt-1" value={selectedCourseId} onChange={(event) => setSelectedCourseId(event.target.value)}>
              {courses.map((course) => (
                <option key={course.id} value={course.id}>
                  {course.code} - {course.name}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className="label">Assignment</label>
            <select className="field mt-1" value={selectedAssignment} onChange={(event) => setSelectedAssignment(event.target.value)}>
              <option value="all">Semua assignment</option>
              {assignments.map((assignment) => (
                <option key={assignment} value={assignment}>
                  {assignment}
                </option>
              ))}
            </select>
          </div>
        </div>
      </div>
      <div className="overflow-x-auto">
        <table className="min-w-full divide-y divide-slate-200">
          <thead className="bg-slate-50">
            <tr>
              <TableHead>Assignment</TableHead>
              <TableHead>NIM</TableHead>
              <TableHead>Nama</TableHead>
              <TableHead>Nilai</TableHead>
              <TableHead>Feedback</TableHead>
              <TableHead>Status</TableHead>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {rows.map((row) => (
              <tr key={row.key}>
                <td className="whitespace-nowrap px-4 py-3 text-sm font-semibold text-slate-800">{row.assignment}</td>
                <td className="whitespace-nowrap px-4 py-3 text-sm text-slate-700">{row.student.student_number}</td>
                <td className="px-4 py-3 text-sm text-slate-700">{row.student.name}</td>
                <td className="whitespace-nowrap px-4 py-3 text-sm font-bold text-slate-900">{row.score}</td>
                <td className="min-w-64 px-4 py-3 text-sm text-slate-600">{row.feedback || '-'}</td>
                <td className="whitespace-nowrap px-4 py-3 text-sm text-slate-600">{row.status}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {rows.length === 0 ? <div className="px-4 py-10 text-center text-sm text-slate-500">Belum ada nilai untuk course ini.</div> : null}
    </section>
  );
}

function AdminWorkspace({ role, onDataChanged }: { role: string; onDataChanged: () => Promise<void> }) {
  const [courses, setCourses] = useState<Course[]>([]);
  const [groups, setGroups] = useState<Group[]>([]);
  const [students, setStudents] = useState<Student[]>([]);
  const [courseForm, setCourseForm] = useState(blankCourse);
  const [groupForm, setGroupForm] = useState(blankGroup);
  const [studentForm, setStudentForm] = useState(blankStudent);
  const [importFile, setImportFile] = useState<File | null>(null);
  const [importSummary, setImportSummary] = useState<string | null>(null);
  const [editingCourseId, setEditingCourseId] = useState<string | null>(null);
  const [courseEditForm, setCourseEditForm] = useState(blankCourse);
  const [editingGroupId, setEditingGroupId] = useState<string | null>(null);
  const [groupEditForm, setGroupEditForm] = useState(blankGroup);
  const [editingStudentId, setEditingStudentId] = useState<string | null>(null);
  const [studentEditForm, setStudentEditForm] = useState(blankStudent);
  const [selectedCourseId, setSelectedCourseId] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const reload = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const data = await pullAcademicData();
      await cacheAcademicData(data.courses, data.groups, data.students);
      setCourses(data.courses);
      setGroups(data.groups);
      setStudents(data.students);
      if (!selectedCourseId && data.courses[0]) setSelectedCourseId(data.courses[0].id);
    } catch (nextError) {
      setError(nextError instanceof Error ? nextError.message : 'Gagal memuat data');
    } finally {
      setLoading(false);
    }
  }, [selectedCourseId]);

  useEffect(() => {
    void reload();
  }, [reload]);

  useEffect(() => {
    setStudentForm((current) => ({ ...current, course_id: selectedCourseId, group_id: '' }));
  }, [selectedCourseId]);

  const selectedCourse = courses.find((course) => course.id === selectedCourseId);
  const courseGroups = groups.filter((group) => group.course_id === selectedCourseId);
  const courseStudents = students.filter((student) => student.course_id === selectedCourseId);

  async function importRoster(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!selectedCourseId || !selectedCourse || !importFile) return;

    setLoading(true);
    setError(null);
    setImportSummary(null);

    try {
      const rows = await parseRosterFile(importFile);
      const groupNames = Array.from(new Set(rows.map((row) => row.group_name).filter(Boolean)));

      if (!selectedCourse.has_groups && groupNames.length) {
        setError('Course ini tidak memakai kelompok, tetapi file memiliki kolom KELOMPOK. Centang "Menggunakan kelompok" di course dulu atau hapus kolom KELOMPOK.');
        setLoading(false);
        return;
      }

      const groupByName = new Map(courseGroups.map((group) => [group.name.trim().toLowerCase(), group.id]));

      if (selectedCourse.has_groups && groupNames.length) {
        const missingGroups = groupNames.filter((name) => !groupByName.has(name.trim().toLowerCase()));
        if (missingGroups.length) {
          const { data: insertedGroups, error: groupError } = await supabase
            .from('groups')
            .insert(missingGroups.map((name) => ({ course_id: selectedCourseId, name })))
            .select('id,name');

          if (groupError) throw groupError;
          insertedGroups?.forEach((group) => groupByName.set(String(group.name).trim().toLowerCase(), String(group.id)));
        }
      }

      const payload = rows.map((row) => ({
        course_id: selectedCourseId,
        student_number: row.student_number,
        name: row.name,
        group_id: row.group_name ? groupByName.get(row.group_name.trim().toLowerCase()) ?? null : null,
      }));

      const { data, error: studentError } = await supabase
        .from('students')
        .upsert(payload, { onConflict: 'course_id,student_number' })
        .select('id');

      if (studentError) throw studentError;

      setImportSummary(`${data?.length ?? rows.length} mahasiswa berhasil diimport.`);
      setImportFile(null);
      await reload();
      await onDataChanged();
    } catch (nextError) {
      setError(nextError instanceof Error ? nextError.message : 'Import gagal.');
      setLoading(false);
    }
  }

  async function mutate<T>(operation: PromiseLike<{ error: T | null }>) {
    setLoading(true);
    setError(null);
    const { error: mutationError } = await operation;
    if (mutationError) {
      setError(String((mutationError as { message?: string }).message ?? mutationError));
      setLoading(false);
      return;
    }
    await reload();
    await onDataChanged();
  }

  async function deleteCourse(courseId: string) {
    setLoading(true);
    setError(null);
    const { data, error: deleteError } = await supabase.from('courses').delete().eq('id', courseId).select('id');

    if (deleteError) {
      setError(deleteError.message);
      setLoading(false);
      return;
    }

    if (!data?.length) {
      setError('Course tidak terhapus. Pastikan role Anda dosen dan RLS policy delete sudah aktif.');
      setLoading(false);
      return;
    }

    if (selectedCourseId === courseId) setSelectedCourseId('');
    await reload();
    await onDataChanged();
  }

  async function updateCourse(event: FormEvent<HTMLFormElement>, courseId: string) {
    event.preventDefault();
    setLoading(true);
    setError(null);
    const { data, error: updateError } = await supabase.from('courses').update(courseEditForm).eq('id', courseId).select('id');

    if (updateError) {
      setError(updateError.message);
      setLoading(false);
      return;
    }

    if (!data?.length) {
      setError('Course tidak terupdate. Pastikan database menerima update untuk user ini.');
      setLoading(false);
      return;
    }

    setEditingCourseId(null);
    await reload();
    await onDataChanged();
  }

  async function updateGroup(event: FormEvent<HTMLFormElement>, groupId: string) {
    event.preventDefault();
    setLoading(true);
    setError(null);
    const { data, error: updateError } = await supabase.from('groups').update({ name: groupEditForm.name }).eq('id', groupId).select('id');

    if (updateError) {
      setError(updateError.message);
      setLoading(false);
      return;
    }

    if (!data?.length) {
      setError('Kelompok tidak terupdate. Pastikan database menerima update untuk user ini.');
      setLoading(false);
      return;
    }

    setEditingGroupId(null);
    await reload();
    await onDataChanged();
  }

  async function deleteGroup(groupId: string) {
    setLoading(true);
    setError(null);
    const { data, error: deleteError } = await supabase.from('groups').delete().eq('id', groupId).select('id');

    if (deleteError) {
      setError(deleteError.message);
      setLoading(false);
      return;
    }

    if (!data?.length) {
      setError('Kelompok tidak terhapus. Pastikan database menerima delete untuk user ini.');
      setLoading(false);
      return;
    }

    await reload();
    await onDataChanged();
  }

  async function deleteStudent(studentId: string) {
    setLoading(true);
    setError(null);
    const { data, error: deleteError } = await supabase.from('students').delete().eq('id', studentId).select('id');

    if (deleteError) {
      setError(deleteError.message);
      setLoading(false);
      return;
    }

    if (!data?.length) {
      setError('Mahasiswa tidak terhapus. Pastikan role Anda dosen dan RLS policy delete sudah aktif.');
      setLoading(false);
      return;
    }

    await reload();
    await onDataChanged();
  }

  async function updateStudent(event: FormEvent<HTMLFormElement>, studentId: string) {
    event.preventDefault();
    setLoading(true);
    setError(null);
    const { data, error: updateError } = await supabase
      .from('students')
      .update({
        student_number: studentEditForm.student_number,
        name: studentEditForm.name,
        group_id: studentEditForm.group_id || null,
      })
      .eq('id', studentId)
      .select('id');

    if (updateError) {
      setError(updateError.message);
      setLoading(false);
      return;
    }

    if (!data?.length) {
      setError('Mahasiswa tidak terupdate. Pastikan database menerima update untuk user ini.');
      setLoading(false);
      return;
    }

    setEditingStudentId(null);
    await reload();
    await onDataChanged();
  }

  async function createCourse(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    await mutate(supabase.from('courses').insert(courseForm));
    setCourseForm(blankCourse);
  }

  async function createGroup() {
    if (!selectedCourseId) return;
    await mutate(supabase.from('groups').insert({ course_id: selectedCourseId, name: groupForm.name }));
    setGroupForm(blankGroup);
  }

  async function createStudent(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!selectedCourseId) return;
    await mutate(
      supabase.from('students').insert({
        student_number: studentForm.student_number,
        name: studentForm.name,
        course_id: selectedCourseId,
        group_id: studentForm.group_id || null,
      }),
    );
    setStudentForm({ ...blankStudent, course_id: selectedCourseId });
  }

  return (
    <div className="space-y-6">
      {role !== 'dosen' ? (
        <div className="rounded-md border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-800">
          Role Anda saat ini <strong>{role}</strong>. Jika RLS schema diterapkan, CRUD admin hanya berhasil untuk role <strong>dosen</strong>.
        </div>
      ) : null}
      {error ? <div className="rounded-md border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">{error}</div> : null}
      {importSummary ? <div className="rounded-md border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-700">{importSummary}</div> : null}

      <section className="grid gap-6 lg:grid-cols-3">
        <form className="panel p-4" onSubmit={createCourse}>
          <h2 className="mb-4 text-base font-bold text-slate-900">Course</h2>
          <div className="space-y-3">
            <input className="field" placeholder="Kode, contoh CS101" value={courseForm.code} onChange={(e) => setCourseForm({ ...courseForm, code: e.target.value })} required />
            <input className="field" placeholder="Nama praktikum" value={courseForm.name} onChange={(e) => setCourseForm({ ...courseForm, name: e.target.value })} required />
            <label className="flex items-center gap-2 text-sm text-slate-700">
              <input type="checkbox" checked={courseForm.has_groups} onChange={(e) => setCourseForm({ ...courseForm, has_groups: e.target.checked })} />
              Menggunakan kelompok
            </label>
            <button className="btn-primary" disabled={loading}>
              <Plus size={16} />
              Tambah Course
            </button>
          </div>
        </form>

        <section className="panel p-4">
          <h2 className="mb-4 text-base font-bold text-slate-900">Kelompok</h2>
          <div className="space-y-3">
            <select className="field" value={selectedCourseId} onChange={(e) => setSelectedCourseId(e.target.value)}>
              {courses.map((course) => (
                <option key={course.id} value={course.id}>
                  {course.code} - {course.name}
                </option>
              ))}
            </select>
            <input className="field" placeholder="Kelompok 1 / Shift Pagi" value={groupForm.name} onChange={(e) => setGroupForm({ name: e.target.value })} required />
            <button
              className="btn-primary"
              disabled={loading || !selectedCourse?.has_groups}
              onClick={() => void createGroup()}
            >
              <Plus size={16} />
              Tambah Kelompok
            </button>
            {courseGroups.length ? (
              <div className="space-y-2 border-t border-slate-100 pt-3">
                {courseGroups.map((group) =>
                  editingGroupId === group.id ? (
                    <form key={group.id} className="flex gap-2" onSubmit={(event) => void updateGroup(event, group.id)}>
                      <input className="field" value={groupEditForm.name} onChange={(event) => setGroupEditForm({ name: event.target.value })} required />
                      <button className="btn-primary" disabled={loading} title="Simpan kelompok">
                        <Save size={16} />
                      </button>
                      <button className="btn-secondary" type="button" onClick={() => setEditingGroupId(null)} title="Batal">
                        <X size={16} />
                      </button>
                    </form>
                  ) : (
                    <div key={group.id} className="flex items-center justify-between gap-2 rounded-md bg-slate-50 px-3 py-2 text-sm">
                      <span className="font-medium text-slate-700">{group.name}</span>
                      <span className="flex gap-1">
                        <button
                          className="rounded p-1 text-slate-600 hover:bg-white"
                          title="Edit kelompok"
                          onClick={() => {
                            setEditingGroupId(group.id);
                            setGroupEditForm({ name: group.name });
                          }}
                        >
                          <Edit2 size={15} />
                        </button>
                        <button className="rounded p-1 text-red-600 hover:bg-red-50" title="Hapus kelompok" onClick={() => void deleteGroup(group.id)}>
                          <Trash2 size={15} />
                        </button>
                      </span>
                    </div>
                  ),
                )}
              </div>
            ) : null}
          </div>
        </section>

        <form className="panel p-4" onSubmit={createStudent}>
          <h2 className="mb-4 text-base font-bold text-slate-900">Mahasiswa</h2>
          <div className="space-y-3">
            <input
              className="field"
              placeholder="NIM"
              value={studentForm.student_number}
              onChange={(e) => setStudentForm({ ...studentForm, student_number: e.target.value })}
              required
            />
            <input className="field" placeholder="Nama" value={studentForm.name} onChange={(e) => setStudentForm({ ...studentForm, name: e.target.value })} required />
            {selectedCourse?.has_groups ? (
              <select className="field" value={studentForm.group_id} onChange={(e) => setStudentForm({ ...studentForm, group_id: e.target.value })}>
                <option value="">Tanpa kelompok</option>
                {courseGroups.map((group) => (
                  <option key={group.id} value={group.id}>
                    {group.name}
                  </option>
                ))}
              </select>
            ) : null}
            <button className="btn-primary" disabled={loading || !selectedCourseId}>
              <Plus size={16} />
              Tambah Mahasiswa
            </button>
          </div>
        </form>
      </section>

      <form className="panel p-4" onSubmit={importRoster}>
        <div className="flex flex-col gap-4 lg:flex-row lg:items-end lg:justify-between">
          <div className="max-w-2xl">
            <h2 className="text-base font-bold text-slate-900">Import Mahasiswa dari CSV/Excel</h2>
            <p className="mt-1 text-sm text-slate-500">
              Pilih course di Data Akademik dulu. Header file: <strong>NIM</strong>, <strong>NAMA</strong>, dan opsional <strong>KELOMPOK</strong>.
            </p>
          </div>
          <div className="grid w-full gap-3 lg:max-w-xl lg:grid-cols-[1fr_auto]">
            <input
              className="field"
              type="file"
              accept=".csv,.xlsx,.xls"
              onChange={(event) => setImportFile(event.target.files?.[0] ?? null)}
            />
            <button className="btn-primary" disabled={loading || !selectedCourseId || !importFile}>
              <Upload size={16} />
              Import
            </button>
          </div>
        </div>
        <div className="mt-3 rounded-md bg-slate-50 px-3 py-2 text-xs text-slate-600">
          Contoh tanpa kelompok: <code>NIM,NAMA</code>. Contoh dengan kelompok: <code>NIM,NAMA,KELOMPOK</code>. Jika kelompok belum ada, sistem akan membuatnya otomatis.
        </div>
      </form>

      <section className="panel overflow-hidden">
        <div className="flex flex-col gap-3 border-b border-slate-200 px-4 py-3 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <h2 className="text-lg font-bold text-slate-900">Data Akademik</h2>
            <p className="text-sm text-slate-500">{selectedCourse ? `${selectedCourse.code} - ${selectedCourse.name}` : 'Belum ada course'}</p>
          </div>
          <button className="btn-secondary" onClick={() => void reload()} disabled={loading}>
            <RefreshCw size={16} />
            Refresh
          </button>
        </div>
        <div className="grid gap-0 lg:grid-cols-[280px_1fr]">
          <div className="border-b border-slate-200 lg:border-b-0 lg:border-r">
            {courses.map((course) => (
              <div
                key={course.id}
                className={`flex w-full items-start justify-between gap-3 px-4 py-3 text-left text-sm hover:bg-slate-50 ${
                  selectedCourseId === course.id ? 'bg-teal-50 text-teal-900' : 'text-slate-700'
                }`}
              >
                {editingCourseId === course.id ? (
                  <form className="min-w-0 flex-1 space-y-2" onSubmit={(event) => void updateCourse(event, course.id)}>
                    <input className="field" value={courseEditForm.code} onChange={(event) => setCourseEditForm({ ...courseEditForm, code: event.target.value })} required />
                    <input className="field" value={courseEditForm.name} onChange={(event) => setCourseEditForm({ ...courseEditForm, name: event.target.value })} required />
                    <label className="flex items-center gap-2 text-xs text-slate-600">
                      <input
                        type="checkbox"
                        checked={courseEditForm.has_groups}
                        onChange={(event) => setCourseEditForm({ ...courseEditForm, has_groups: event.target.checked })}
                      />
                      Menggunakan kelompok
                    </label>
                    <div className="flex gap-2">
                      <button className="btn-primary" disabled={loading}>
                        <Save size={16} />
                        Simpan
                      </button>
                      <button className="btn-secondary" type="button" onClick={() => setEditingCourseId(null)}>
                        <X size={16} />
                        Batal
                      </button>
                    </div>
                  </form>
                ) : (
                  <>
                    <button className="min-w-0 flex-1 text-left" onClick={() => setSelectedCourseId(course.id)}>
                      <span className="block font-semibold">{course.code}</span>
                      <span className="block text-xs text-slate-500">{course.name}</span>
                    </button>
                    <div className="flex gap-1">
                      <button
                        className="rounded p-1 text-slate-600 hover:bg-white"
                        title="Edit course"
                        onClick={() => {
                          setEditingCourseId(course.id);
                          setSelectedCourseId(course.id);
                          setCourseEditForm({ code: course.code, name: course.name, has_groups: course.has_groups });
                        }}
                      >
                        <Edit2 size={15} />
                      </button>
                      <button
                        className="rounded p-1 text-red-600 hover:bg-red-50"
                        title="Hapus course"
                        disabled={loading}
                        onClick={() => void deleteCourse(course.id)}
                      >
                        <Trash2 size={15} />
                      </button>
                    </div>
                  </>
                )}
              </div>
            ))}
          </div>
          <div className="overflow-x-auto">
            <table className="min-w-full divide-y divide-slate-200">
              <thead className="bg-slate-50">
                <tr>
                  <TableHead>NIM</TableHead>
                  <TableHead>Nama</TableHead>
                  <TableHead>Kelompok</TableHead>
                  <TableHead>Aksi</TableHead>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {courseStudents.map((student) => (
                  <tr key={student.id}>
                    {editingStudentId === student.id ? (
                      <>
                        <td className="px-4 py-3">
                          <input
                            className="field"
                            value={studentEditForm.student_number}
                            onChange={(event) => setStudentEditForm({ ...studentEditForm, student_number: event.target.value })}
                            form={`student-edit-${student.id}`}
                            required
                          />
                        </td>
                        <td className="px-4 py-3">
                          <input
                            className="field"
                            value={studentEditForm.name}
                            onChange={(event) => setStudentEditForm({ ...studentEditForm, name: event.target.value })}
                            form={`student-edit-${student.id}`}
                            required
                          />
                        </td>
                        <td className="px-4 py-3">
                          {selectedCourse?.has_groups ? (
                            <select
                              className="field"
                              value={studentEditForm.group_id}
                              onChange={(event) => setStudentEditForm({ ...studentEditForm, group_id: event.target.value })}
                              form={`student-edit-${student.id}`}
                            >
                              <option value="">Tanpa kelompok</option>
                              {courseGroups.map((group) => (
                                <option key={group.id} value={group.id}>
                                  {group.name}
                                </option>
                              ))}
                            </select>
                          ) : (
                            <span className="text-sm text-slate-500">-</span>
                          )}
                        </td>
                        <td className="px-4 py-3">
                          <form id={`student-edit-${student.id}`} className="flex gap-2" onSubmit={(event) => void updateStudent(event, student.id)}>
                            <button className="btn-primary" disabled={loading}>
                              <Save size={16} />
                              Simpan
                            </button>
                            <button className="btn-secondary" type="button" onClick={() => setEditingStudentId(null)}>
                              <X size={16} />
                              Batal
                            </button>
                          </form>
                        </td>
                      </>
                    ) : (
                      <>
                        <td className="whitespace-nowrap px-4 py-3 text-sm font-semibold">{student.student_number}</td>
                        <td className="px-4 py-3 text-sm">{student.name}</td>
                        <td className="px-4 py-3 text-sm text-slate-600">{courseGroups.find((group) => group.id === student.group_id)?.name ?? '-'}</td>
                        <td className="px-4 py-3">
                          <div className="flex gap-2">
                            <button
                              className="btn-secondary"
                              disabled={loading}
                              onClick={() => {
                                setEditingStudentId(student.id);
                                setStudentEditForm({
                                  student_number: student.student_number,
                                  name: student.name,
                                  course_id: student.course_id,
                                  group_id: student.group_id ?? '',
                                });
                              }}
                            >
                              <Edit2 size={16} />
                              Edit
                            </button>
                            <button className="btn-danger" disabled={loading} onClick={() => void deleteStudent(student.id)}>
                              <Trash2 size={16} />
                              Hapus
                            </button>
                          </div>
                        </td>
                      </>
                    )}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      </section>
    </div>
  );
}

function SyncBadge({ state, pendingCount }: { state: SyncState; pendingCount: number }) {
  const config = {
    offline: { label: 'Offline', className: 'bg-slate-100 text-slate-700', icon: <WifiOff size={16} /> },
    syncing: { label: 'Syncing', className: 'bg-blue-50 text-blue-700', icon: <Cloud size={16} /> },
    synced: { label: 'Synced', className: 'bg-emerald-50 text-emerald-700', icon: <Wifi size={16} /> },
    error: { label: 'Sync error', className: 'bg-red-50 text-red-700', icon: <CloudOff size={16} /> },
  }[state];

  return (
    <div className={`inline-flex items-center gap-2 rounded-md px-3 py-2 text-sm font-semibold ${config.className}`}>
      {config.icon}
      {config.label}
      {pendingCount > 0 ? <span className="rounded bg-white/80 px-1.5 py-0.5 text-xs">{pendingCount}</span> : null}
    </div>
  );
}

function TabButton({ active, icon, children, onClick }: { active: boolean; icon: ReactNode; children: ReactNode; onClick: () => void }) {
  return (
    <button
      className={`inline-flex items-center gap-2 border-b-2 px-3 py-3 text-sm font-semibold ${
        active ? 'border-teal-700 text-teal-800' : 'border-transparent text-slate-500 hover:text-slate-900'
      }`}
      onClick={onClick}
    >
      {icon}
      {children}
    </button>
  );
}

function TableHead({ children }: { children: ReactNode }) {
  return <th className="px-4 py-3 text-left text-xs font-bold uppercase tracking-wide text-slate-500">{children}</th>;
}

function FullScreenMessage({ title, body }: { title: string; body: string }) {
  return (
    <div className="flex min-h-screen items-center justify-center bg-slate-50 px-4">
      <div className="panel max-w-lg p-6 text-center">
        <h1 className="text-xl font-bold text-slate-900">{title}</h1>
        <p className="mt-2 text-sm text-slate-600">{body}</p>
      </div>
    </div>
  );
}

function studentName(students: Student[], studentId: string) {
  return students.find((student) => student.id === studentId)?.name ?? 'mahasiswa';
}

export default App;
