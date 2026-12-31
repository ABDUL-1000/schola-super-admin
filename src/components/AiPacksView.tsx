import React, { useCallback, useEffect, useState } from 'react';
import { toast } from 'sonner';
import { Banknote, Landmark, Pencil, Plus, Settings2, Wallet } from 'lucide-react';
import { apiClient } from '@/lib/api';
import { Badge, Button, Card, EmptyState, Field, Input, Modal, MoneyInput, Select, StatCard, Textarea, cx, naira, shortDate } from '@/components/ui';

/**
 * AI for Teachers: AI packs schools (and teachers) buy, the AI fund that pays the
 * AI provider, and packs paid outside Paystack. Backend: /super-admin/ai/packs.
 */

interface Pack {
  key: string;
  name: string;
  price: number;
  uses: number;
  for: 'school' | 'teacher';
}

interface Settings {
  packs: Pack[];
  days: number;
  scanUses: number;
  fundSharePercent: number;
  fund: { subaccountCode: string; bankName: string; accountName: string; accountLast4: string } | null;
  dollarRate: number;
  prices: Record<string, { inPerM: number; outPerM: number }>;
  lowBalance: number;
  since: string;
}

interface Purchase {
  id: string;
  reference: string;
  forTeacher: boolean;
  pack: string;
  uses: number;
  usesLeft: number;
  amount: number;
  method: string;
  status: 'PENDING' | 'SUCCESSFUL' | 'REJECTED';
  endsAt: string | null;
  active: boolean;
  by: string | null;
  note: string | null;
  date: string;
  schoolId: string;
  schoolName: string;
}

interface Overview {
  settings: Settings;
  fund: { byKind: Record<string, number>; received: number; spent: number; balance: number; since: string; perDay: number; daysLeft: number | null; low: boolean };
  month: { revenue: number; toFund: number; payments: number; cost: { free: number; packs: number; tutor: number; total: number } };
  schools: Array<{ schoolId: string; schoolName: string; packs: string[]; usesLeft: number; uses: number; endsAt: string; teacherTopUps: number; usedMonth: number; costMonth: number }>;
  purchases: Purchase[];
  entries: Array<{ id: string; kind: string; amount: number; note: string | null; by: string | null; date: string }>;
}

const errMsg = (e: any, fallback: string) => e?.response?.data?.message || e?.message || fallback;
const get = async <T,>(url: string, params?: Record<string, unknown>) => (await apiClient.get(url, { params })).data.data as T;
const METHOD: Record<string, string> = { PAYSTACK: 'Paystack', OFFLINE_BANK_TRANSFER: 'Bank transfer', MANUAL_CASH: 'Cash', MANUAL_WIRE: 'Wire' };
const ENTRY: Record<string, string> = { SPLIT: 'Paystack split', DEPOSIT: 'Deposit', WITHDRAW: 'Withdrawal', ADJUST: 'Adjustment' };

export const AiPacksView: React.FC = () => {
  const [data, setData] = useState<Overview | null>(null);
  const [loading, setLoading] = useState(true);
  const [modal, setModal] = useState<null | 'settings' | 'fund' | 'record' | 'wallet'>(null);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      setData(await get<Overview>('/ai/packs'));
    } catch (e) {
      toast.error(errMsg(e, "Couldn't load AI packs."));
    } finally {
      setLoading(false);
    }
  }, []);
  useEffect(() => {
    void load();
  }, [load]);

  const end = async (p: Purchase) => {
    if (!window.confirm(`End ${p.pack} for ${p.schoolName} now? Its ${p.usesLeft} unused uses will be removed.`)) return;
    try {
      await apiClient.post(`/ai/packs/purchases/${p.id}/end`);
      toast.success('Pack ended');
      void load();
    } catch (e) {
      toast.error(errMsg(e, "Couldn't end the pack"));
    }
  };

  if (loading && !data) {
    return (
      <Card>
        <div className="h-64 animate-pulse rounded-lg bg-slate-100 dark:bg-slate-800" />
      </Card>
    );
  }
  if (!data) return <EmptyState title="AI packs couldn't load" action={<Button onClick={() => void load()}>Try again</Button>} />;

  const { settings: s, fund, month } = data;
  return (
    <div className="space-y-6">
      <div className="flex flex-wrap justify-end gap-2">
        <Button icon={<Settings2 className="size-4" />} onClick={() => setModal('settings')}>
          Packs & prices
        </Button>
        <Button icon={<Wallet className="size-4" />} onClick={() => setModal('wallet')}>
          Money in / out of the fund
        </Button>
        <Button variant="primary" icon={<Plus className="size-4" />} onClick={() => setModal('record')}>
          Add a pack (bank / cash / free)
        </Button>
      </div>

      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard
          label="AI fund balance"
          value={<span className={cx(fund.low && 'text-red-600')}>{naira(Math.round(fund.balance))}</span>}
          hint={
            <span className="inline-flex flex-wrap items-center gap-1.5">
              {fund.low ? <Badge tone="danger" dot>Low: top up the AI card</Badge> : <Badge tone="success" dot>Healthy</Badge>}
              {fund.daysLeft !== null && <span>lasts ~{fund.daysLeft} days</span>}
            </span>
          }
          icon={<Wallet className="size-4" />}
        />
        <StatCard label="AI cost per day" value={naira(Math.round(fund.perDay))} hint="Average of the last 14 days" />
        <StatCard
          label="AI packs paid this month"
          value={naira(month.revenue)}
          hint={`${month.payments} payment${month.payments === 1 ? '' : 's'} · ${naira(month.toFund)} to the AI fund`}
          icon={<Banknote className="size-4" />}
        />
        <StatCard
          label="AI cost this month"
          value={naira(Math.round(month.cost.total))}
          hint={`Packs ${naira(Math.round(month.cost.packs))} · Free plan AI ${naira(Math.round(month.cost.free))} · AI Tutor ${naira(Math.round(month.cost.tutor))}`}
        />
      </div>

      <Card>
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <h3 className="flex items-center gap-2 text-sm font-semibold text-slate-900 dark:text-white">
              <Landmark className="size-4" /> AI fund account
            </h3>
            {s.fund ? (
              <p className="mt-1 text-sm text-slate-600 dark:text-slate-300">
                {s.fund.accountName} · {s.fund.bankName} · ****{s.fund.accountLast4}. Paystack sends <b>{s.fundSharePercent}%</b> of every AI pack paid online here;
                the rest goes to Schola's account (Schola bears Paystack's fee).
              </p>
            ) : (
              <p className="mt-1 text-sm text-amber-700 dark:text-amber-300">
                Not set up: AI pack payments all go to Schola's main account. Add the account that funds the AI card so its share is split off automatically.
              </p>
            )}
            <p className="mt-1 text-xs text-slate-500">
              Balance = money into the fund ({naira(Math.round(fund.received))}) − AI costs since {shortDate(fund.since)} ({naira(Math.round(fund.spent))}). Costs are worked out from each AI
              call's tokens at the prices in "Packs & prices", so check them against the real AI bill now and then (use an adjustment to correct).
            </p>
          </div>
          <Button size="sm" icon={<Pencil className="size-3.5" />} onClick={() => setModal('fund')}>
            {s.fund ? 'Change' : 'Set up'}
          </Button>
        </div>
      </Card>

      <Card padded={false}>
        <div className="border-b border-slate-200 px-5 py-4 dark:border-slate-800">
          <h3 className="text-sm font-semibold text-slate-900 dark:text-white">Schools with AI packs now</h3>
        </div>
        {data.schools.length === 0 ? (
          <div className="p-5 text-sm text-slate-500">No school has an active pack.</div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead className="bg-slate-50 text-xs text-slate-500 dark:bg-slate-800/50">
                <tr>
                  <th className="px-5 py-2 text-left font-medium">School</th>
                  <th className="px-3 py-2 text-left font-medium">Pack</th>
                  <th className="px-3 py-2 text-right font-medium">Uses left</th>
                  <th className="px-3 py-2 text-right font-medium">Used this month</th>
                  <th className="px-3 py-2 text-right font-medium">AI cost this month</th>
                  <th className="px-5 py-2 text-left font-medium">Ends</th>
                </tr>
              </thead>
              <tbody>
                {data.schools.map((x) => (
                  <tr key={x.schoolId} className="border-t border-slate-100 dark:border-slate-800">
                    <td className="px-5 py-2.5 font-medium">{x.schoolName}</td>
                    <td className="px-3 py-2.5">
                      {x.packs.join(', ') || '—'}
                      {x.teacherTopUps > 0 && <span className="text-slate-500"> + {x.teacherTopUps} teacher top-up{x.teacherTopUps === 1 ? '' : 's'}</span>}
                    </td>
                    <td className="px-3 py-2.5 text-right tabular">
                      {x.uses ? (
                        <span className={cx(x.usesLeft / x.uses < 0.1 && 'text-amber-600')}>
                          {x.usesLeft.toLocaleString()} / {x.uses.toLocaleString()}
                        </span>
                      ) : (
                        '—'
                      )}
                    </td>
                    <td className="px-3 py-2.5 text-right tabular">{x.usedMonth.toLocaleString()}</td>
                    <td className="px-3 py-2.5 text-right tabular">{naira(Math.round(x.costMonth))}</td>
                    <td className="px-5 py-2.5">{shortDate(x.endsAt)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Card>

      <Card padded={false}>
        <div className="border-b border-slate-200 px-5 py-4 dark:border-slate-800">
          <h3 className="text-sm font-semibold text-slate-900 dark:text-white">Pack payments</h3>
        </div>
        {data.purchases.length === 0 ? (
          <div className="p-5 text-sm text-slate-500">No AI packs bought yet.</div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <tbody>
                {data.purchases.map((p) => (
                  <tr key={p.id} className="border-t border-slate-100 first:border-t-0 dark:border-slate-800">
                    <td className="whitespace-nowrap px-5 py-2.5 text-slate-500">{shortDate(p.date)}</td>
                    <td className="px-3 py-2.5">
                      <div className="font-medium">{p.schoolName}</div>
                      <div className="text-xs text-slate-500">
                        {p.pack} · {p.uses} uses{p.forTeacher ? ` · teacher: ${p.by}` : ''}
                      </div>
                    </td>
                    <td className="px-3 py-2.5 text-right tabular">{p.amount ? naira(p.amount) : 'Free'}</td>
                    <td className="px-3 py-2.5">{METHOD[p.method] ?? p.method}</td>
                    <td className="px-3 py-2.5">
                      {p.active ? (
                        <Badge tone="success">{p.usesLeft} left</Badge>
                      ) : p.status === 'SUCCESSFUL' ? (
                        <Badge>Ended</Badge>
                      ) : p.status === 'PENDING' ? (
                        <Badge tone="warning">Not paid</Badge>
                      ) : (
                        <Badge tone="danger">{p.note?.startsWith('Not activated') ? 'Check' : 'Failed'}</Badge>
                      )}
                    </td>
                    <td className="px-5 py-2.5 text-right">
                      {p.active && (
                        <Button size="sm" variant="ghost" onClick={() => void end(p)}>
                          End
                        </Button>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Card>

      <Card padded={false}>
        <div className="border-b border-slate-200 px-5 py-4 dark:border-slate-800">
          <h3 className="text-sm font-semibold text-slate-900 dark:text-white">AI fund: money in and out</h3>
        </div>
        {data.entries.length === 0 ? (
          <div className="p-5 text-sm text-slate-500">Nothing yet.</div>
        ) : (
          <table className="w-full text-sm">
            <tbody>
              {data.entries.map((e) => (
                <tr key={e.id} className="border-t border-slate-100 first:border-t-0 dark:border-slate-800">
                  <td className="whitespace-nowrap px-5 py-2.5 text-slate-500">{shortDate(e.date)}</td>
                  <td className="px-3 py-2.5">{ENTRY[e.kind] ?? e.kind}</td>
                  <td className="px-3 py-2.5 text-slate-500">{e.note}</td>
                  <td className={cx('px-5 py-2.5 text-right tabular', e.amount < 0 && 'text-red-600')}>
                    {e.amount < 0 ? '−' : '+'}
                    {naira(Math.abs(e.amount))}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </Card>

      {modal === 'settings' && <SettingsModal settings={s} onClose={() => setModal(null)} onSaved={load} />}
      {modal === 'fund' && <FundModal settings={s} onClose={() => setModal(null)} onSaved={load} />}
      {modal === 'record' && <RecordModal settings={s} onClose={() => setModal(null)} onSaved={load} />}
      {modal === 'wallet' && <WalletModal onClose={() => setModal(null)} onSaved={load} />}
    </div>
  );
};

type ModalProps = { onClose: () => void; onSaved: () => void | Promise<void> };

const SettingsModal: React.FC<ModalProps & { settings: Settings }> = ({ settings, onClose, onSaved }) => {
  const [packs, setPacks] = useState<Pack[]>(settings.packs);
  const [form, setForm] = useState({
    days: String(settings.days),
    scanUses: String(settings.scanUses),
    fundSharePercent: String(settings.fundSharePercent),
    dollarRate: String(settings.dollarRate),
    lowBalance: String(settings.lowBalance),
  });
  const [prices, setPrices] = useState(settings.prices);
  const [busy, setBusy] = useState(false);
  const setPack = (i: number, patch: Partial<Pack>) => setPacks((p) => p.map((x, j) => (j === i ? { ...x, ...patch } : x)));

  const save = async () => {
    setBusy(true);
    try {
      await apiClient.put('/ai/packs/settings', { ...Object.fromEntries(Object.entries(form).map(([k, v]) => [k, Number(v)])), packs, prices });
      toast.success('Saved');
      await onSaved();
      onClose();
    } catch (e) {
      toast.error(errMsg(e, "Couldn't save"));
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
      title="Packs & prices"
      description="What schools and teachers can buy. Changes apply to new payments; packs already bought keep their uses."
      footer={
        <>
          <Button onClick={onClose} disabled={busy}>Cancel</Button>
          <Button variant="primary" loading={busy} onClick={() => void save()}>Save</Button>
        </>
      }
    >
      <div className="space-y-5">
        <div className="space-y-2">
          {packs.map((p, i) => (
            <div key={i} className="grid grid-cols-2 gap-2 sm:grid-cols-[1fr_1fr_8rem_7rem_8rem_auto] sm:items-center">
              <Input placeholder="Key" value={p.key} onChange={(e) => setPack(i, { key: e.target.value })} />
              <Input placeholder="Name" value={p.name} onChange={(e) => setPack(i, { name: e.target.value })} />
              <MoneyInput value={p.price} onChange={(e) => setPack(i, { price: Number(e.target.value) })} />
              <Input type="number" min="1" value={p.uses} onChange={(e) => setPack(i, { uses: Number(e.target.value) })} title="AI uses" />
              <Select value={p.for} onChange={(e) => setPack(i, { for: e.target.value as Pack['for'] })}>
                <option value="school">School pack</option>
                <option value="teacher">Teacher top-up</option>
              </Select>
              <Button size="sm" variant="ghost" onClick={() => setPacks((x) => x.filter((_, j) => j !== i))}>
                Remove
              </Button>
            </div>
          ))}
          <Button size="sm" icon={<Plus className="size-3.5" />} onClick={() => setPacks((x) => [...x, { key: '', name: '', price: 0, uses: 0, for: 'school' }])}>
            Add pack
          </Button>
          <p className="text-xs text-slate-500">Columns: key (no spaces), name, price, AI uses, who buys it. Teachers are offered the first teacher top-up.</p>
        </div>
        <div className="grid gap-4 sm:grid-cols-3">
          <Field label="A pack lasts (days)">
            <Input type="number" value={form.days} onChange={(e) => setForm({ ...form, days: e.target.value })} />
          </Field>
          <Field label="Pack uses per scanned page">
            <Input type="number" value={form.scanUses} onChange={(e) => setForm({ ...form, scanUses: e.target.value })} />
          </Field>
          <Field label="Share to the AI fund (%)" hint="Of each pack paid online">
            <Input type="number" value={form.fundSharePercent} onChange={(e) => setForm({ ...form, fundSharePercent: e.target.value })} />
          </Field>
          <Field label="Naira per US dollar" hint="For working out AI costs">
            <Input type="number" value={form.dollarRate} onChange={(e) => setForm({ ...form, dollarRate: e.target.value })} />
          </Field>
          <Field label="Alert when the fund is below">
            <MoneyInput value={form.lowBalance} onChange={(e) => setForm({ ...form, lowBalance: e.target.value })} />
          </Field>
        </div>
        <div>
          <h4 className="mb-2 text-sm font-medium">AI prices (US$ per million tokens)</h4>
          <div className="space-y-2">
            {Object.entries(prices).map(([k, v]) => (
              <div key={k} className="grid grid-cols-[10rem_1fr_1fr] items-center gap-2 text-sm">
                <span className="text-slate-600 dark:text-slate-300">{k === 'openai-compatible' ? 'Groq (backup)' : k === 'gemini' ? 'Gemini' : k}</span>
                <Input type="number" step="0.01" value={v.inPerM} onChange={(e) => setPrices({ ...prices, [k]: { ...v, inPerM: Number(e.target.value) } })} title="Input" />
                <Input type="number" step="0.01" value={v.outPerM} onChange={(e) => setPrices({ ...prices, [k]: { ...v, outPerM: Number(e.target.value) } })} title="Output" />
              </div>
            ))}
          </div>
          <p className="mt-1 text-xs text-slate-500">Input, then output. Check them against the provider's price page.</p>
        </div>
      </div>
    </Modal>
  );
};

const FundModal: React.FC<ModalProps & { settings: Settings }> = ({ settings, onClose, onSaved }) => {
  const [banks, setBanks] = useState<Array<{ name: string; code: string }>>([]);
  const [bankCode, setBankCode] = useState('');
  const [accountNumber, setAccountNumber] = useState('');
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    get<Array<{ name: string; code: string }>>('/ai/packs/banks')
      .then(setBanks)
      .catch((e) => toast.error(errMsg(e, "Couldn't load banks")));
  }, []);

  const save = async () => {
    setBusy(true);
    try {
      const f = (await apiClient.put('/ai/packs/fund', { bankCode, accountNumber })).data.data as Settings['fund'];
      toast.success(`AI fund account set: ${f?.accountName}`);
      await onSaved();
      onClose();
    } catch (e) {
      toast.error(errMsg(e, "Couldn't save the account"));
    } finally {
      setBusy(false);
    }
  };
  const remove = async () => {
    if (!window.confirm('Stop splitting? AI pack payments will then go wholly to Schola’s main account.')) return;
    setBusy(true);
    try {
      await apiClient.delete('/ai/packs/fund');
      toast.success('AI fund account removed');
      await onSaved();
      onClose();
    } catch (e) {
      toast.error(errMsg(e, "Couldn't remove it"));
    } finally {
      setBusy(false);
    }
  };

  return (
    <Modal
      open
      onClose={onClose}
      busy={busy}
      title="AI fund account"
      description="The bank account that pays for AI (for example the account behind the dollar card on the AI provider). Paystack checks the account name and sends the fund's share of each online pack payment straight to it."
      footer={
        <>
          {settings.fund && (
            <Button variant="danger" onClick={() => void remove()} disabled={busy} className="sm:mr-auto">
              Remove
            </Button>
          )}
          <Button onClick={onClose} disabled={busy}>Cancel</Button>
          <Button variant="primary" loading={busy} disabled={!bankCode || accountNumber.length !== 10} onClick={() => void save()}>
            Save account
          </Button>
        </>
      }
    >
      <div className="space-y-4">
        {settings.fund && (
          <p className="rounded-lg bg-slate-50 px-3 py-2 text-sm dark:bg-slate-800">
            Now: {settings.fund.accountName} · {settings.fund.bankName} · ****{settings.fund.accountLast4}
          </p>
        )}
        <Field label="Bank">
          <Select value={bankCode} onChange={(e) => setBankCode(e.target.value)}>
            <option value="">Choose the bank…</option>
            {banks.map((b) => (
              <option key={b.code} value={b.code}>
                {b.name}
              </option>
            ))}
          </Select>
        </Field>
        <Field label="Account number">
          <Input inputMode="numeric" maxLength={10} value={accountNumber} onChange={(e) => setAccountNumber(e.target.value.replace(/\D/g, ''))} />
        </Field>
      </div>
    </Modal>
  );
};

const RecordModal: React.FC<ModalProps & { settings: Settings }> = ({ settings, onClose, onSaved }) => {
  const [q, setQ] = useState('');
  const [schools, setSchools] = useState<Array<{ id: string; schoolName: string; email: string }>>([]);
  const [school, setSchool] = useState<{ id: string; schoolName: string } | null>(null);
  const [staff, setStaff] = useState<Array<{ id: string; fullname: string }>>([]);
  const [form, setForm] = useState({ staffId: '', packKey: settings.packs[0]?.key ?? '', amount: '', uses: '', method: 'OFFLINE_BANK_TRANSFER', toFund: '', note: '' });
  const [busy, setBusy] = useState(false);
  const pack = settings.packs.find((p) => p.key === form.packKey);

  useEffect(() => {
    const t = setTimeout(() => {
      get<typeof schools>('/ai/packs/schools', { q })
        .then(setSchools)
        .catch(() => undefined);
    }, 250);
    return () => clearTimeout(t);
  }, [q]);
  useEffect(() => {
    if (!school) return setStaff([]);
    get<typeof staff>(`/ai/packs/schools/${school.id}/staff`)
      .then(setStaff)
      .catch(() => setStaff([]));
  }, [school]);

  const save = async () => {
    if (!school) return;
    setBusy(true);
    try {
      await apiClient.post('/ai/packs/purchases', { schoolId: school.id, ...form, staffId: form.staffId || null });
      toast.success(`${pack?.name ?? 'Pack'} added for ${school.schoolName}`);
      await onSaved();
      onClose();
    } catch (e) {
      toast.error(errMsg(e, "Couldn't add the pack"));
    } finally {
      setBusy(false);
    }
  };

  return (
    <Modal
      open
      onClose={onClose}
      busy={busy}
      title="Add a pack"
      description="For a school that paid by bank transfer or cash, or a pack you give free (amount 0). It starts now."
      footer={
        <>
          <Button onClick={onClose} disabled={busy}>Cancel</Button>
          <Button variant="primary" loading={busy} disabled={!school || !pack} onClick={() => void save()}>
            Add pack
          </Button>
        </>
      }
    >
      <div className="space-y-4">
        {school ? (
          <div className="flex items-center justify-between rounded-lg bg-slate-50 px-3 py-2 text-sm dark:bg-slate-800">
            <span className="font-medium">{school.schoolName}</span>
            <Button size="sm" variant="ghost" onClick={() => setSchool(null)}>
              Change
            </Button>
          </div>
        ) : (
          <Field label="School">
            <Input placeholder="Search schools…" value={q} onChange={(e) => setQ(e.target.value)} />
            <div className="mt-2 max-h-48 overflow-y-auto rounded-lg border border-slate-200 dark:border-slate-700">
              {schools.map((x) => (
                <button key={x.id} type="button" className="block w-full px-3 py-2 text-left text-sm hover:bg-slate-50 dark:hover:bg-slate-800" onClick={() => setSchool(x)}>
                  {x.schoolName} <span className="text-xs text-slate-500">{x.email}</span>
                </button>
              ))}
              {schools.length === 0 && <p className="px-3 py-2 text-sm text-slate-500">No schools found.</p>}
            </div>
          </Field>
        )}
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Pack">
            <Select value={form.packKey} onChange={(e) => setForm({ ...form, packKey: e.target.value })}>
              {settings.packs.map((p) => (
                <option key={p.key} value={p.key}>
                  {p.name} · {naira(p.price)} · {p.uses} uses{p.for === 'teacher' ? ' (teacher)' : ''}
                </option>
              ))}
            </Select>
          </Field>
          <Field label="For" hint="Leave as the whole school, or pick one teacher for a personal top-up.">
            <Select value={form.staffId} onChange={(e) => setForm({ ...form, staffId: e.target.value })} disabled={!school}>
              <option value="">The whole school</option>
              {staff.map((x) => (
                <option key={x.id} value={x.id}>
                  {x.fullname}
                </option>
              ))}
            </Select>
          </Field>
          <Field label="Amount paid" hint={`Empty = the pack price (${naira(pack?.price ?? 0)}). 0 = free.`}>
            <MoneyInput value={form.amount} onChange={(e) => setForm({ ...form, amount: e.target.value })} />
          </Field>
          <Field label="AI uses" hint={`Empty = ${pack?.uses ?? 0}`}>
            <Input type="number" min="1" value={form.uses} onChange={(e) => setForm({ ...form, uses: e.target.value })} />
          </Field>
          <Field label="Paid by">
            <Select value={form.method} onChange={(e) => setForm({ ...form, method: e.target.value })}>
              <option value="OFFLINE_BANK_TRANSFER">Bank transfer</option>
              <option value="MANUAL_CASH">Cash</option>
              <option value="MANUAL_WIRE">Wire</option>
            </Select>
          </Field>
          <Field label="Moved to the AI fund" hint="If you moved part of this money to the AI fund account">
            <MoneyInput value={form.toFund} onChange={(e) => setForm({ ...form, toFund: e.target.value })} />
          </Field>
        </div>
        <Field label="Note">
          <Textarea rows={2} value={form.note} onChange={(e) => setForm({ ...form, note: e.target.value })} placeholder="e.g. Transfer from GTBank, 31 Dec" />
        </Field>
      </div>
    </Modal>
  );
};

const WalletModal: React.FC<ModalProps> = ({ onClose, onSaved }) => {
  const [kind, setKind] = useState<'DEPOSIT' | 'WITHDRAW' | 'ADJUST'>('DEPOSIT');
  const [amount, setAmount] = useState('');
  const [note, setNote] = useState('');
  const [busy, setBusy] = useState(false);
  const save = async () => {
    setBusy(true);
    try {
      await apiClient.post('/ai/packs/wallet', { kind, amount: Number(amount), note });
      toast.success('AI fund updated');
      await onSaved();
      onClose();
    } catch (e) {
      toast.error(errMsg(e, "Couldn't save"));
    } finally {
      setBusy(false);
    }
  };
  return (
    <Modal
      open
      onClose={onClose}
      busy={busy}
      size="sm"
      title="Money in / out of the AI fund"
      description="Paystack's split is added on its own. Use this for money you move by hand, or to correct the balance to the real AI bill."
      footer={
        <>
          <Button onClick={onClose} disabled={busy}>Cancel</Button>
          <Button variant="primary" loading={busy} disabled={!Number(amount)} onClick={() => void save()}>
            Save
          </Button>
        </>
      }
    >
      <div className="space-y-4">
        <Field label="What">
          <Select value={kind} onChange={(e) => setKind(e.target.value as typeof kind)}>
            <option value="DEPOSIT">Deposit: money put into the fund</option>
            <option value="WITHDRAW">Withdrawal: money taken out</option>
            <option value="ADJUST">Adjustment (+ or −) to match the real bill</option>
          </Select>
        </Field>
        <Field label="Amount (₦)" hint={kind === 'ADJUST' ? 'Negative takes money off the balance.' : undefined}>
          <Input type="number" value={amount} onChange={(e) => setAmount(e.target.value)} />
        </Field>
        <Field label="Note">
          <Input value={note} onChange={(e) => setNote(e.target.value)} />
        </Field>
      </div>
    </Modal>
  );
};
