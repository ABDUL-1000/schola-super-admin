import React, { useEffect, useMemo, useState } from 'react';
import { toast } from 'sonner';
import { plansApi, type ModuleGrant, type ModuleInfo, type SchoolSession, type SchoolTerm, type SubscriptionPlan } from '@/lib/api';
import type { BillingModel, PlatformPricingConfig, SubscriptionStatus, SubscriptionTier, TenantSchool, InstitutionType } from '@/types';
import { INSTITUTION_TYPES } from '@/types';
import { Badge, Button, Field, Input, Modal, MoneyInput, Segmented, Select, Textarea, naira } from '@/components/ui';

interface DynamicFeeModalProps {
  school: TenantSchool | null;
  platformPricing: PlatformPricingConfig;
  isOpen: boolean;
  onClose: () => void;
  /** Called after a change saved straight away (a free term), so the list reloads. */
  onChanged?: () => void | Promise<void>;
  onSave: (
    schoolId: string,
    data: {
      subscriptionTier: SubscriptionTier;
      billingModel: BillingModel;
      customStudentRate: number | null;
      customFlatTermRate: number | null;
      customStudentFloor: number | null;
      subscriptionStatus: SubscriptionStatus;
      isLocked: boolean;
      lockReason: string | null;
      subscriptionExpiresAt: string | null;
      gracePeriodEndsAt: string | null;
      planLimits: { students?: number | null; staff?: number | null } | null;
      institutionType?: string;
      planId?: string | null;
    },
  ) => Promise<void>;
}

const day = (iso?: string | null) => (iso ? iso.split('T')[0] : '');
/** A picked date runs to the end of that day in Nigeria (23:59:59 WAT). */
const endOfDay = (d: string) => `${d}T22:59:59.000Z`;
const shortDate = (iso: string) => new Date(iso).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' });
const errText = (e: any, fallback: string) => e?.response?.data?.message || e?.message || fallback;

/** The school's sessions and terms, and "give a plan free for this term". */
const TermsSection: React.FC<{ school: TenantSchool; plans: SubscriptionPlan[]; onDone: () => void }> = ({ school, plans, onDone }) => {
  const [sessions, setSessions] = useState<SchoolSession[] | null>(null);
  const [failed, setFailed] = useState(false);
  const [term, setTerm] = useState<SchoolTerm | null>(null);
  const [planId, setPlanId] = useState('');
  const [note, setNote] = useState('');
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    plansApi.calendar(school.id).then((r) => setSessions(r.sessions), () => setFailed(true));
  }, [school.id]);
  useEffect(() => {
    if (!planId && plans.length) setPlanId((plans.find((p) => p.key === 'pro') ?? plans[0]).id);
  }, [plans, planId]);
  const plan = plans.find((p) => p.id === planId);

  const give = async () => {
    if (!term || !planId) return;
    setBusy(true);
    try {
      const r = await plansApi.freeForTerm(school.id, { termId: term.id, planId, note: note.trim() || undefined });
      toast.success(r.message);
      onDone();
    } catch (e) {
      toast.error(errText(e, "Couldn't give the free term."));
    } finally {
      setBusy(false);
    }
  };

  return (
    <section className="space-y-3 border-t border-slate-200 pt-6 dark:border-slate-800">
      <div>
        <h3 className="text-sm font-semibold text-slate-900 dark:text-white">Sessions & terms</h3>
        <p className="mt-0.5 text-sm text-slate-500 dark:text-slate-400">
          The school's own term dates. To let them use a plan free for a term, pick the term. It ends on the term's last day and they go back to the free plan.
        </p>
      </div>
      {failed ? (
        <p className="text-sm text-red-600">Couldn't load the school's terms.</p>
      ) : !sessions ? (
        <p className="text-sm text-slate-500">Loading terms…</p>
      ) : sessions.length === 0 ? (
        <p className="rounded-lg bg-slate-50 px-3 py-2 text-sm text-slate-500 dark:bg-slate-950">This school hasn't set up a session yet.</p>
      ) : (
        <div className="space-y-3">
          {sessions.map((s) => (
            <div key={s.id} className="rounded-lg border border-slate-200 dark:border-slate-800">
              <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 bg-slate-50/70 px-3 py-2 text-sm dark:border-slate-800 dark:bg-slate-900/60">
                <span className="font-medium text-slate-900 dark:text-white">
                  {s.name} {s.isCurrent && <Badge tone="brand">Current session</Badge>}
                </span>
                <span className="text-xs text-slate-500 tabular">
                  {shortDate(s.startDate)} – {shortDate(s.endDate)}
                </span>
              </div>
              {s.terms.length === 0 ? (
                <p className="px-3 py-2 text-xs text-slate-500">No terms yet.</p>
              ) : (
                <ul className="divide-y divide-slate-100 dark:divide-slate-800">
                  {s.terms.map((t) => (
                    <li key={t.id} className={`flex flex-wrap items-center gap-2 px-3 py-2 text-sm ${term?.id === t.id ? 'bg-brand-50 dark:bg-brand-950/30' : ''}`}>
                      <span className="min-w-28 font-medium text-slate-800 dark:text-slate-200">{t.name}</span>
                      <span className="flex-1 text-xs text-slate-500 tabular">
                        {shortDate(t.startDate)} – {shortDate(t.endDate)}
                      </span>
                      {t.isCurrent ? <Badge tone="success">Current</Badge> : t.state === 'PAST' ? <Badge>Ended</Badge> : t.state === 'NOW' ? <Badge tone="success">On now</Badge> : <Badge tone="warning">Upcoming</Badge>}
                      {t.state !== 'PAST' && (
                        <Button type="button" size="sm" variant={term?.id === t.id ? 'primary' : 'secondary'} onClick={() => setTerm(term?.id === t.id ? null : t)}>
                          Free for this term
                        </Button>
                      )}
                    </li>
                  ))}
                </ul>
              )}
            </div>
          ))}
        </div>
      )}

      {term && (
        <div className="space-y-3 rounded-lg border border-brand-200 bg-brand-50/50 p-3 dark:border-brand-900 dark:bg-brand-950/20">
          <div className="grid gap-3 sm:grid-cols-2">
            <Field label="Plan to give free">
              <Select value={planId} onChange={(e) => setPlanId(e.target.value)}>
                {plans.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.name}
                  </option>
                ))}
              </Select>
            </Field>
            <Field label="Note (optional)">
              <Input value={note} onChange={(e) => setNote(e.target.value)} placeholder="e.g. Launch promo" />
            </Field>
          </div>
          <p className="text-sm text-slate-600 dark:text-slate-400">
            {school.schoolName} gets <strong>{plan?.name ?? 'the plan'}</strong> from now until <strong>{shortDate(term.endDate)}</strong> (end of {term.name}), at no charge. It is recorded as a ₦0
            payment. This takes effect straight away; you don't need to press Save.
          </p>
          <div className="flex justify-end gap-2">
            <Button type="button" variant="secondary" size="sm" onClick={() => setTerm(null)} disabled={busy}>
              Cancel
            </Button>
            <Button type="button" variant="primary" size="sm" loading={busy} onClick={give} disabled={!planId}>
              Give {plan?.name ?? 'plan'} free
            </Button>
          </div>
        </div>
      )}
    </section>
  );
};

const Form: React.FC<{ school: TenantSchool } & Omit<DynamicFeeModalProps, 'school' | 'isOpen'>> = ({ school, platformPricing, onClose, onSave, onChanged }) => {
  const [model, setModel] = useState<BillingModel>(school.billingModel);
  const [rate, setRate] = useState(school.customStudentRate ? String(school.customStudentRate) : '');
  const [flat, setFlat] = useState(school.customFlatTermRate ? String(school.customFlatTermRate) : '');
  const [floor, setFloor] = useState(school.customStudentFloor ? String(school.customStudentFloor) : '');
  const [status, setStatus] = useState<SubscriptionStatus>(school.subscriptionStatus);
  const [expiry, setExpiry] = useState(day(school.subscriptionExpiresAt));
  const [grace, setGrace] = useState(day(school.gracePeriodEndsAt));
  const [locked, setLocked] = useState(school.isLocked);
  const [lockReason, setLockReason] = useState(school.lockReason || '');
  const [maxStudents, setMaxStudents] = useState(school.planLimits?.students != null ? String(school.planLimits.students) : '');
  const [maxStaff, setMaxStaff] = useState(school.planLimits?.staff != null ? String(school.planLimits.staff) : '');
  const [institution, setInstitution] = useState<InstitutionType>(school.institutionType ?? 'BASIC_SECONDARY');
  const [busy, setBusy] = useState(false);
  const [plans, setPlans] = useState<SubscriptionPlan[]>([]);
  const [freePlan, setFreePlan] = useState<SubscriptionPlan | null>(null);
  const [catalog, setCatalog] = useState<ModuleInfo[]>([]);
  const [planId, setPlanId] = useState<string>(school.planId ?? '');
  const [grants, setGrants] = useState<ModuleGrant[]>([]);
  const [grantsLoaded, setGrantsLoaded] = useState(false);
  useEffect(() => {
    void plansApi.list().then((r) => {
      setPlans(r.plans.filter((p) => p.key !== 'free'));
      setFreePlan(r.plans.find((p) => p.key === 'free') ?? null);
      setCatalog(r.modules);
    });
    void plansApi.grants(school.id).then((r) => {
      setGrants(r.grants.map((g) => ({ module: g.module, until: g.until ? g.until.split('T')[0] : null, note: g.note, removed: !!g.removed })));
      setGrantsLoaded(true);
    });
  }, [school.id]);
  const chosen = plans.find((p) => p.id === planId) ?? null;
  // "Paid until" to suggest: the end of the school's current term, else ~a term from today.
  const suggestedUntil = (() => {
    const end = school.currentTerm?.endDate;
    if (end && new Date(end) > new Date()) return day(end);
    return day(new Date(Date.now() + 105 * 86_400_000).toISOString());
  })();
  // What the school will be on after saving (same rules as the server).
  const after = (() => {
    const now = Date.now();
    const fut = (d: string) => !!d && new Date(endOfDay(d)).getTime() > now;
    if (status === 'TRIAL' && fut(expiry)) return { paid: false, text: `Free trial until ${expiry}` };
    const paidOk = status === 'ACTIVE' && (!expiry || fut(expiry));
    const graceOk = (status === 'ACTIVE' || status === 'GRACE_PERIOD') && fut(grace);
    if (paidOk || graceOk || (status === 'GRACE_PERIOD' && !grace)) {
      const name = chosen ? `${chosen.name} plan` : 'Standard plan (every feature)';
      const until = paidOk ? (expiry ? ` until ${expiry}` : ' with no end date') : grace ? ` (overdue, grace until ${grace})` : ' (overdue)';
      return { paid: true, text: name + until };
    }
    return { paid: false, text: 'Free plan' };
  })();
  const pickPlan = (id: string) => {
    setPlanId(id);
    // A paid plan only applies while the subscription is Active and paid up.
    if (id && !(status === 'ACTIVE' && (!expiry || new Date(endOfDay(expiry)) > new Date()))) {
      setStatus('ACTIVE');
      setExpiry(suggestedUntil);
    }
  };
  const afterLine = (
    <p
      className={`rounded-lg px-3 py-2 text-sm ${
        planId && !after.paid
          ? 'bg-amber-50 text-amber-900 dark:bg-amber-950/40 dark:text-amber-200'
          : 'bg-slate-50 text-slate-600 dark:bg-slate-950 dark:text-slate-400'
      }`}
    >
      After you save: <strong className="text-slate-900 dark:text-white">{after.text}</strong>.
      {planId && !after.paid && ' The plan you picked only applies while Status is Active and Paid until is a future date (or empty).'}
    </p>
  );
  // What the school's plan includes before any per-school change.
  const planModules = chosen
    ? chosen.modules
    : school.plan?.state === 'FREE' && freePlan
      ? freePlan.modules
      : catalog.map((m) => m.key);
  const planName = chosen ? chosen.name : school.plan?.state === 'FREE' ? 'Free' : school.plan?.state === 'TRIAL' ? 'Trial' : 'Standard';
  // Per-school changes end with the current paid/free period by default.
  const defaultUntil = school.subscriptionExpiresAt && new Date(school.subscriptionExpiresAt) > new Date() ? day(school.subscriptionExpiresAt) : null;
  const grantOf = (key: string) => grants.find((g) => g.module === key);
  const isOn = (key: string) => {
    const g = grantOf(key);
    const inPlan = planModules.includes(key);
    return inPlan ? !(g?.removed) : !!g && !g.removed;
  };
  const toggleModule = (key: string, on: boolean) => {
    const inPlan = planModules.includes(key);
    const rest = grants.filter((g) => g.module !== key);
    // Back to what the plan says: no per-school row.
    if (on === inPlan) return setGrants(rest);
    setGrants([...rest, { module: key, removed: !on, until: defaultUntil, note: null }]);
  };
  const editGrant = (key: string, patch: Partial<ModuleGrant>) =>
    setGrants(grants.map((g) => (g.module === key ? { ...g, ...patch } : g)));

  // Live bill, same rules as the server.
  const bill = useMemo(() => {
    // The chosen plan's price, cap and minimum (else the old platform defaults).
    const base = chosen ? chosen.pricePerStudent : platformPricing.standardRatePerStudent;
    const effFloor = floor ? parseInt(floor, 10) : chosen ? chosen.minimumStudents : platformPricing.minimumStudentFloor;
    const capSetting = chosen ? chosen.billedStudentCap : platformPricing.maximumBilledStudents;
    // Same rules as the server: at least the minimum, at most the cap (never below the minimum).
    const cap = capSetting > 0 ? Math.max(capSetting, effFloor) : 0;
    const floored = Math.max(school.activeStudentCount, effFloor);
    const capped = cap > 0 && floored > cap;
    const billable = capped ? cap : floored;
    const r = rate ? parseFloat(rate) : 0;
    const f = flat ? parseFloat(flat) : 0;
    if (model === 'FLAT_FEE_TERM') {
      return f > 0
        ? { total: f, how: `Agreed flat fee of ${naira(f)} a term` }
        : { total: base * effFloor, how: `No flat fee set: ${effFloor} students × ${naira(base)}` };
    }
    if (model === 'CUSTOM_CONTRACT' && f > 0) return { total: f, how: `Contract amount of ${naira(f)} a term` };
    const used = r > 0 ? r : base;
    return {
      total: billable * used,
      how: `${billable} students × ${naira(used)} ${r > 0 ? '(agreed price)' : chosen ? `(${chosen.name} price)` : '(standard price)'}${
        capped ? `, capped at ${cap} (${school.activeStudentCount} active)` : billable > school.activeStudentCount ? `, minimum of ${effFloor}` : ''
      }`,
    };
  }, [model, rate, flat, floor, platformPricing, school.activeStudentCount, chosen]);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    try {
      await onSave(school.id, {
        subscriptionTier: 'STANDARD',
        billingModel: model,
        customStudentRate: rate ? parseFloat(rate) : null,
        customFlatTermRate: flat ? parseFloat(flat) : null,
        customStudentFloor: floor ? parseInt(floor, 10) : null,
        subscriptionStatus: status,
        isLocked: locked,
        lockReason: locked ? lockReason.trim() || 'Locked by the Schola team.' : null,
        subscriptionExpiresAt: expiry ? endOfDay(expiry) : null,
        gracePeriodEndsAt: grace ? endOfDay(grace) : null,
        planLimits:
          maxStudents || maxStaff
            ? { students: maxStudents ? parseInt(maxStudents, 10) : null, staff: maxStaff ? parseInt(maxStaff, 10) : null }
            : null,
        institutionType: institution,
        planId: planId || null,
      });
      if (grantsLoaded) {
        await plansApi.setGrants(
          school.id,
          grants.filter((g) => (g.removed ? planModules.includes(g.module) : !planModules.includes(g.module))),
        ).catch((err) => toast.error(err?.response?.data?.message || "Couldn't save the extra modules."));
      }
      onClose();
    } finally {
      setBusy(false);
    }
  };

  return (
    <Modal
      open
      onClose={onClose}
      busy={busy}
      size="lg"
      title={`Plan & billing: ${school.schoolName}`}
      description={`${school.activeStudentCount} active students`}
      footer={
        <>
          <Button variant="secondary" onClick={onClose} disabled={busy}>
            Cancel
          </Button>
          <Button variant="primary" type="submit" form="plan-form" loading={busy}>
            Save changes
          </Button>
        </>
      }
    >
      <form id="plan-form" onSubmit={submit} className="space-y-6">
        <section className="space-y-3">
          <div>
            <h3 className="text-sm font-semibold text-slate-900 dark:text-white">Institution type</h3>
            <p className="mt-0.5 text-sm text-slate-500 dark:text-slate-400">
              Universities, polytechnics and colleges of education get faculties, departments, courses, credit units and GPA/CGPA instead of classes and terms.
            </p>
          </div>
          <Select value={institution} onChange={(e) => setInstitution(e.target.value as InstitutionType)} className="sm:max-w-xs">
            {INSTITUTION_TYPES.map((t) => (
              <option key={t.value} value={t.value}>
                {t.label}
              </option>
            ))}
          </Select>
        </section>

        <section className="space-y-3">
          <div>
            <h3 className="text-sm font-semibold text-slate-900 dark:text-white">Plan</h3>
            <p className="mt-0.5 text-sm text-slate-500 dark:text-slate-400">
              What they get while paid up. Schools normally choose and pay themselves; set it here for offline payments or deals.
            </p>
          </div>
          <Select value={planId} onChange={(e) => pickPlan(e.target.value)} className="sm:max-w-xs">
            <option value="">No plan (paid before plans: everything)</option>
            {plans.map((p) => (
              <option key={p.id} value={p.id}>
                {p.name} · {naira(p.pricePerStudent)}/student{p.isActive ? '' : ' (off)'}
              </option>
            ))}
          </Select>
          {chosen && <p className="text-xs text-slate-500">Includes: {catalog.filter((m) => chosen.modules.includes(m.key)).map((m) => m.label).join(', ') || 'the basics only'}.</p>}
          {afterLine}
        </section>

        <section className="space-y-3 border-t border-slate-200 pt-6 dark:border-slate-800">
          <div>
            <h3 className="text-sm font-semibold text-slate-900 dark:text-white">Features for this school</h3>
            <p className="mt-0.5 text-sm text-slate-500 dark:text-slate-400">
              Starts from the {planName} plan. Switch a feature off, or add one the plan doesn't have, for this school only. Other schools on {planName} are not affected.
              {defaultUntil ? ` Changes end with the school's current period (${defaultUntil}) unless you change the date.` : ''}
            </p>
          </div>
          {!grantsLoaded ? (
            <p className="text-sm text-slate-500">Loading…</p>
          ) : (
            <ul className="divide-y divide-slate-100 rounded-lg border border-slate-200 dark:divide-slate-800 dark:border-slate-800">
              {catalog.map((m) => {
                const inPlan = planModules.includes(m.key);
                const on = isOn(m.key);
                const changed = on !== inPlan;
                const g = grantOf(m.key);
                return (
                  <li key={m.key} className="space-y-2 px-3 py-2">
                    <label className="flex items-start gap-3">
                      <input
                        type="checkbox"
                        checked={on}
                        onChange={(e) => toggleModule(m.key, e.target.checked)}
                        className="mt-0.5 size-4 rounded border-slate-300 text-brand-600 focus:ring-brand-500"
                      />
                      <span className="min-w-0 flex-1">
                        <span className="flex flex-wrap items-center gap-2 text-sm font-medium text-slate-900 dark:text-white">
                          {m.label}
                          {changed ? (
                            on ? <Badge tone="success">Added for this school</Badge> : <Badge tone="danger">Switched off for this school</Badge>
                          ) : inPlan ? (
                            <Badge tone="neutral">In {planName}</Badge>
                          ) : null}
                        </span>
                        <span className="block text-xs text-slate-500 dark:text-slate-400">{m.description}</span>
                      </span>
                    </label>
                    {changed && g && (
                      <div className="grid gap-2 pl-7 sm:grid-cols-[10rem_1fr]">
                        <Input type="date" value={g.until ?? ''} onChange={(e) => editGrant(m.key, { until: e.target.value || null })} aria-label="Until" title="Until (empty = for good)" />
                        <Input value={g.note ?? ''} onChange={(e) => editGrant(m.key, { note: e.target.value })} placeholder="Note (optional)" />
                      </div>
                    )}
                  </li>
                );
              })}
            </ul>
          )}
        </section>

        <section className="space-y-4 border-t border-slate-200 pt-6 dark:border-slate-800">
          <h3 className="text-sm font-semibold text-slate-900 dark:text-white">Price</h3>
          <div className="grid gap-4 sm:grid-cols-2">
            <div>
              <span className="mb-1.5 block text-sm font-medium text-slate-700 dark:text-slate-200">How they pay</span>
              <Segmented<BillingModel>
                value={model}
                onChange={setModel}
                options={[
                  { value: 'PER_STUDENT_TERM', label: 'Per student' },
                  { value: 'FLAT_FEE_TERM', label: 'Flat fee' },
                  { value: 'CUSTOM_CONTRACT', label: 'Contract' },
                ]}
              />
            </div>
            {model !== 'FLAT_FEE_TERM' && (
              <Field label="Agreed price per student" hint={`Empty = ${chosen ? `${chosen.name}'s` : 'standard'} price (${naira(chosen ? chosen.pricePerStudent : platformPricing.standardRatePerStudent)}).`}>
                <MoneyInput step="50" value={rate} onChange={(e) => setRate(e.target.value)} placeholder={String(chosen ? chosen.pricePerStudent : platformPricing.standardRatePerStudent)} />
              </Field>
            )}
            {model !== 'PER_STUDENT_TERM' && (
              <Field label={model === 'FLAT_FEE_TERM' ? 'Flat fee per term' : 'Contract amount per term (optional)'}>
                <MoneyInput step="1000" value={flat} onChange={(e) => setFlat(e.target.value)} placeholder="0" />
              </Field>
            )}
            <Field label="Minimum students billed" hint={`Empty = standard minimum (${platformPricing.minimumStudentFloor}).`}>
              <Input type="number" min="0" value={floor} onChange={(e) => setFloor(e.target.value)} placeholder={String(platformPricing.minimumStudentFloor)} className="tabular" />
            </Field>
          </div>
          <div className="rounded-lg bg-slate-50 p-4 dark:bg-slate-950">
            <div className="flex items-baseline justify-between gap-3">
              <span className="text-sm text-slate-600 dark:text-slate-400">Bill per term</span>
              <span className="text-xl font-semibold text-slate-900 tabular dark:text-white">{naira(bill.total)}</span>
            </div>
            <p className="mt-1 text-xs text-slate-500">{bill.how}</p>
          </div>
        </section>

        <TermsSection
          school={school}
          plans={plans}
          onDone={() => {
            void onChanged?.();
            onClose();
          }}
        />

        <section className="space-y-4 border-t border-slate-200 pt-6 dark:border-slate-800">
          <h3 className="text-sm font-semibold text-slate-900 dark:text-white">Subscription</h3>
          {school.plan && (
            <p className="rounded-lg bg-slate-50 px-3 py-2 text-sm text-slate-600 dark:bg-slate-950 dark:text-slate-400">
              Right now: <strong className="text-slate-900 dark:text-white">{school.plan.label}</strong>
              {school.plan.state === 'TRIAL' && ' (every feature unlocked)'}
              {school.plan.state === 'FREE' && ` (up to ${school.plan.limits.students} students and ${school.plan.limits.staff} staff, watermarked report cards, no publishing or AI)`}
              {school.plan.state === 'PAID' && (chosen ? ` (${chosen.name})` : ' (every feature)')}
              . To give them a paid plan, set Status to Active and the Paid until date.
            </p>
          )}
          {afterLine}
          <div className="grid gap-4 sm:grid-cols-3">
            <Field label="Status">
              <Select value={status} onChange={(e) => setStatus(e.target.value as SubscriptionStatus)}>
                <option value="TRIAL">Free trial</option>
                <option value="ACTIVE">Active (paid)</option>
                <option value="GRACE_PERIOD">Payment overdue</option>
                <option value="EXPIRED">Expired</option>
                <option value="LOCKED">Locked</option>
              </Select>
            </Field>
            <Field label={status === 'TRIAL' ? 'Trial ends' : 'Paid until'}>
              <Input type="date" value={expiry} onChange={(e) => setExpiry(e.target.value)} />
            </Field>
            <Field label="Grace period ends">
              <Input type="date" value={grace} onChange={(e) => setGrace(e.target.value)} />
            </Field>
          </div>
        </section>

        <section className="space-y-4 border-t border-slate-200 pt-6 dark:border-slate-800">
          <div>
            <h3 className="text-sm font-semibold text-slate-900 dark:text-white">Free plan limits</h3>
            <p className="mt-0.5 text-sm text-slate-500 dark:text-slate-400">
              Applies only when the school isn't on a trial or a paid plan. Empty = standard (100 students, 10 staff).
            </p>
          </div>
          <div className="grid gap-4 sm:grid-cols-2">
            <Field label="Students allowed">
              <Input type="number" min="0" value={maxStudents} onChange={(e) => setMaxStudents(e.target.value)} placeholder="100" className="tabular" />
            </Field>
            <Field label="Staff allowed">
              <Input type="number" min="0" value={maxStaff} onChange={(e) => setMaxStaff(e.target.value)} placeholder="10" className="tabular" />
            </Field>
          </div>
        </section>

        <section className="space-y-3 border-t border-slate-200 pt-6 dark:border-slate-800">
          <label className="flex items-start gap-3">
            <input type="checkbox" checked={locked} onChange={(e) => setLocked(e.target.checked)} className="mt-0.5 size-4 rounded border-slate-300 text-brand-600 focus:ring-brand-500" />
            <span>
              <span className="block text-sm font-medium text-slate-900 dark:text-white">Lock the school admin out (billing)</span>
              <span className="block text-sm text-slate-500 dark:text-slate-400">
                Only the school admin is blocked; teachers and students keep working. To stop everyone, use <em>Suspend school</em> instead.
              </span>
            </span>
          </label>
          {locked && (
            <Field label="Message shown to the school admin">
              <Textarea rows={2} value={lockReason} onChange={(e) => setLockReason(e.target.value)} placeholder="e.g. Your subscription has expired. Please renew to continue." />
            </Field>
          )}
        </section>
      </form>
    </Modal>
  );
};

export const DynamicFeeModal: React.FC<DynamicFeeModalProps> = ({ school, isOpen, ...rest }) =>
  isOpen && school ? <Form key={school.id} school={school} {...rest} /> : null;
