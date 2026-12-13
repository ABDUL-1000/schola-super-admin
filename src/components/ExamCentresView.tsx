import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { toast } from 'sonner';
import { formatDistanceToNow } from 'date-fns';
import { AlertTriangle, Monitor, Search, Smartphone, Wifi, WifiOff } from 'lucide-react';
import { api } from '@/lib/api';
import { ActionMenu, Badge, Button, Card, EmptyState, Input, Modal, Segmented, StatCard } from '@/components/ui';

const errMsg = (e: any, fallback: string) => e?.response?.data?.message || e?.message || fallback;
const ago = (d?: string | null) => (d ? formatDistanceToNow(new Date(d), { addSuffix: true }) : 'never');
/** Centres report every 2 minutes while online. */
const isOnline = (d?: string | null) => !!d && Date.now() - new Date(d).getTime() < 5 * 60_000;

interface Centre {
  id: string;
  name: string;
  createdAt: string;
  lastSeenAt: string | null;
  lastSyncAt: string | null;
  appVersion: string | null;
  hostName: string | null;
  revokedAt: string | null;
  revokedBy: string | null;
  status: {
    exams?: number;
    openExams?: number;
    students?: number;
    writing?: number;
    submitted?: number;
    unsynced?: number;
    labPcs?: number;
    kioskPcs?: number;
    kioskOnly?: boolean;
    reportedAt?: string;
  } | null;
  school: { id: string; schoolName: string; examCentreDisabled: boolean };
}
type Phones = { phones: number; active: number; android: number; ios: number };
interface SchoolApps {
  schoolId: string;
  schoolName: string;
  examCentreDisabled: boolean;
  staff: Phones;
  parent: Phones;
  student: Phones;
  centres: number;
  centreLastSeenAt: string | null;
}

type Confirm = { title: string; text: string; action: string; danger?: boolean; run: () => Promise<{ message: string }> };

export const ExamCentresView: React.FC = () => {
  const [view, setView] = useState<'centres' | 'apps'>('centres');
  const [centres, setCentres] = useState<Centre[] | null>(null);
  const [apps, setApps] = useState<SchoolApps[] | null>(null);
  const [showRemoved, setShowRemoved] = useState(false);
  const [search, setSearch] = useState('');
  const [confirm, setConfirm] = useState<Confirm | null>(null);
  const [busy, setBusy] = useState(false);

  const load = useCallback(async () => {
    try {
      const [c, a] = await Promise.all([api.getExamCentres({ removed: showRemoved }), api.getAppsPerSchool()]);
      setCentres(c.centres);
      setApps(a.schools);
    } catch (e) {
      toast.error(errMsg(e, "Couldn't load exam centres."));
    }
  }, [showRemoved]);
  useEffect(() => {
    void load();
    const t = setInterval(() => void load(), 60_000);
    return () => clearInterval(t);
  }, [load]);

  const t = search.trim().toLowerCase();
  const shownCentres = useMemo(
    () => (centres ?? []).filter((c) => !t || c.school.schoolName.toLowerCase().includes(t) || c.name.toLowerCase().includes(t) || (c.hostName ?? '').toLowerCase().includes(t)),
    [centres, t],
  );
  const shownApps = useMemo(
    () =>
      (apps ?? [])
        .filter((s) => !t || s.schoolName.toLowerCase().includes(t))
        .sort((a, b) => b.centres + b.staff.phones + b.parent.phones + b.student.phones - (a.centres + a.staff.phones + a.parent.phones + a.student.phones)),
    [apps, t],
  );

  const live = (centres ?? []).filter((c) => !c.revokedAt);
  const totals = {
    centres: live.length,
    online: live.filter((c) => isOnline(c.lastSeenAt)).length,
    labPcs: live.filter((c) => isOnline(c.lastSeenAt)).reduce((n, c) => n + (c.status?.labPcs ?? 0), 0),
    writing: live.filter((c) => isOnline(c.lastSeenAt)).reduce((n, c) => n + (c.status?.writing ?? 0), 0),
    unsynced: live.reduce((n, c) => n + (c.status?.unsynced ?? 0), 0),
    phones: (apps ?? []).reduce((n, s) => n + s.staff.phones + s.parent.phones + s.student.phones, 0),
  };

  const run = async () => {
    if (!confirm) return;
    setBusy(true);
    try {
      toast.success((await confirm.run()).message);
      setConfirm(null);
      await load();
    } catch (e) {
      toast.error(errMsg(e, "Couldn't do that."));
    } finally {
      setBusy(false);
    }
  };

  const removeCentre = (c: Centre) =>
    setConfirm({
      title: `Remove ${c.name}?`,
      text:
        `${c.school.schoolName}'s centre on ${c.hostName || 'its computer'} won't be able to download exams or upload results. The school must set it up again to use it.` +
        (c.status?.unsynced ? ` It last reported ${c.status.unsynced} attempt(s) not yet uploaded; those won't reach Schola.` : ''),
      action: 'Remove centre',
      danger: true,
      run: () => api.revokeExamCentre(c.id),
    });
  const setAccess = (schoolId: string, schoolName: string, allowed: boolean) =>
    setConfirm(
      allowed
        ? { title: `Turn the Exam Centre back on for ${schoolName}?`, text: 'Its centres can download exams and upload results again.', action: 'Turn on', run: () => api.setExamCentreAccess(schoolId, true) }
        : {
            title: `Turn off the Exam Centre for ${schoolName}?`,
            text: "None of the school's centres can sign in, download exams or upload results until you turn it back on. Exams already on a centre can still be written offline, but won't reach Schola.",
            action: 'Turn off',
            danger: true,
            run: () => api.setExamCentreAccess(schoolId, false),
          },
    );

  if (!centres || !apps) {
    return (
      <Card>
        <div className="h-64 animate-pulse rounded-lg bg-slate-100 dark:bg-slate-800" />
      </Card>
    );
  }

  return (
    <div className="space-y-6">
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard label="Exam centres" icon={<Monitor className="size-4" />} value={totals.centres} hint={`${totals.online} online now`} />
        <StatCard label="Lab PCs connected" icon={<Wifi className="size-4" />} value={totals.labPcs} hint={`${totals.writing} students writing now`} />
        <StatCard label="Unsynced attempts" icon={<AlertTriangle className="size-4" />} value={totals.unsynced} hint="Submitted offline, not yet on Schola" />
        <StatCard label="Phones with Schola apps" icon={<Smartphone className="size-4" />} value={totals.phones} hint="Staff, parent and student apps" />
      </div>

      <Card padded={false}>
        <div className="flex flex-col gap-3 border-b border-slate-200 p-4 dark:border-slate-800 sm:flex-row sm:items-center sm:justify-between">
          <Segmented
            value={view}
            onChange={setView}
            options={[
              { value: 'centres', label: 'Exam centres', count: live.length },
              { value: 'apps', label: 'Apps per school', count: apps.filter((s) => s.centres + s.staff.phones + s.parent.phones + s.student.phones > 0).length },
            ]}
          />
          <div className="flex items-center gap-3">
            {view === 'centres' && (
              <label className="flex items-center gap-2 text-sm text-slate-600 dark:text-slate-300">
                <input type="checkbox" checked={showRemoved} onChange={(e) => setShowRemoved(e.target.checked)} />
                Show removed
              </label>
            )}
            <div className="relative sm:w-64">
              <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-slate-400" />
              <Input value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Search schools" className="pl-9" />
            </div>
          </div>
        </div>

        {view === 'centres' ? (
          !shownCentres.length ? (
            <EmptyState icon={<Monitor className="size-5" />} title="No exam centres" text="When a school installs the Schola Exam Centre app and signs in, it shows here." />
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead className="bg-slate-50 text-left text-xs font-medium text-slate-500 dark:bg-slate-800/50 dark:text-slate-400">
                  <tr>
                    <th className="px-4 py-3">School / centre</th>
                    <th className="px-4 py-3">Status</th>
                    <th className="px-4 py-3">Computer</th>
                    <th className="px-4 py-3 text-right">Lab PCs</th>
                    <th className="px-4 py-3 text-right">Exams</th>
                    <th className="px-4 py-3 text-right">Writing</th>
                    <th className="px-4 py-3 text-right">Unsynced</th>
                    <th className="px-4 py-3">Last upload</th>
                    <th className="px-4 py-3" />
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                  {shownCentres.map((c) => {
                    const s = c.status;
                    const online = !c.revokedAt && isOnline(c.lastSeenAt);
                    return (
                      <tr key={c.id} className={c.revokedAt ? 'opacity-60' : undefined}>
                        <td className="px-4 py-3">
                          <div className="font-medium text-slate-900 dark:text-white">{c.school.schoolName}</div>
                          <div className="text-xs text-slate-500">
                            {c.name}
                            {c.school.examCentreDisabled && <span className="ml-1 text-red-600">· turned off for school</span>}
                          </div>
                        </td>
                        <td className="px-4 py-3">
                          {c.revokedAt ? (
                            <Badge tone="danger">Removed by {c.revokedBy === 'SCHOLA' ? 'Schola' : 'school'}</Badge>
                          ) : online ? (
                            <Badge tone="success" dot>
                              <Wifi className="size-3" /> Online
                            </Badge>
                          ) : (
                            <Badge>
                              <WifiOff className="size-3" /> Seen {ago(c.lastSeenAt)}
                            </Badge>
                          )}
                        </td>
                        <td className="px-4 py-3 text-xs text-slate-600 dark:text-slate-300">
                          <div>{c.hostName || '—'}</div>
                          <div className="text-slate-400">v{c.appVersion || '?'}</div>
                        </td>
                        <td className="px-4 py-3 text-right tabular">
                          {s ? (
                            <span title={s.kioskOnly ? 'Kiosk app only' : 'Kiosk app or browser'}>
                              {s.labPcs ?? 0}
                              <span className="text-xs text-slate-400"> ({s.kioskPcs ?? 0} kiosk)</span>
                            </span>
                          ) : (
                            '—'
                          )}
                        </td>
                        <td className="px-4 py-3 text-right tabular">{s ? `${s.exams ?? 0}${s.openExams ? ` · ${s.openExams} open` : ''}` : '—'}</td>
                        <td className="px-4 py-3 text-right tabular">{s?.writing ?? '—'}</td>
                        <td className={`px-4 py-3 text-right tabular ${s?.unsynced ? 'font-semibold text-amber-600' : ''}`}>{s?.unsynced ?? '—'}</td>
                        <td className="px-4 py-3 text-xs text-slate-500">{ago(c.lastSyncAt)}</td>
                        <td className="px-4 py-3 text-right">
                          <ActionMenu
                            items={[
                              { label: 'Remove this centre', onClick: () => removeCentre(c), danger: true, disabled: !!c.revokedAt },
                              c.school.examCentreDisabled
                                ? { label: 'Turn Exam Centre on for school', onClick: () => setAccess(c.school.id, c.school.schoolName, true) }
                                : { label: 'Turn Exam Centre off for school', onClick: () => setAccess(c.school.id, c.school.schoolName, false), danger: true },
                            ]}
                          />
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )
        ) : !shownApps.length ? (
          <EmptyState title="No schools match" />
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead className="bg-slate-50 text-left text-xs font-medium text-slate-500 dark:bg-slate-800/50 dark:text-slate-400">
                <tr>
                  <th className="px-4 py-3">School</th>
                  <th className="px-4 py-3 text-right">Staff app</th>
                  <th className="px-4 py-3 text-right">Parent app</th>
                  <th className="px-4 py-3 text-right">Student app</th>
                  <th className="px-4 py-3">Exam Centre</th>
                  <th className="px-4 py-3" />
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                {shownApps.map((s) => (
                  <tr key={s.schoolId}>
                    <td className="px-4 py-3 font-medium text-slate-900 dark:text-white">{s.schoolName}</td>
                    <PhonesCell p={s.staff} />
                    <PhonesCell p={s.parent} />
                    <PhonesCell p={s.student} />
                    <td className="px-4 py-3">
                      {s.examCentreDisabled ? (
                        <Badge tone="danger">Turned off</Badge>
                      ) : s.centres ? (
                        <span className="text-xs">
                          {s.centres} centre{s.centres === 1 ? '' : 's'} · {isOnline(s.centreLastSeenAt) ? <span className="text-emerald-600">online</span> : `seen ${ago(s.centreLastSeenAt)}`}
                        </span>
                      ) : (
                        <span className="text-xs text-slate-400">Not installed</span>
                      )}
                    </td>
                    <td className="px-4 py-3 text-right">
                      <Button size="sm" variant={s.examCentreDisabled ? 'secondary' : 'ghost'} onClick={() => setAccess(s.schoolId, s.schoolName, s.examCentreDisabled)}>
                        {s.examCentreDisabled ? 'Allow Exam Centre' : 'Block Exam Centre'}
                      </Button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
            <p className="px-4 py-3 text-xs text-slate-500">
              Phones signed in to each app (bold: opened in the last 7 days). A parent with children in two schools counts in both.
            </p>
          </div>
        )}
      </Card>

      <Modal
        open={!!confirm}
        onClose={() => setConfirm(null)}
        busy={busy}
        size="sm"
        title={confirm?.title}
        footer={
          <>
            <Button onClick={() => setConfirm(null)} disabled={busy}>
              Cancel
            </Button>
            <Button variant={confirm?.danger ? 'danger' : 'primary'} loading={busy} onClick={() => void run()}>
              {confirm?.action}
            </Button>
          </>
        }
      >
        <p className="text-sm text-slate-600 dark:text-slate-300">{confirm?.text}</p>
      </Modal>
    </div>
  );
};

const PhonesCell: React.FC<{ p: Phones }> = ({ p }) => (
  <td className="px-4 py-3 text-right tabular" title={p.phones ? `${p.android} Android · ${p.ios} iPhone` : undefined}>
    {p.phones ? (
      <>
        <span className="font-semibold">{p.active}</span>
        <span className="text-xs text-slate-400"> / {p.phones}</span>
      </>
    ) : (
      <span className="text-slate-300 dark:text-slate-600">—</span>
    )}
  </td>
);
