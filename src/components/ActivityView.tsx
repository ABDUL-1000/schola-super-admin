import React, { useCallback, useEffect, useState } from 'react';
import { toast } from 'sonner';
import { AlertTriangle, ChevronDown, ChevronRight, History, Search, ShieldCheck } from 'lucide-react';
import type { TenantSchool } from '@/types';
import { api, type ActivityEntry, type ActivityPage } from '@/lib/api';
import { Badge, Button, Card, EmptyState, Input, cx, type Tone } from '@/components/ui';

const errMsg = (e: any, fallback: string) => e?.response?.data?.message || e?.message || fallback;

const WHO: Array<{ value: string; label: string }> = [
  { value: '', label: 'Everyone' },
  { value: 'SCHOOL', label: 'School accounts' },
  { value: 'STAFF', label: 'Staff' },
  { value: 'STUDENT', label: 'Students' },
  { value: 'GUARDIAN', label: 'Parents' },
  { value: 'ADMIN', label: 'Schola admins' },
];
const ACTOR: Record<string, { label: string; tone: Tone }> = {
  SCHOOL: { label: 'School', tone: 'brand' },
  STAFF: { label: 'Staff', tone: 'neutral' },
  STUDENT: { label: 'Student', tone: 'neutral' },
  GUARDIAN: { label: 'Parent', tone: 'success' },
  ADMIN: { label: 'Schola admin', tone: 'warning' },
  UNKNOWN: { label: 'Unknown', tone: 'neutral' },
};

const pretty = (s: string) => s.charAt(0).toUpperCase() + s.slice(1).replace(/-/g, ' ');
const when = (iso: string) => new Date(iso).toLocaleString('en-GB', { day: 'numeric', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' });

function deviceOf(ua: string | null) {
  if (!ua) return null;
  if (ua.includes(' · ')) return ua.split(' · ')[0];
  const browser = /Edg\//.test(ua) ? 'Edge' : /OPR\//.test(ua) ? 'Opera' : /Chrome\//.test(ua) ? 'Chrome' : /Firefox\//.test(ua) ? 'Firefox' : /Safari\//.test(ua) ? 'Safari' : /okhttp|Expo|CFNetwork|Dalvik/i.test(ua) ? 'Schola app' : null;
  const os = /Android/i.test(ua) ? 'Android' : /iPhone|iPad|iOS/i.test(ua) ? 'iPhone' : /Windows/i.test(ua) ? 'Windows' : /Mac OS X|Macintosh/i.test(ua) ? 'Mac' : /Linux/i.test(ua) ? 'Linux' : null;
  if (browser && os) return `${browser} on ${os}`;
  return browser ?? os ?? ua.slice(0, 40);
}

/** Activity across every school (or one): who did what, sign-ins and failed sign-ins. */
export const ActivityView: React.FC<{ schools: TenantSchool[]; schoolId: string; onSchoolChange: (id: string) => void }> = ({ schools, schoolId, onSchoolChange }) => {
  const [data, setData] = useState<ActivityPage | null>(null);
  const [loading, setLoading] = useState(true);
  const [who, setWho] = useState('');
  const [category, setCategory] = useState('');
  const [q, setQ] = useState('');
  const [from, setFrom] = useState('');
  const [to, setTo] = useState('');
  const [failed, setFailed] = useState(false);
  const [page, setPage] = useState(1);
  const [open, setOpen] = useState<string | null>(null);
  const term = q.trim();

  const load = useCallback(async () => {
    setLoading(true);
    try {
      setData(
        await api.getActivity({
          schoolId: schoolId || undefined,
          actorType: who || undefined,
          category: category || undefined,
          q: term.length >= 2 ? term : undefined,
          from: from || undefined,
          to: to || undefined,
          failed: failed ? '1' : undefined,
          page,
        }),
      );
    } catch (e) {
      toast.error(errMsg(e, "Couldn't load the activity log."));
    } finally {
      setLoading(false);
    }
  }, [schoolId, who, category, term, from, to, failed, page]);
  useEffect(() => {
    const t = setTimeout(() => void load(), term ? 300 : 0);
    return () => clearTimeout(t);
  }, [load, term]);

  const reset = <T,>(set: (v: T) => void) => (v: T) => {
    set(v);
    setPage(1);
  };
  const select = 'h-10 rounded-lg border border-slate-200 bg-white px-2 text-sm dark:border-slate-700 dark:bg-slate-900';
  const logs = data?.logs ?? [];

  return (
    <div className="space-y-4">
      <Card>
        <div className="flex flex-wrap items-end gap-2">
          <select className={cx(select, 'min-w-52')} value={schoolId} onChange={(e) => reset(onSchoolChange)(e.target.value)}>
            <option value="">All schools</option>
            {[...schools]
              .sort((a, b) => a.schoolName.localeCompare(b.schoolName))
              .map((s) => (
                <option key={s.id} value={s.id}>
                  {s.schoolName}
                </option>
              ))}
          </select>
          <div className="relative min-w-48 flex-1">
            <Search className="absolute left-3 top-3 size-4 text-slate-400" />
            <Input className="pl-9" placeholder="Name, action, email or IP" value={q} onChange={(e) => reset(setQ)(e.target.value)} />
          </div>
          <select className={select} value={who} onChange={(e) => reset(setWho)(e.target.value)}>
            {WHO.map((w) => (
              <option key={w.value} value={w.value}>
                {w.label}
              </option>
            ))}
          </select>
          <select className={select} value={category} onChange={(e) => reset(setCategory)(e.target.value)}>
            <option value="">All areas</option>
            {(data?.categories ?? []).map((c) => (
              <option key={c} value={c}>
                {pretty(c)}
              </option>
            ))}
          </select>
          <label className="flex flex-col text-xs text-slate-500">
            From
            <Input type="date" className="w-36" value={from} onChange={(e) => reset(setFrom)(e.target.value)} />
          </label>
          <label className="flex flex-col text-xs text-slate-500">
            To
            <Input type="date" className="w-36" value={to} onChange={(e) => reset(setTo)(e.target.value)} />
          </label>
          <Button variant={failed ? 'primary' : 'secondary'} icon={<AlertTriangle className="size-4" />} onClick={() => reset(setFailed)(!failed)}>
            Failed only
          </Button>
        </div>
      </Card>

      {loading && !data ? (
        <Card>
          <div className="h-64 animate-pulse rounded-lg bg-slate-100 dark:bg-slate-800" />
        </Card>
      ) : !logs.length ? (
        <EmptyState icon={<History className="size-6" />} title="Nothing recorded" text="No activity matches these filters yet." />
      ) : (
        <Card padded={false} className={cx('divide-y divide-slate-100 dark:divide-slate-800', loading && 'opacity-70')}>
          {logs.map((l) => {
            const expanded = open === l.id;
            const device = deviceOf(l.userAgent);
            const a = ACTOR[l.actorType] ?? ACTOR.UNKNOWN;
            return (
              <div key={l.id}>
                <button type="button" className="flex w-full items-start gap-3 px-4 py-3 text-left hover:bg-slate-50 dark:hover:bg-slate-800/50" onClick={() => setOpen(expanded ? null : l.id)}>
                  {expanded ? <ChevronDown className="mt-1 size-4 shrink-0 text-slate-400" /> : <ChevronRight className="mt-1 size-4 shrink-0 text-slate-400" />}
                  <div className="min-w-0 flex-1 space-y-0.5">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-medium">{l.actorName ?? 'Unknown'}</span>
                      <Badge tone={a.tone}>{a.label}</Badge>
                      {l.viaAdmin ? (
                        <Badge tone="warning">
                          <ShieldCheck className="size-3" /> via {l.viaAdmin}
                        </Badge>
                      ) : null}
                      {!l.success ? <Badge tone="danger">Failed {l.status}</Badge> : null}
                    </div>
                    <p className="text-sm text-slate-700 dark:text-slate-300">
                      {l.action}
                      {l.details?.title || l.details?.name ? <span className="text-slate-500"> · “{String(l.details.title ?? l.details.name)}”</span> : null}
                    </p>
                    {l.school ? <p className="text-xs text-slate-500">{l.school.schoolName}</p> : null}
                  </div>
                  <div className="shrink-0 text-right text-xs text-slate-500">
                    <p>{when(l.at)}</p>
                    {device ? <p className="hidden sm:block">{device}</p> : null}
                  </div>
                </button>
                {expanded ? (
                  <dl className="grid gap-x-6 gap-y-1 bg-slate-50 px-11 py-3 text-xs sm:grid-cols-2 dark:bg-slate-800/40">
                    <Row label="Area" value={pretty(l.category)} />
                    {l.actorRole ? <Row label="Role" value={l.actorRole} /> : null}
                    <Row label="Result" value={l.success ? `OK (${l.status})` : `Failed (${l.status})`} />
                    {device ? <Row label="Device" value={device} /> : null}
                    {l.ip ? <Row label="IP address" value={l.ip} /> : null}
                    {l.details ? <Row label="Details" value={Object.entries(l.details).map(([k, v]) => `${k}: ${String(v)}`).join(' · ')} /> : null}
                    {l.actorId ? <Row label="Person ID" value={l.actorId} mono /> : null}
                    <Row label="Request" value={`${l.method} ${l.path}`} mono />
                  </dl>
                ) : null}
              </div>
            );
          })}
        </Card>
      )}

      {data ? (
        <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-slate-500">
          <span>
            {data.total.toLocaleString()} entries · kept for {data.keepDays} days
          </span>
          {data.pages > 1 ? (
            <div className="flex items-center gap-2">
              <Button size="sm" disabled={page <= 1} onClick={() => setPage((p) => p - 1)}>
                Previous
              </Button>
              <span>
                Page {data.page} of {data.pages}
              </span>
              <Button size="sm" disabled={page >= data.pages} onClick={() => setPage((p) => p + 1)}>
                Next
              </Button>
            </div>
          ) : null}
        </div>
      ) : null}
    </div>
  );
};

function Row({ label, value, mono }: { label: string; value: string; mono?: boolean }) {
  return (
    <div className="flex gap-2">
      <dt className="shrink-0 text-slate-500">{label}:</dt>
      <dd className={cx('min-w-0 break-words', mono && 'font-mono')}>{value}</dd>
    </div>
  );
}
