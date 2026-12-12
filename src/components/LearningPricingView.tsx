import React, { useCallback, useEffect, useState } from 'react';
import { toast } from 'sonner';
import { Baby, BookOpen, GraduationCap, Percent } from 'lucide-react';
import { apiClient } from '@/lib/api';
import { Badge, Button, Card, Field, Input, MoneyInput, naira } from '@/components/ui';

/**
 * Schola Learn prices: what parents pay per child for Kids lessons (nursery & primary)
 * and for JSS–SS student lessons, the family discount, and which lessons stay free.
 * Saved in platform_settings ("learning_pricing"); the apps and websites read it.
 */

interface Track {
  enabled: boolean;
  monthly: number;
  term: number;
}
interface Pricing {
  kids: Track;
  students: Track;
  familyDiscountPercent: number;
  free: { kidsLessonsPerWorld: number; kidsStorybooks: number; studentLessonsPerSubject: number };
}

const errMsg = (e: any, fallback: string) => e?.response?.data?.message || e?.message || fallback;
const num = (v: string) => (v === '' ? 0 : Number(v));

/** Problems to fix before saving (the server checks the same rules). */
function problems(p: Pricing): string[] {
  const out: string[] = [];
  const price = (label: string, n: number) => {
    if (!Number.isFinite(n) || n < 0 || n > 100000) out.push(`${label} must be between ₦0 and ₦100,000.`);
  };
  price('Kids monthly price', p.kids.monthly);
  price('Kids per-term price', p.kids.term);
  price('Students monthly price', p.students.monthly);
  price('Students per-term price', p.students.term);
  if (!(p.familyDiscountPercent >= 0 && p.familyDiscountPercent <= 90)) out.push('Family discount must be between 0% and 90%.');
  for (const v of Object.values(p.free)) if (!Number.isInteger(v) || v < 0 || v > 50) out.push('Free lesson counts must be whole numbers from 0 to 50.');
  return [...new Set(out)];
}

export const LearningPricingView: React.FC = () => {
  const [saved, setSaved] = useState<Pricing | null>(null);
  const [p, setP] = useState<Pricing | null>(null);
  const [busy, setBusy] = useState(false);

  const load = useCallback(async () => {
    try {
      const r = await apiClient.get('/learning/pricing');
      setSaved(r.data.data);
      setP(r.data.data);
    } catch (e) {
      toast.error(errMsg(e, "Couldn't load learning prices."));
    }
  }, []);
  useEffect(() => {
    void load();
  }, [load]);

  if (!p || !saved) {
    return (
      <Card>
        <div className="h-64 animate-pulse rounded-lg bg-slate-100 dark:bg-slate-800" />
      </Card>
    );
  }

  const issues = problems(p);
  const changed = JSON.stringify(p) !== JSON.stringify(saved);

  const save = async () => {
    if (issues.length) {
      toast.error(issues[0]);
      return;
    }
    setBusy(true);
    try {
      const r = await apiClient.put('/learning/pricing', p);
      setSaved(r.data.data);
      setP(r.data.data);
      toast.success('Learning prices saved');
    } catch (e) {
      toast.error(errMsg(e, "Couldn't save."));
    } finally {
      setBusy(false);
    }
  };

  const setTrack = (key: 'kids' | 'students', t: Partial<Track>) => setP({ ...p, [key]: { ...p[key], ...t } });
  // Example: a parent paying monthly for 2 kids.
  const second = Math.round(p.kids.monthly * (1 - p.familyDiscountPercent / 100));

  return (
    <div className="space-y-6">
      <div className="grid gap-6 lg:grid-cols-2">
        <TrackCard
          icon={<Baby className="size-4" />}
          title="Kids (nursery & primary)"
          text="Kids mode in the parent app and on the parent website: letter sounds, reading, numbers and storybooks."
          track={p.kids}
          onChange={(t) => setTrack('kids', t)}
        />
        <TrackCard
          icon={<GraduationCap className="size-4" />}
          title="Students (JSS – SS)"
          text="Lessons, games and storybooks in the student app and on the student website. Parents pay for their children; the JSS–SS plan opens the lessons in the child's own student app."
          track={p.students}
          onChange={(t) => setTrack('students', t)}
        />
      </div>

      <div className="grid gap-6 lg:grid-cols-2">
        <Card>
          <h2 className="flex items-center gap-2 font-semibold">
            <Percent className="size-4" /> Family discount
          </h2>
          <p className="mt-1 text-sm text-slate-500">Off every child after the first, when a parent pays for more than one.</p>
          <div className="mt-4 max-w-[200px]">
            <Field label="Discount (%)" hint="0 to 90">
              <Input type="number" min={0} max={90} value={p.familyDiscountPercent} onChange={(e) => setP({ ...p, familyDiscountPercent: num(e.target.value) })} />
            </Field>
          </div>
          <p className="mt-3 text-sm text-slate-500">
            Example: 2 kids monthly = {naira(p.kids.monthly)} + {naira(second)} = <span className="font-semibold text-slate-900 dark:text-slate-100">{naira(p.kids.monthly + second)}</span>
          </p>
        </Card>

        <Card>
          <h2 className="flex items-center gap-2 font-semibold">
            <BookOpen className="size-4" /> Always free
          </h2>
          <p className="mt-1 text-sm text-slate-500">Anyone can use these without paying, so families can try before they buy.</p>
          <div className="mt-4 grid gap-3 sm:grid-cols-3">
            <Field label="Kids lessons per world" hint="e.g. first 5 of Sound Forest">
              <Input type="number" min={0} max={50} value={p.free.kidsLessonsPerWorld} onChange={(e) => setP({ ...p, free: { ...p.free, kidsLessonsPerWorld: num(e.target.value) } })} />
            </Field>
            <Field label="Kids storybooks">
              <Input type="number" min={0} max={50} value={p.free.kidsStorybooks} onChange={(e) => setP({ ...p, free: { ...p.free, kidsStorybooks: num(e.target.value) } })} />
            </Field>
            <Field label="Student lessons per subject">
              <Input type="number" min={0} max={50} value={p.free.studentLessonsPerSubject} onChange={(e) => setP({ ...p, free: { ...p.free, studentLessonsPerSubject: num(e.target.value) } })} />
            </Field>
          </div>
        </Card>
      </div>

      {issues.length > 0 && (
        <div className="rounded-lg border border-red-200 bg-red-50 p-3 text-sm text-red-700 dark:border-red-900 dark:bg-red-950/40 dark:text-red-300">
          {issues.map((i) => (
            <div key={i}>{i}</div>
          ))}
        </div>
      )}

      <div className="flex flex-wrap items-center justify-end gap-3">
        {changed && <span className="text-sm text-slate-500">You have unsaved changes.</span>}
        <Button variant="secondary" disabled={!changed || busy} onClick={() => setP(saved)}>
          Undo changes
        </Button>
        <Button variant="primary" loading={busy} disabled={!changed} onClick={() => void save()}>
          Save prices
        </Button>
      </div>
    </div>
  );
};

const TrackCard: React.FC<{ icon: React.ReactNode; title: string; text: string; track: Track; onChange: (t: Partial<Track>) => void }> = ({ icon, title, text, track, onChange }) => (
  <Card>
    <div className="flex items-start justify-between gap-3">
      <h2 className="flex items-center gap-2 font-semibold">
        {icon} {title}
      </h2>
      {track.enabled ? <Badge tone="success">On sale</Badge> : <Badge tone="warning">Free lessons only</Badge>}
    </div>
    <p className="mt-1 text-sm text-slate-500">{text}</p>
    <div className="mt-4 grid grid-cols-2 gap-3">
      <Field label="Per month (per child)">
        <MoneyInput max={100000} value={track.monthly} onChange={(e) => onChange({ monthly: num(e.target.value) })} />
      </Field>
      <Field label="Per term (per child)" hint={track.monthly > 0 && track.term > 0 ? `Saves ${naira(Math.max(0, track.monthly * 3 - track.term))} vs 3 months` : undefined}>
        <MoneyInput max={100000} value={track.term} onChange={(e) => onChange({ term: num(e.target.value) })} />
      </Field>
    </div>
    <label className="mt-4 flex cursor-pointer items-center gap-2 text-sm">
      <input type="checkbox" className="size-4 accent-brand-600" checked={track.enabled} onChange={(e) => onChange({ enabled: e.target.checked })} />
      Selling is on (when off, only the free lessons can be used)
    </label>
  </Card>
);
