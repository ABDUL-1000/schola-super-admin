import React, { useCallback, useEffect, useState } from 'react';
import { toast } from 'sonner';
import { ArrowDown, ArrowLeft, ArrowUp, BookOpen, Eye, EyeOff, FolderPlus, Mic, Plus, Sparkles, Trash2 } from 'lucide-react';
import { apiClient } from '@/lib/api';
import { Badge, Button, Card, EmptyState, Field, Input, Modal, Segmented, Select, Textarea, cx, shortDate } from '@/components/ui';
import { LessonEditor } from './LessonEditor';

/**
 * Lesson builder: Kids worlds and student subjects (courses) → units → lessons.
 * Learners see a lesson only once it's published; later edits wait for the next publish.
 */

export type Track = 'KIDS' | 'STUDENT';
export interface BuilderStatus {
  voiceReady: boolean;
  voice: string;
  worlds: string[];
  guides: string[];
  levels: string[];
}
interface CourseRow {
  id: string;
  track: Track;
  key: string;
  title: string;
  world: string | null;
  guide: string | null;
  level: string | null;
  subject: string | null;
  status: 'DRAFT' | 'PUBLISHED';
  lessonCount: number;
  unitCount: number;
  publishedLessons: number;
  updatedAt: string;
}
interface LessonRow {
  id: string;
  unitId: string;
  title: string;
  kind: 'LESSON' | 'STORY' | 'REVIEW';
  alwaysFree: boolean;
  minutes: number;
  status: 'DRAFT' | 'PUBLISHED';
  version: number;
  updatedAt: string;
}
interface CourseDetail extends Omit<CourseRow, 'lessonCount' | 'unitCount' | 'publishedLessons'> {
  description: string | null;
  sortOrder: number;
  units: { id: string; title: string; sortOrder: number; lessons: LessonRow[] }[];
}

export const errMsg = (e: any, fallback: string) => e?.response?.data?.message || e?.message || fallback;

export const WORLD_NAMES: Record<string, string> = { sounds: 'Sound Forest', numbers: 'Number Island', words: 'Word Town', stories: 'Story River' };
export const GUIDE_NAMES: Record<string, string> = { tobi: 'Tobi the tortoise', kiki: 'Kiki the monkey', ada: 'Ada the owl' };
const KIND_LABEL = { LESSON: 'Lesson', STORY: 'Story', REVIEW: 'Review' } as const;

export const LessonBuilderView: React.FC = () => {
  const [status, setStatus] = useState<BuilderStatus | null>(null);
  const [track, setTrack] = useState<Track>('KIDS');
  const [courses, setCourses] = useState<CourseRow[] | null>(null);
  const [courseId, setCourseId] = useState<string | null>(null);
  const [lessonId, setLessonId] = useState<string | null>(null);
  const [creating, setCreating] = useState(false);

  const loadCourses = useCallback(async () => {
    try {
      const [s, c] = await Promise.all([apiClient.get('/learning/status'), apiClient.get('/learning/courses')]);
      setStatus(s.data.data);
      setCourses(c.data.data);
    } catch (e) {
      toast.error(errMsg(e, "Couldn't load the lesson builder."));
    }
  }, []);
  useEffect(() => {
    void loadCourses();
  }, [loadCourses]);

  if (lessonId && status) {
    return (
      <LessonEditor
        lessonId={lessonId}
        status={status}
        onBack={() => {
          setLessonId(null);
          void loadCourses();
        }}
      />
    );
  }
  if (courseId && status) {
    return (
      <CourseView
        courseId={courseId}
        status={status}
        onBack={() => {
          setCourseId(null);
          void loadCourses();
        }}
        onOpenLesson={setLessonId}
      />
    );
  }

  const list = (courses ?? []).filter((c) => c.track === track);
  return (
    <div className="space-y-5">
      {status && !status.voiceReady && (
        <div className="flex items-start gap-3 rounded-lg border border-amber-200 bg-amber-50 p-3 text-sm text-amber-800 dark:border-amber-900 dark:bg-amber-950/40 dark:text-amber-200">
          <Mic className="mt-0.5 size-4 shrink-0" />
          <span>
            The computer voice isn't set up on the server yet, so lessons are read by each device's own voice. To use the Nigerian-English voice, add <code>AZURE_SPEECH_KEY</code> and <code>AZURE_SPEECH_REGION</code> to the
            server's settings, then publish lessons again.
          </span>
        </div>
      )}
      {track === 'KIDS' && <StarterCard onChanged={() => void loadCourses()} />}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <Segmented
          value={track}
          onChange={setTrack}
          options={[
            { value: 'KIDS', label: 'Kids (nursery & primary)', count: courses?.filter((c) => c.track === 'KIDS').length },
            { value: 'STUDENT', label: 'Students (JSS – SS)', count: courses?.filter((c) => c.track === 'STUDENT').length },
          ]}
        />
        <Button variant="primary" onClick={() => setCreating(true)} disabled={!status}>
          <Plus className="size-4" /> New {track === 'KIDS' ? 'course' : 'subject'}
        </Button>
      </div>

      {!courses ? (
        <Card>
          <div className="h-40 animate-pulse rounded-lg bg-slate-100 dark:bg-slate-800" />
        </Card>
      ) : !list.length ? (
        <Card>
          <EmptyState
            icon={<BookOpen className="size-6" />}
            title={track === 'KIDS' ? 'No Kids courses yet' : 'No student subjects yet'}
            text={track === 'KIDS' ? 'Start with a course in Sound Forest, e.g. "First sounds: s a t i p n".' : 'Start with a subject at a class level, e.g. JSS 1 Mathematics.'}
            action={
              <Button variant="primary" onClick={() => setCreating(true)}>
                <Plus className="size-4" /> New {track === 'KIDS' ? 'course' : 'subject'}
              </Button>
            }
          />
        </Card>
      ) : (
        <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
          {list.map((c) => (
            <button key={c.id} type="button" onClick={() => setCourseId(c.id)} className="text-left">
              <Card className="h-full transition-colors hover:border-brand-300">
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <div className="text-xs font-medium text-slate-500">{c.track === 'KIDS' ? `${WORLD_NAMES[c.world ?? ''] ?? c.world} · ${GUIDE_NAMES[c.guide ?? '']?.split(' ')[0] ?? 'No guide'}` : `${c.level} · ${c.subject}`}</div>
                    <div className="mt-0.5 font-semibold text-slate-900 dark:text-white">{c.title}</div>
                  </div>
                  {c.status === 'PUBLISHED' ? <Badge tone="success">Live</Badge> : <Badge>Draft</Badge>}
                </div>
                <div className="mt-3 text-sm text-slate-500">
                  {c.publishedLessons} of {c.lessonCount} lessons published · {c.unitCount} unit{c.unitCount === 1 ? '' : 's'}
                </div>
              </Card>
            </button>
          ))}
        </div>
      )}

      {creating && status && (
        <NewCourseModal
          track={track}
          status={status}
          onClose={() => setCreating(false)}
          onCreated={(id) => {
            setCreating(false);
            setCourseId(id);
          }}
        />
      )}
    </div>
  );
};

// ── Starter lessons ─────────────────────────────────────────
interface StarterStatus {
  voiceReady: boolean;
  courses: { key: string; title: string; world: string; lessons: number; published: number }[];
  job: { running: boolean; total: number; done: number; added: number; voiced: number; unchanged: number; current: string | null; finishedAt: string | null; errors: string[] };
}

/**
 * The ready-made first lessons (phonics, A–Z, numbers 1–20, reading words, 4 storybooks).
 * Adding them is safe to repeat: only missing lessons are added, edited ones are left alone,
 * and once the voice is set up, pressing it again gives the starter lessons the computer voice.
 */
const StarterCard: React.FC<{ onChanged: () => void }> = ({ onChanged }) => {
  const [st, setSt] = useState<StarterStatus | null>(null);
  const [busy, setBusy] = useState(false);

  const load = useCallback(async () => {
    try {
      const r = await apiClient.get('/learning/starter');
      setSt(r.data.data);
      return r.data.data as StarterStatus;
    } catch {
      return null;
    }
  }, []);
  useEffect(() => {
    void load();
  }, [load]);

  // While it runs, check progress every 2 seconds; refresh the course list when done.
  const running = !!st?.job.running;
  useEffect(() => {
    if (!running) return;
    const t = setInterval(() => {
      void load().then((s) => {
        if (s && !s.job.running) {
          onChanged();
          if (s.job.errors.length) toast.error(`Done, with ${s.job.errors.length} problem${s.job.errors.length === 1 ? '' : 's'}.`);
          else toast.success(`Starter lessons: ${s.job.added} added${s.job.voiced ? `, ${s.job.voiced} given the voice` : ''}.`);
        }
      });
    }, 2000);
    return () => clearInterval(t);
  }, [running, load, onChanged]);

  if (!st) return null;
  const total = st.courses.reduce((n, c) => n + c.lessons, 0);
  const have = st.courses.reduce((n, c) => n + Math.min(c.published, c.lessons), 0);
  const all = have >= total;

  const start = async () => {
    setBusy(true);
    try {
      await apiClient.post('/learning/starter');
      await load();
    } catch (e) {
      toast.error(errMsg(e, "Couldn't start."));
    } finally {
      setBusy(false);
    }
  };

  return (
    <Card>
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0 flex-1">
          <h2 className="flex items-center gap-2 font-semibold">
            <Sparkles className="size-4" /> Starter lessons
          </h2>
          <p className="mt-1 text-sm text-slate-500">
            Ready-made first lessons: letter sounds (s a t p to b f l), A to Z, numbers 1 to 20, reading words and 4 storybooks. They appear as normal courses you can edit.
          </p>
          <div className="mt-2 flex flex-wrap gap-2">
            {st.courses.map((c) => (
              <Badge key={c.key} tone={c.published >= c.lessons ? 'success' : c.published ? 'warning' : 'neutral'}>
                {c.title}: {Math.min(c.published, c.lessons)}/{c.lessons}
              </Badge>
            ))}
          </div>
        </div>
        <Button variant={all ? 'secondary' : 'primary'} loading={busy} disabled={running} onClick={() => void start()}>
          {running ? 'Adding…' : all ? (st.voiceReady ? 'Check & add voice' : 'Check for missing') : have ? 'Add the missing lessons' : 'Add starter lessons'}
        </Button>
      </div>
      {running && (
        <div className="mt-3">
          <div className="h-2 overflow-hidden rounded-full bg-slate-100 dark:bg-slate-800">
            <div className="h-full rounded-full bg-brand-600 transition-all" style={{ width: `${st.job.total ? Math.round((st.job.done / st.job.total) * 100) : 0}%` }} />
          </div>
          <p className="mt-1 text-xs text-slate-500">
            {st.job.done} of {st.job.total}
            {st.job.current ? ` · ${st.job.current}` : ''}
            {st.voiceReady ? ' · making the computer voice can take a few minutes' : ''}
          </p>
        </div>
      )}
      {!running && st.job.errors.length > 0 && (
        <div className="mt-3 rounded-lg border border-red-200 bg-red-50 p-2 text-xs text-red-700 dark:border-red-900 dark:bg-red-950/40 dark:text-red-300">
          {st.job.errors.map((e) => (
            <div key={e}>{e}</div>
          ))}
        </div>
      )}
    </Card>
  );
};

const NewCourseModal: React.FC<{ track: Track; status: BuilderStatus; onClose: () => void; onCreated: (id: string) => void }> = ({ track, status, onClose, onCreated }) => {
  const [f, setF] = useState({ title: '', description: '', world: 'sounds', guide: 'tobi', level: 'JSS1', subject: '' });
  const [busy, setBusy] = useState(false);
  const [tried, setTried] = useState(false);
  const errors = {
    title: !f.title.trim() ? 'Give it a title' : '',
    subject: track === 'STUDENT' && !f.subject.trim() ? 'Enter the subject' : '',
  };
  const save = async () => {
    setTried(true);
    if (errors.title || errors.subject) return;
    setBusy(true);
    try {
      const body = track === 'KIDS' ? { track, title: f.title, description: f.description, world: f.world, guide: f.guide } : { track, title: f.title, description: f.description, level: f.level, subject: f.subject };
      const r = await apiClient.post('/learning/courses', body);
      toast.success('Created');
      onCreated(r.data.data.id);
    } catch (e) {
      toast.error(errMsg(e, "Couldn't create it."));
    } finally {
      setBusy(false);
    }
  };
  return (
    <Modal
      open
      onClose={onClose}
      busy={busy}
      title={track === 'KIDS' ? 'New Kids course' : 'New student subject'}
      footer={
        <>
          <Button variant="secondary" onClick={onClose} disabled={busy}>
            Cancel
          </Button>
          <Button variant="primary" loading={busy} onClick={() => void save()}>
            Create
          </Button>
        </>
      }
    >
      <div className="space-y-4">
        {track === 'KIDS' ? (
          <div className="grid gap-4 sm:grid-cols-2">
            <Field label="World on the map">
              <Select value={f.world} onChange={(e) => setF({ ...f, world: e.target.value })}>
                {status.worlds.map((w) => (
                  <option key={w} value={w}>
                    {WORLD_NAMES[w] ?? w}
                  </option>
                ))}
              </Select>
            </Field>
            <Field label="Guide">
              <Select value={f.guide} onChange={(e) => setF({ ...f, guide: e.target.value })}>
                {status.guides.map((g) => (
                  <option key={g} value={g}>
                    {GUIDE_NAMES[g] ?? g}
                  </option>
                ))}
              </Select>
            </Field>
          </div>
        ) : (
          <div className="grid gap-4 sm:grid-cols-2">
            <Field label="Class level">
              <Select value={f.level} onChange={(e) => setF({ ...f, level: e.target.value })}>
                {status.levels.map((l) => (
                  <option key={l} value={l}>
                    {l.replace(/(\D+)(\d)/, '$1 $2')}
                  </option>
                ))}
              </Select>
            </Field>
            <Field label="Subject" hint={tried && errors.subject ? <span className="text-red-600">{errors.subject}</span> : 'e.g. Mathematics, Civic Education'}>
              <Input value={f.subject} onChange={(e) => setF({ ...f, subject: e.target.value })} />
            </Field>
          </div>
        )}
        <Field label="Title" hint={tried && errors.title ? <span className="text-red-600">{errors.title}</span> : track === 'KIDS' ? 'e.g. First sounds: s a t i p n' : 'e.g. JSS 1 Mathematics'}>
          <Input value={f.title} onChange={(e) => setF({ ...f, title: e.target.value })} />
        </Field>
        <Field label="Description (optional)" hint="Shown to parents.">
          <Textarea rows={2} value={f.description} onChange={(e) => setF({ ...f, description: e.target.value })} />
        </Field>
      </div>
    </Modal>
  );
};

/** One course: its units and lessons. */
const CourseView: React.FC<{ courseId: string; status: BuilderStatus; onBack: () => void; onOpenLesson: (id: string) => void }> = ({ courseId, status, onBack, onOpenLesson }) => {
  const [c, setC] = useState<CourseDetail | null>(null);
  const [editing, setEditing] = useState(false);
  const [adding, setAdding] = useState<{ unitId: string } | 'unit' | null>(null);

  const load = useCallback(async () => {
    try {
      const r = await apiClient.get(`/learning/courses/${courseId}`);
      setC(r.data.data);
    } catch (e) {
      toast.error(errMsg(e, "Couldn't load the course."));
    }
  }, [courseId]);
  useEffect(() => {
    void load();
  }, [load]);

  if (!c) {
    return (
      <Card>
        <div className="h-40 animate-pulse rounded-lg bg-slate-100 dark:bg-slate-800" />
      </Card>
    );
  }

  const act = async (f: () => Promise<unknown>, done: string) => {
    try {
      await f();
      toast.success(done);
      void load();
    } catch (e) {
      toast.error(errMsg(e, 'Something went wrong.'));
    }
  };
  const moveUnit = (i: number, to: number) => {
    const ids = c.units.map((u) => u.id);
    const [x] = ids.splice(i, 1);
    ids.splice(to, 0, x);
    void act(() => apiClient.post('/learning/units/reorder', { ids }), 'Order saved');
  };
  const moveLesson = (lessons: LessonRow[], i: number, to: number) => {
    const ids = lessons.map((l) => l.id);
    const [x] = ids.splice(i, 1);
    ids.splice(to, 0, x);
    void act(() => apiClient.post('/learning/lessons/reorder', { ids }), 'Order saved');
  };
  const total = c.units.reduce((t, u) => t + u.lessons.length, 0);

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <Button variant="ghost" onClick={onBack}>
          <ArrowLeft className="size-4" /> All courses
        </Button>
        <div className="flex gap-2">
          <Button variant="secondary" onClick={() => setEditing(true)}>
            Edit details
          </Button>
          <Button
            variant="danger"
            onClick={() => {
              if (window.confirm(`Delete "${c.title}" and all ${total} of its lessons? Learners' progress on them is deleted too.`)) {
                void act(() => apiClient.delete(`/learning/courses/${c.id}`), 'Course deleted').then(onBack);
              }
            }}
          >
            <Trash2 className="size-4" /> Delete
          </Button>
        </div>
      </div>

      <Card>
        <div className="flex items-start justify-between gap-3">
          <div>
            <div className="text-xs font-medium text-slate-500">{c.track === 'KIDS' ? `${WORLD_NAMES[c.world ?? ''] ?? c.world} · ${GUIDE_NAMES[c.guide ?? ''] ?? 'No guide'}` : `${c.level} · ${c.subject}`}</div>
            <h2 className="text-lg font-semibold">{c.title}</h2>
            {c.description && <p className="mt-1 text-sm text-slate-500">{c.description}</p>}
          </div>
          {c.status === 'PUBLISHED' ? <Badge tone="success">Live</Badge> : <Badge>Draft: goes live with its first published lesson</Badge>}
        </div>
      </Card>

      {c.units.map((u, ui) => (
        <Card key={u.id} padded={false}>
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 px-5 py-3 dark:border-slate-800">
            <h3 className="font-semibold">{u.title}</h3>
            <div className="flex items-center gap-1">
              <IconBtn label="Move unit up" disabled={ui === 0} onClick={() => moveUnit(ui, ui - 1)}>
                <ArrowUp className="size-4" />
              </IconBtn>
              <IconBtn label="Move unit down" disabled={ui === c.units.length - 1} onClick={() => moveUnit(ui, ui + 1)}>
                <ArrowDown className="size-4" />
              </IconBtn>
              <Button
                variant="ghost"
                size="sm"
                onClick={() => {
                  const title = window.prompt('Unit name', u.title)?.trim();
                  if (title && title !== u.title) void act(() => apiClient.patch(`/learning/units/${u.id}`, { title }), 'Unit renamed');
                }}
              >
                Rename
              </Button>
              <Button
                variant="ghost"
                size="sm"
                disabled={u.lessons.length > 0}
                title={u.lessons.length ? 'Move or delete its lessons first' : undefined}
                onClick={() => window.confirm(`Delete the unit "${u.title}"?`) && void act(() => apiClient.delete(`/learning/units/${u.id}`), 'Unit deleted')}
              >
                Delete
              </Button>
              <Button variant="secondary" size="sm" onClick={() => setAdding({ unitId: u.id })}>
                <Plus className="size-4" /> Lesson
              </Button>
            </div>
          </div>
          {!u.lessons.length ? (
            <p className="px-5 py-4 text-sm text-slate-500">No lessons in this unit yet.</p>
          ) : (
            <ul className="divide-y divide-slate-100 dark:divide-slate-800">
              {u.lessons.map((l, li) => (
                <li key={l.id} className="flex flex-wrap items-center gap-3 px-5 py-3">
                  <span className="w-6 text-xs font-semibold text-slate-400 tabular">{li + 1}</span>
                  <button type="button" className="min-w-0 flex-1 text-left" onClick={() => onOpenLesson(l.id)}>
                    <div className="font-medium text-slate-900 hover:text-brand-600 dark:text-white">{l.title}</div>
                    <div className="text-xs text-slate-500">
                      {KIND_LABEL[l.kind]} · {l.minutes} min{l.alwaysFree ? ' · always free' : ''} · edited {shortDate(l.updatedAt)}
                    </div>
                  </button>
                  {l.status === 'PUBLISHED' ? <Badge tone="success">Published v{l.version}</Badge> : <Badge>{l.version ? 'Taken down' : 'Draft'}</Badge>}
                  <div className="flex gap-1">
                    <IconBtn label="Move up" disabled={li === 0} onClick={() => moveLesson(u.lessons, li, li - 1)}>
                      <ArrowUp className="size-4" />
                    </IconBtn>
                    <IconBtn label="Move down" disabled={li === u.lessons.length - 1} onClick={() => moveLesson(u.lessons, li, li + 1)}>
                      <ArrowDown className="size-4" />
                    </IconBtn>
                    <IconBtn
                      label={l.status === 'PUBLISHED' ? 'Take down' : 'Publish'}
                      onClick={() => void act(() => apiClient.post(`/learning/lessons/${l.id}/${l.status === 'PUBLISHED' ? 'unpublish' : 'publish'}`), l.status === 'PUBLISHED' ? 'Taken down' : 'Published')}
                    >
                      {l.status === 'PUBLISHED' ? <EyeOff className="size-4" /> : <Eye className="size-4" />}
                    </IconBtn>
                  </div>
                </li>
              ))}
            </ul>
          )}
        </Card>
      ))}

      <Button variant="secondary" onClick={() => setAdding('unit')}>
        <FolderPlus className="size-4" /> Add a unit
      </Button>
      <p className="text-xs text-slate-500">
        Lessons are learned in this order. {c.track === 'KIDS' ? 'Kids finish one lesson to open the next.' : 'Students can open any lesson.'} The first lessons of each course are free (set on the Learning prices page).
      </p>

      {editing && <EditCourseModal course={c} status={status} onClose={() => setEditing(false)} onSaved={() => void load()} />}
      {adding && (
        <NameModal
          title={adding === 'unit' ? 'New unit' : 'New lesson'}
          label={adding === 'unit' ? 'Unit name' : 'Lesson title'}
          placeholder={adding === 'unit' ? 'e.g. Unit 2: c k e h r' : 'e.g. The sound s'}
          withKind={adding !== 'unit'}
          onClose={() => setAdding(null)}
          onSave={async (title, kind) => {
            if (adding === 'unit') {
              await apiClient.post(`/learning/courses/${c.id}/units`, { title });
              toast.success('Unit added');
              void load();
            } else {
              const r = await apiClient.post(`/learning/units/${adding.unitId}/lessons`, { title, kind });
              toast.success('Lesson added');
              onOpenLesson(r.data.data.id);
            }
            setAdding(null);
          }}
        />
      )}
    </div>
  );
};

const IconBtn: React.FC<{ label: string; onClick: () => void; disabled?: boolean; children: React.ReactNode }> = ({ label, onClick, disabled, children }) => (
  <button type="button" title={label} aria-label={label} disabled={disabled} onClick={onClick} className={cx('rounded-md p-1.5 text-slate-500 hover:bg-slate-100 disabled:opacity-30 dark:hover:bg-slate-800')}>
    {children}
  </button>
);

const NameModal: React.FC<{ title: string; label: string; placeholder: string; withKind?: boolean; onClose: () => void; onSave: (name: string, kind: string) => Promise<void> }> = ({ title, label, placeholder, withKind, onClose, onSave }) => {
  const [name, setName] = useState('');
  const [kind, setKind] = useState('LESSON');
  const [busy, setBusy] = useState(false);
  const [tried, setTried] = useState(false);
  const save = async () => {
    setTried(true);
    if (!name.trim()) return;
    setBusy(true);
    try {
      await onSave(name.trim(), kind);
    } catch (e) {
      toast.error(errMsg(e, "Couldn't save."));
    } finally {
      setBusy(false);
    }
  };
  return (
    <Modal
      open
      size="sm"
      onClose={onClose}
      busy={busy}
      title={title}
      footer={
        <>
          <Button variant="secondary" onClick={onClose} disabled={busy}>
            Cancel
          </Button>
          <Button variant="primary" loading={busy} onClick={() => void save()}>
            Add
          </Button>
        </>
      }
    >
      <div className="space-y-4">
        <Field label={label} hint={tried && !name.trim() ? <span className="text-red-600">Enter a name</span> : undefined}>
          <Input autoFocus value={name} placeholder={placeholder} onChange={(e) => setName(e.target.value)} onKeyDown={(e) => e.key === 'Enter' && void save()} />
        </Field>
        {withKind && (
          <Field label="Type">
            <Select value={kind} onChange={(e) => setKind(e.target.value)}>
              <option value="LESSON">Lesson</option>
              <option value="STORY">Story (storybook)</option>
              <option value="REVIEW">Review (practice what came before)</option>
            </Select>
          </Field>
        )}
      </div>
    </Modal>
  );
};

const EditCourseModal: React.FC<{ course: CourseDetail; status: BuilderStatus; onClose: () => void; onSaved: () => void }> = ({ course, status, onClose, onSaved }) => {
  const [f, setF] = useState({ title: course.title, description: course.description ?? '', world: course.world ?? 'sounds', guide: course.guide ?? 'tobi', level: course.level ?? 'JSS1', subject: course.subject ?? '', sortOrder: course.sortOrder });
  const [busy, setBusy] = useState(false);
  const save = async () => {
    if (!f.title.trim()) return toast.error('Give it a title');
    setBusy(true);
    try {
      const body = course.track === 'KIDS' ? { title: f.title, description: f.description, world: f.world, guide: f.guide, sortOrder: f.sortOrder } : { title: f.title, description: f.description, level: f.level, subject: f.subject, sortOrder: f.sortOrder };
      await apiClient.patch(`/learning/courses/${course.id}`, body);
      toast.success('Saved');
      onSaved();
      onClose();
    } catch (e) {
      toast.error(errMsg(e, "Couldn't save."));
    } finally {
      setBusy(false);
    }
  };
  return (
    <Modal
      open
      onClose={onClose}
      busy={busy}
      title="Course details"
      footer={
        <>
          <Button variant="secondary" onClick={onClose} disabled={busy}>
            Cancel
          </Button>
          <Button variant="primary" loading={busy} onClick={() => void save()}>
            Save
          </Button>
        </>
      }
    >
      <div className="space-y-4">
        <Field label="Title">
          <Input value={f.title} onChange={(e) => setF({ ...f, title: e.target.value })} />
        </Field>
        <Field label="Description (optional)">
          <Textarea rows={2} value={f.description} onChange={(e) => setF({ ...f, description: e.target.value })} />
        </Field>
        {course.track === 'KIDS' ? (
          <div className="grid gap-4 sm:grid-cols-2">
            <Field label="World">
              <Select value={f.world} onChange={(e) => setF({ ...f, world: e.target.value })}>
                {status.worlds.map((w) => (
                  <option key={w} value={w}>
                    {WORLD_NAMES[w] ?? w}
                  </option>
                ))}
              </Select>
            </Field>
            <Field label="Guide">
              <Select value={f.guide} onChange={(e) => setF({ ...f, guide: e.target.value })}>
                {status.guides.map((g) => (
                  <option key={g} value={g}>
                    {GUIDE_NAMES[g] ?? g}
                  </option>
                ))}
              </Select>
            </Field>
          </div>
        ) : (
          <div className="grid gap-4 sm:grid-cols-2">
            <Field label="Class level">
              <Select value={f.level} onChange={(e) => setF({ ...f, level: e.target.value })}>
                {status.levels.map((l) => (
                  <option key={l} value={l}>
                    {l}
                  </option>
                ))}
              </Select>
            </Field>
            <Field label="Subject">
              <Input value={f.subject} onChange={(e) => setF({ ...f, subject: e.target.value })} />
            </Field>
          </div>
        )}
        <Field label="Position" hint="Lower numbers show first on the map / subject list.">
          <Input type="number" className="w-28" value={f.sortOrder} onChange={(e) => setF({ ...f, sortOrder: Number(e.target.value) || 0 })} />
        </Field>
      </div>
    </Modal>
  );
};
