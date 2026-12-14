import React, { useEffect, useState } from 'react';
import { toast } from 'sonner';
import { Check, Pencil, Plus } from 'lucide-react';
import { plansApi, type ModuleInfo, type SubscriptionPlan } from '@/lib/api';
import { Badge, Button, Card, Field, Input, Modal, MoneyInput, Textarea, naira } from '@/components/ui';

/**
 * The plans schools choose from: price per student per term, the most students a
 * school pays for, limits, and which modules each plan includes.
 */

const errMsg = (e: any, fallback: string) => e?.response?.data?.message || fallback;
const limitText = (n: number | null, word: string) => (n === null ? `Unlimited ${word}` : n === 0 ? `No ${word}` : `Up to ${n} ${word}`);

export const PlansView: React.FC = () => {
  const [plans, setPlans] = useState<SubscriptionPlan[]>([]);
  const [modules, setModules] = useState<ModuleInfo[]>([]);
  const [loading, setLoading] = useState(true);
  const [editing, setEditing] = useState<Partial<SubscriptionPlan> | null>(null);

  const load = async () => {
    try {
      const r = await plansApi.list();
      setPlans(r.plans);
      setModules(r.modules);
    } catch (e) {
      toast.error(errMsg(e, "Couldn't load plans"));
    } finally {
      setLoading(false);
    }
  };
  useEffect(() => {
    void load();
  }, []);

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h2 className="text-sm font-semibold text-slate-900 dark:text-white">Plans</h2>
          <p className="mt-0.5 max-w-2xl text-sm text-slate-500 dark:text-slate-400">
            Schools see the public plans after setup and pay for the one they pick. Changes to modules and limits apply at once; price changes apply
            from each school's next payment. Every plan includes students, staff, classes, attendance, scores, fees and the parent app.
          </p>
        </div>
        <Button variant="primary" onClick={() => setEditing({ name: '', modules: [], isPublic: true, isActive: true, pricePerStudent: 0, billedStudentCap: 400, minimumStudents: 50, maxBranches: null, sortOrder: plans.length })}>
          <Plus className="size-4" /> New plan
        </Button>
      </div>

      {loading ? (
        <p className="text-sm text-slate-500">Loading…</p>
      ) : (
        <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-4">
          {plans.map((p) => (
            <Card key={p.id} className={p.isActive ? '' : 'opacity-60'}>
              <div className="flex items-start justify-between gap-2">
                <div>
                  <div className="flex items-center gap-2">
                    <h3 className="font-semibold text-slate-900 dark:text-white">{p.name}</h3>
                    {!p.isPublic && <Badge tone="warning">Hidden</Badge>}
                    {!p.isActive && <Badge tone="danger">Off</Badge>}
                  </div>
                  {p.tagline && <p className="mt-0.5 text-xs text-slate-500">{p.tagline}</p>}
                </div>
                <Button variant="ghost" size="sm" onClick={() => setEditing(p)} aria-label={`Edit ${p.name}`}>
                  <Pencil className="size-4" />
                </Button>
              </div>
              <p className="mt-3 text-2xl font-semibold tabular text-slate-900 dark:text-white">
                {p.key === 'free' ? 'Free' : naira(p.pricePerStudent)}
                {p.key !== 'free' && <span className="text-sm font-normal text-slate-500"> / student / term</span>}
              </p>
              {p.key !== 'free' && (
                <p className="text-xs text-slate-500">
                  {p.billedStudentCap ? `Never more than ${p.billedStudentCap} students (${naira(p.billedStudentCap * p.pricePerStudent)} a term)` : 'No cap'}
                  {p.minimumStudents ? ` · at least ${p.minimumStudents}` : ''}
                </p>
              )}
              <p className="mt-2 text-xs text-slate-500">
                {[limitText(p.maxStudents, 'students'), limitText(p.maxStaff, 'staff'), limitText(p.maxBranches, 'branches')].join(' · ')}
              </p>
              <ul className="mt-3 space-y-1 text-sm">
                {modules.map((m) => (
                  <li key={m.key} className={p.modules.includes(m.key) ? 'flex items-center gap-1.5 text-slate-800 dark:text-slate-200' : 'flex items-center gap-1.5 text-slate-400 line-through'}>
                    <Check className={p.modules.includes(m.key) ? 'size-3.5 text-emerald-600' : 'size-3.5 opacity-0'} /> {m.label}
                  </li>
                ))}
              </ul>
              <p className="mt-3 text-xs text-slate-500">{p.schools ? `${p.schools} school${p.schools === 1 ? '' : 's'} on this plan` : 'No schools yet'}</p>
            </Card>
          ))}
        </div>
      )}

      {editing && <PlanForm plan={editing} modules={modules} onClose={() => setEditing(null)} onSaved={load} />}
    </div>
  );
};

const PlanForm: React.FC<{ plan: Partial<SubscriptionPlan>; modules: ModuleInfo[]; onClose: () => void; onSaved: () => Promise<void> }> = ({ plan, modules, onClose, onSaved }) => {
  const isFree = plan.key === 'free';
  const num = (v: number | null | undefined) => (v === null || v === undefined ? '' : String(v));
  const [f, setF] = useState({
    name: plan.name ?? '',
    tagline: plan.tagline ?? '',
    pricePerStudent: num(plan.pricePerStudent),
    billedStudentCap: num(plan.billedStudentCap),
    minimumStudents: num(plan.minimumStudents),
    maxStudents: num(plan.maxStudents),
    maxStaff: num(plan.maxStaff),
    maxBranches: num(plan.maxBranches),
    maxCbtExams: num(plan.maxCbtExams),
    sortOrder: num(plan.sortOrder),
    isPublic: plan.isPublic ?? true,
    isActive: plan.isActive ?? true,
  });
  const [mods, setMods] = useState<string[]>(plan.modules ?? []);
  const [busy, setBusy] = useState(false);
  const set = (k: keyof typeof f) => (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) => setF({ ...f, [k]: e.target.value });

  const save = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    const body = {
      ...f,
      pricePerStudent: Number(f.pricePerStudent || 0),
      billedStudentCap: Number(f.billedStudentCap || 0),
      minimumStudents: Number(f.minimumStudents || 0),
      maxStudents: f.maxStudents === '' ? null : Number(f.maxStudents),
      maxStaff: f.maxStaff === '' ? null : Number(f.maxStaff),
      maxBranches: f.maxBranches === '' ? null : Number(f.maxBranches),
      maxCbtExams: f.maxCbtExams === '' ? null : Number(f.maxCbtExams),
      sortOrder: Number(f.sortOrder || 0),
      modules: mods,
    };
    try {
      const r = plan.id ? await plansApi.update(plan.id, body) : await plansApi.create(body);
      toast.success(r.message);
      await onSaved();
      onClose();
    } catch (err) {
      toast.error(errMsg(err, "Couldn't save the plan"));
    } finally {
      setBusy(false);
    }
  };

  const cap = Number(f.billedStudentCap || 0);
  const price = Number(f.pricePerStudent || 0);

  return (
    <Modal
      open
      onClose={onClose}
      busy={busy}
      size="lg"
      title={plan.id ? `Edit ${plan.name}` : 'New plan'}
      footer={
        <>
          <Button variant="secondary" onClick={onClose} disabled={busy}>
            Cancel
          </Button>
          <Button variant="primary" type="submit" form="plan-edit" loading={busy}>
            Save plan
          </Button>
        </>
      }
    >
      <form id="plan-edit" onSubmit={save} className="space-y-6">
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Name">
            <Input value={f.name} onChange={set('name')} required maxLength={80} placeholder="e.g. Pro" />
          </Field>
          <Field label="Order on the plan page" hint="Lower comes first.">
            <Input type="number" value={f.sortOrder} onChange={set('sortOrder')} className="tabular" />
          </Field>
          <Field label="Short description" className="sm:col-span-2">
            <Textarea rows={2} value={f.tagline} onChange={set('tagline')} maxLength={200} placeholder="Who it's for, in one line" />
          </Field>
        </div>

        {!isFree && (
          <section className="space-y-3">
            <h3 className="text-sm font-semibold text-slate-900 dark:text-white">Price</h3>
            <div className="grid gap-4 sm:grid-cols-3">
              <Field label="Per student per term">
                <MoneyInput step="50" value={f.pricePerStudent} onChange={set('pricePerStudent')} />
              </Field>
              <Field label="Most students billed" hint="0 = no cap. Schools can still enrol more.">
                <Input type="number" min="0" value={f.billedStudentCap} onChange={set('billedStudentCap')} className="tabular" />
              </Field>
              <Field label="Fewest students billed">
                <Input type="number" min="0" value={f.minimumStudents} onChange={set('minimumStudents')} className="tabular" />
              </Field>
            </div>
            {cap > 0 && price > 0 && <p className="text-xs text-slate-500">The most a school pays on this plan: {naira(cap * price)} a term.</p>}
          </section>
        )}

        <section className="space-y-3">
          <h3 className="text-sm font-semibold text-slate-900 dark:text-white">Limits</h3>
          <p className="-mt-2 text-xs text-slate-500">Leave blank for no limit.</p>
          <div className="grid gap-4 sm:grid-cols-4">
            <Field label="Students">
              <Input type="number" min="0" value={f.maxStudents} onChange={set('maxStudents')} placeholder="No limit" className="tabular" />
            </Field>
            <Field label="Staff">
              <Input type="number" min="0" value={f.maxStaff} onChange={set('maxStaff')} placeholder="No limit" className="tabular" />
            </Field>
            <Field label="Branches">
              <Input type="number" min="0" value={f.maxBranches} onChange={set('maxBranches')} placeholder="No limit" className="tabular" />
            </Field>
            <Field label="CBT exams">
              <Input type="number" min="0" value={f.maxCbtExams} onChange={set('maxCbtExams')} placeholder="No limit" className="tabular" />
            </Field>
          </div>
        </section>

        <section className="space-y-3">
          <h3 className="text-sm font-semibold text-slate-900 dark:text-white">Included</h3>
          <div className="grid gap-2 sm:grid-cols-2">
            {modules.map((m) => (
              <label key={m.key} className="flex cursor-pointer items-start gap-2.5 rounded-lg border border-slate-200 p-2.5 dark:border-slate-800">
                <input
                  type="checkbox"
                  checked={mods.includes(m.key)}
                  onChange={(e) => setMods(e.target.checked ? [...mods, m.key] : mods.filter((x) => x !== m.key))}
                  className="mt-0.5 size-4 rounded border-slate-300 text-brand-600"
                />
                <span>
                  <span className="block text-sm font-medium text-slate-900 dark:text-white">{m.label}</span>
                  <span className="block text-xs text-slate-500">{m.description}</span>
                </span>
              </label>
            ))}
          </div>
        </section>

        {!isFree && (
          <section className="space-y-2">
            <label className="flex items-center gap-2.5 text-sm">
              <input type="checkbox" checked={f.isPublic} onChange={(e) => setF({ ...f, isPublic: e.target.checked })} className="size-4 rounded border-slate-300" />
              Show to schools on their plan page
            </label>
            <label className="flex items-center gap-2.5 text-sm">
              <input type="checkbox" checked={f.isActive} onChange={(e) => setF({ ...f, isActive: e.target.checked })} className="size-4 rounded border-slate-300" />
              Plan is on (schools already on it keep it until their payment ends)
            </label>
          </section>
        )}
      </form>
    </Modal>
  );
};
