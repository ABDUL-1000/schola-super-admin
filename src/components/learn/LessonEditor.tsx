import React, { useCallback, useEffect, useRef, useState } from 'react';
import { toast } from 'sonner';
import { ArrowLeft, Eye, EyeOff, Save, Trash2, Upload } from 'lucide-react';
import { apiClient } from '@/lib/api';
import { Badge, Button, Card, Field, Input, Select, Textarea } from '@/components/ui';
import { STEP_INFO, StepForm, StepList, StepTypeSelect, blankStep, copyStep } from './steps';
import type { Step } from './steps';
import { StepPreview } from './StepPreview';
import { errMsg } from './LessonBuilderView';
import type { BuilderStatus } from './LessonBuilderView';

interface Lesson {
  id: string;
  title: string;
  summary: string | null;
  kind: 'LESSON' | 'STORY' | 'REVIEW';
  alwaysFree: boolean;
  minutes: number;
  unitId: string;
  steps: Step[];
  status: 'DRAFT' | 'PUBLISHED';
  version: number;
  publishedAt: string | null;
  hasChanges: boolean;
  course: { id: string; title: string; track: 'KIDS' | 'STUDENT'; world: string | null; guide: string | null };
  unit: { id: string; title: string };
}

type Draft = Pick<Lesson, 'title' | 'summary' | 'kind' | 'alwaysFree' | 'minutes' | 'steps'>;
const draftOf = (l: Lesson): Draft => ({ title: l.title, summary: l.summary, kind: l.kind, alwaysFree: l.alwaysFree, minutes: l.minutes, steps: l.steps });

/** Say a line: the server's computer voice when set up, otherwise this browser's own voice. */
function useHear() {
  const audio = useRef<HTMLAudioElement | null>(null);
  return useCallback(async (text: string) => {
    try {
      const r = await apiClient.post('/learning/voice-preview', { text });
      const url: string | null = r.data.data.url;
      if (url) {
        audio.current?.pause();
        audio.current = new Audio(url);
        await audio.current.play();
        return;
      }
    } catch (e) {
      toast.error(errMsg(e, "Couldn't make the voice. Using this browser's voice."));
    }
    if ('speechSynthesis' in window) {
      window.speechSynthesis.cancel();
      const u = new SpeechSynthesisUtterance(text);
      const voices = window.speechSynthesis.getVoices();
      u.voice = voices.find((v) => v.lang === 'en-NG') ?? voices.find((v) => v.lang.startsWith('en-GB')) ?? voices.find((v) => v.lang.startsWith('en')) ?? null;
      u.rate = 0.9;
      window.speechSynthesis.speak(u);
    }
  }, []);
}

export const LessonEditor: React.FC<{ lessonId: string; status: BuilderStatus; onBack: () => void }> = ({ lessonId, status, onBack }) => {
  const [lesson, setLesson] = useState<Lesson | null>(null);
  const [d, setD] = useState<Draft | null>(null);
  const [sel, setSel] = useState(0);
  const [busy, setBusy] = useState<'' | 'save' | 'publish' | 'down' | 'delete'>('');
  const [showAnswer, setShowAnswer] = useState(true);
  const hear = useHear();

  const load = useCallback(async () => {
    try {
      const r = await apiClient.get(`/learning/lessons/${lessonId}`);
      setLesson(r.data.data);
      setD(draftOf(r.data.data));
    } catch (e) {
      toast.error(errMsg(e, "Couldn't load the lesson."));
    }
  }, [lessonId]);
  useEffect(() => {
    void load();
  }, [load]);

  const dirty = !!lesson && !!d && JSON.stringify(draftOf(lesson)) !== JSON.stringify(d);

  // Warn before leaving the page with unsaved edits.
  useEffect(() => {
    if (!dirty) return;
    const warn = (e: BeforeUnloadEvent) => e.preventDefault();
    window.addEventListener('beforeunload', warn);
    return () => window.removeEventListener('beforeunload', warn);
  }, [dirty]);

  if (!lesson || !d) {
    return (
      <Card>
        <div className="h-64 animate-pulse rounded-lg bg-slate-100 dark:bg-slate-800" />
      </Card>
    );
  }

  const track = lesson.course.track;
  const steps = d.steps;
  const setSteps = (next: Step[]) => setD({ ...d, steps: next });

  const save = async (): Promise<boolean> => {
    if (!d.title.trim()) {
      toast.error('Give the lesson a title');
      return false;
    }
    setBusy('save');
    try {
      const r = await apiClient.put(`/learning/lessons/${lesson.id}`, d);
      setLesson(r.data.data);
      setD(draftOf(r.data.data));
      return true;
    } catch (e) {
      // e.g. "Step 3: pick the right answer": jump to that step.
      const msg = errMsg(e, "Couldn't save.");
      const m = /^Step (\d+)/.exec(msg);
      if (m) setSel(Number(m[1]) - 1);
      toast.error(msg);
      return false;
    } finally {
      setBusy('');
    }
  };

  const publish = async () => {
    if (dirty && !(await save())) return;
    setBusy('publish');
    try {
      const r = await apiClient.post(`/learning/lessons/${lesson.id}/publish`);
      const res = r.data.data;
      setLesson(res);
      setD(draftOf(res));
      if (!res.voiceReady) toast.success('Published. Devices will read it with their own voice (the computer voice isn’t set up yet).');
      else if (res.voiceFailed?.length) toast.warning(`Published, but ${res.voiceFailed.length} line(s) couldn't be voiced; devices will read those themselves.`);
      else toast.success(`Published. ${res.voiced} line(s) voiced.`);
    } catch (e) {
      toast.error(errMsg(e, "Couldn't publish."));
    } finally {
      setBusy('');
    }
  };

  const takeDown = async () => {
    if (!window.confirm('Take this lesson down? Learners stop seeing it; their stars are kept.')) return;
    setBusy('down');
    try {
      const r = await apiClient.post(`/learning/lessons/${lesson.id}/unpublish`);
      setLesson(r.data.data);
      toast.success('Taken down');
    } catch (e) {
      toast.error(errMsg(e, "Couldn't take it down."));
    } finally {
      setBusy('');
    }
  };

  const remove = async () => {
    if (!window.confirm(`Delete "${lesson.title}"? Learners' progress on it is deleted too.`)) return;
    setBusy('delete');
    try {
      await apiClient.delete(`/learning/lessons/${lesson.id}`);
      toast.success('Lesson deleted');
      onBack();
    } catch (e) {
      toast.error(errMsg(e, "Couldn't delete it."));
      setBusy('');
    }
  };

  const back = () => {
    if (dirty && !window.confirm('You have unsaved changes. Leave without saving?')) return;
    onBack();
  };

  const current = steps[Math.min(sel, steps.length - 1)];

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <Button variant="ghost" onClick={back}>
          <ArrowLeft className="size-4" /> {lesson.course.title}
        </Button>
        <div className="flex flex-wrap items-center gap-2">
          {lesson.status === 'PUBLISHED' ? (
            <Badge tone="success">Published v{lesson.version}</Badge>
          ) : (
            <Badge>{lesson.version ? 'Taken down' : 'Draft'}</Badge>
          )}
          {lesson.status === 'PUBLISHED' && (lesson.hasChanges || dirty) && <Badge tone="warning">Changes not published yet</Badge>}
          <Button variant="secondary" loading={busy === 'save'} disabled={!dirty || !!busy} onClick={() => void save().then((ok) => ok && toast.success('Draft saved'))}>
            <Save className="size-4" /> Save draft
          </Button>
          <Button variant="primary" loading={busy === 'publish'} disabled={!!busy} onClick={() => void publish()}>
            <Upload className="size-4" /> {lesson.status === 'PUBLISHED' ? 'Publish changes' : 'Publish'}
          </Button>
        </div>
      </div>

      {/* Lesson details */}
      <Card>
        <div className="grid gap-4 md:grid-cols-[2fr_1fr_1fr]">
          <Field label="Title">
            <Input value={d.title} onChange={(e) => setD({ ...d, title: e.target.value })} />
          </Field>
          <Field label="Type">
            <Select value={d.kind} onChange={(e) => setD({ ...d, kind: e.target.value as Draft['kind'] })}>
              <option value="LESSON">Lesson</option>
              <option value="STORY">Story</option>
              <option value="REVIEW">Review</option>
            </Select>
          </Field>
          <Field label="Minutes (about)">
            <Input type="number" min={1} max={60} value={d.minutes} onChange={(e) => setD({ ...d, minutes: Number(e.target.value) || 1 })} />
          </Field>
        </div>
        <div className="mt-4 grid gap-4 md:grid-cols-[2fr_1fr]">
          <Field label="What it teaches (optional)" hint="Shown to parents in reports.">
            <Textarea rows={2} value={d.summary ?? ''} onChange={(e) => setD({ ...d, summary: e.target.value })} />
          </Field>
          <label className="flex cursor-pointer items-start gap-2 pt-7 text-sm">
            <input type="checkbox" className="mt-0.5 size-4 accent-brand-600" checked={d.alwaysFree} onChange={(e) => setD({ ...d, alwaysFree: e.target.checked })} />
            <span>
              Always free
              <span className="block text-xs text-slate-500">Free even if it's not among the course's first free lessons.</span>
            </span>
          </label>
        </div>
      </Card>

      {/* Steps: list and preview on the left, the step's form on the right */}
      <div className="grid items-start gap-5 lg:grid-cols-[340px_1fr]">
        <div className="space-y-5 lg:sticky lg:top-4">
        <Card>
          <div className="mb-3 flex items-center justify-between">
            <h3 className="font-semibold">Steps ({steps.length})</h3>
          </div>
          <StepList
            steps={steps}
            selected={sel}
            onSelect={setSel}
            onMove={(from, to) => {
              const next = [...steps];
              const [x] = next.splice(from, 1);
              next.splice(to, 0, x);
              setSteps(next);
              setSel(to);
            }}
            onCopy={(i) => {
              setSteps([...steps.slice(0, i + 1), copyStep(steps[i]), ...steps.slice(i + 1)]);
              setSel(i + 1);
            }}
            onRemove={(i) => {
              if (!window.confirm(`Delete step ${i + 1}?`)) return;
              setSteps(steps.filter((_, j) => j !== i));
              setSel(Math.max(0, Math.min(sel, steps.length - 2)));
            }}
          />
          <div className="mt-3">
            <StepTypeSelect
              track={track}
              onPick={(t) => {
                setSteps([...steps, blankStep(t)]);
                setSel(steps.length);
              }}
            />
          </div>
        </Card>

        <div className="space-y-2">
          <div className="flex items-center justify-between">
            <h3 className="text-sm font-semibold">Preview</h3>
            <Button variant="ghost" size="sm" onClick={() => setShowAnswer((v) => !v)}>
              {showAnswer ? <EyeOff className="size-4" /> : <Eye className="size-4" />} {showAnswer ? 'Hide answer' : 'Show answer'}
            </Button>
          </div>
          <StepPreview step={current} track={track} showAnswer={showAnswer} />
          <p className="text-xs text-slate-500">{status.voiceReady ? `Voice: ${status.voice}` : 'Voice: each device’s own (computer voice not set up yet)'}</p>
        </div>
        </div>

        <Card>
          {current ? (
            <>
              <div className="mb-4">
                <h3 className="font-semibold">
                  Step {Math.min(sel, steps.length - 1) + 1}: {STEP_INFO[current.type].label}
                </h3>
                <p className="text-sm text-slate-500">{STEP_INFO[current.type].help}</p>
              </div>
              <StepForm step={current} onHear={(t) => void hear(t)} onChange={(s) => setSteps(steps.map((x) => (x.id === s.id ? s : x)))} />
            </>
          ) : (
            <p className="py-10 text-center text-sm text-slate-500">Add the first step with “+ Add a step…”.</p>
          )}
        </Card>
      </div>

      <div className="flex flex-wrap justify-end gap-2 border-t border-slate-200 pt-4 dark:border-slate-800">
        {lesson.status === 'PUBLISHED' && (
          <Button variant="secondary" loading={busy === 'down'} disabled={!!busy} onClick={() => void takeDown()}>
            <EyeOff className="size-4" /> Take down
          </Button>
        )}
        <Button variant="danger" loading={busy === 'delete'} disabled={!!busy} onClick={() => void remove()}>
          <Trash2 className="size-4" /> Delete lesson
        </Button>
      </div>
    </div>
  );
};
