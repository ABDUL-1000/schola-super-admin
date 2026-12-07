import React, { useCallback, useEffect, useState } from 'react';
import { toast } from 'sonner';
import { AlertTriangle, Banknote, Landmark, Percent, Receipt, Settings2 } from 'lucide-react';
import { apiClient } from '@/lib/api';
import { Badge, Button, Card, EmptyState, Field, Input, Modal, StatCard, naira, shortDate } from '@/components/ui';

/**
 * Online school-fee payments across Schola: Schola's fee per payment, each
 * school's payout account (money settles to schools directly), and payments
 * that were flagged instead of credited.
 */

interface Settings {
  platform: { flat: number; percent: number };
  gateway: { percent: number; flat: number; flatWaivedBelow: number; cap: number };
}
interface Overview {
  totals: { fees: number; platform: number; payments: number; subscriptions: number; subscriptionPayments: number };
  schools: Array<{
    schoolId: string;
    schoolName: string;
    slug: string;
    bankName: string;
    accountNumber: string;
    accountName: string;
    chargeBearer: 'PARENT' | 'SCHOOL';
    active: boolean;
    linked: boolean;
    since: string | null;
    onlineFees: number;
    platformFees: number;
    payments: number;
  }>;
  flagged: Array<{ reference: string; school: string; amount: number; reason: string | null; at: string }>;
}
interface PayrollWallets {
  totalHeld: number;
  inTransit: { amount: number; count: number };
  wallets: Array<{ schoolId: string; schoolName: string; slug: string; balance: number; toppedUp: number; salariesSent: number; updatedAt: string }>;
}

const errMsg = (e: any, fallback: string) => e?.response?.data?.message || e?.message || fallback;

export const FeePaymentsView: React.FC = () => {
  const [data, setData] = useState<Overview | null>(null);
  const [settings, setSettings] = useState<Settings | null>(null);
  const [editing, setEditing] = useState(false);
  const [wallets, setWallets] = useState<PayrollWallets | null>(null);

  const load = useCallback(async () => {
    try {
      const [o, s, w] = await Promise.all([apiClient.get('/payments/overview'), apiClient.get('/payments/settings'), apiClient.get('/payments/payroll-wallets')]);
      setData(o.data.data);
      setSettings(s.data.data);
      setWallets(w.data.data);
    } catch (e) {
      toast.error(errMsg(e, "Couldn't load payments."));
    }
  }, []);
  useEffect(() => {
    void load();
  }, [load]);

  const toggle = async (schoolId: string, active: boolean) => {
    try {
      await apiClient.patch(`/payments/schools/${schoolId}`, { active });
      toast.success(active ? 'Online payments switched on' : 'Online payments switched off');
      void load();
    } catch (e) {
      toast.error(errMsg(e, "Couldn't change it."));
    }
  };

  if (!data || !settings) {
    return (
      <Card>
        <div className="h-64 animate-pulse rounded-lg bg-slate-100 dark:bg-slate-800" />
      </Card>
    );
  }
  const fee = [settings.platform.flat ? naira(settings.platform.flat) : '', settings.platform.percent ? `${settings.platform.percent}%` : ''].filter(Boolean).join(' + ') || 'None';

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <p className="text-sm text-slate-500 dark:text-slate-400">Money settles straight into each school's bank. Schola keeps only its fee per payment.</p>
        <Button onClick={() => setEditing(true)}>
          <Settings2 className="size-4" /> Schola's fee
        </Button>
      </div>
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <StatCard label="School fees paid online" value={naira(data.totals.fees)} hint={`${data.totals.payments.toLocaleString()} payments`} icon={<Banknote className="size-4" />} />
        <StatCard label="Schola's fees earned" value={naira(data.totals.platform)} hint={`Currently ${fee} per payment`} icon={<Percent className="size-4" />} />
        <StatCard label="Subscriptions received" value={naira(data.totals.subscriptions)} hint={`${data.totals.subscriptionPayments} payments`} icon={<Receipt className="size-4" />} />
        <StatCard label="Schools taking online payments" value={data.schools.filter((s) => s.active && s.linked).length} hint={`${data.schools.length} have a payout account`} icon={<Landmark className="size-4" />} />
      </div>

      {wallets && wallets.wallets.length > 0 && (
        <Card>
          <h2 className="flex items-center gap-2 font-semibold">
            <Banknote className="size-4" /> Payroll wallets
          </h2>
          <p className="mt-1 text-sm text-slate-500">
            Money schools have topped up to pay salaries. Schola holds it in its Paystack balance, so that balance must always be at least{' '}
            <span className="font-semibold text-slate-900 dark:text-slate-100">{naira(wallets.totalHeld + wallets.inTransit.amount)}</span>
            {wallets.inTransit.count > 0 && ` (including ${naira(wallets.inTransit.amount)} in ${wallets.inTransit.count} transfers being sent)`}.
          </p>
          <div className="mt-3 overflow-x-auto">
            <table className="w-full min-w-[640px] text-sm">
              <thead className="text-left text-xs text-slate-500">
                <tr>
                  <th className="pb-2">School</th>
                  <th className="pb-2 text-right">Balance</th>
                  <th className="pb-2 text-right">Topped up</th>
                  <th className="pb-2 text-right">Sent out (incl. transfer fees)</th>
                  <th className="pb-2">Last activity</th>
                </tr>
              </thead>
              <tbody>
                {wallets.wallets.map((w) => (
                  <tr key={w.schoolId} className="border-t border-slate-100 dark:border-slate-800">
                    <td className="py-2">{w.schoolName}</td>
                    <td className="py-2 text-right font-semibold">{naira(w.balance)}</td>
                    <td className="py-2 text-right">{naira(w.toppedUp)}</td>
                    <td className="py-2 text-right">{naira(w.salariesSent)}</td>
                    <td className="py-2 text-xs">{shortDate(w.updatedAt)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </Card>
      )}

      {data.flagged.length > 0 && (
        <Card>
          <h2 className="flex items-center gap-2 font-semibold text-amber-700 dark:text-amber-300">
            <AlertTriangle className="size-4" /> Payments not credited automatically
          </h2>
          <p className="mt-1 text-sm text-slate-500">Paystack reported something different from what was expected (amount, currency or destination). Check them on the Paystack dashboard.</p>
          <div className="mt-3 overflow-x-auto">
            <table className="w-full min-w-[640px] text-sm">
              <thead className="text-left text-xs text-slate-500">
                <tr>
                  <th className="pb-2">Reference</th>
                  <th className="pb-2">School</th>
                  <th className="pb-2">Amount</th>
                  <th className="pb-2">Why</th>
                  <th className="pb-2">When</th>
                </tr>
              </thead>
              <tbody>
                {data.flagged.map((f) => (
                  <tr key={f.reference} className="border-t border-slate-100 dark:border-slate-800">
                    <td className="py-2 font-mono text-xs">{f.reference}</td>
                    <td className="py-2">{f.school}</td>
                    <td className="py-2">{naira(f.amount)}</td>
                    <td className="py-2 text-xs">{f.reason}</td>
                    <td className="py-2 text-xs">{shortDate(f.at)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </Card>
      )}

      <Card padded={false}>
        {!data.schools.length ? (
          <EmptyState icon={<Landmark className="size-6" />} title="No payout accounts yet" text="Schools add their bank account in Settings → Billing in their portal." />
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[820px] text-sm">
              <thead className="bg-slate-50 text-left text-xs text-slate-500 dark:bg-slate-800/50">
                <tr>
                  <th className="p-3">School</th>
                  <th className="p-3">Settles into</th>
                  <th className="p-3">Charge paid by</th>
                  <th className="p-3 text-right">Received online</th>
                  <th className="p-3 text-right">Schola's fees</th>
                  <th className="p-3">Status</th>
                  <th className="p-3" />
                </tr>
              </thead>
              <tbody>
                {data.schools.map((s) => (
                  <tr key={s.schoolId} className="border-t border-slate-100 dark:border-slate-800">
                    <td className="p-3">
                      <div className="font-medium">{s.schoolName}</div>
                      <div className="text-xs text-slate-500">since {shortDate(s.since)}</div>
                    </td>
                    <td className="p-3">
                      <div>{s.accountName}</div>
                      <div className="text-xs text-slate-500">
                        {s.bankName} · {s.accountNumber}
                      </div>
                    </td>
                    <td className="p-3 text-xs">{s.chargeBearer === 'PARENT' ? 'Parents' : 'School'}</td>
                    <td className="p-3 text-right tabular">
                      {naira(s.onlineFees)}
                      <div className="text-xs text-slate-500">{s.payments} payments</div>
                    </td>
                    <td className="p-3 text-right tabular">{naira(s.platformFees)}</td>
                    <td className="p-3">{s.active && s.linked ? <Badge tone="success">Receiving</Badge> : <Badge tone="warning">Off</Badge>}</td>
                    <td className="p-3 text-right">
                      <Button variant="secondary" size="sm" onClick={() => void toggle(s.schoolId, !s.active)}>
                        {s.active ? 'Switch off' : 'Switch on'}
                      </Button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Card>

      {editing && <SettingsModal settings={settings} onClose={() => setEditing(false)} onSaved={(s) => setSettings(s)} />}
    </div>
  );
};

const SettingsModal: React.FC<{ settings: Settings; onClose: () => void; onSaved: (s: Settings) => void }> = ({ settings, onClose, onSaved }) => {
  const [s, setS] = useState(settings);
  const [busy, setBusy] = useState(false);
  const num = (v: string) => (v === '' ? 0 : Number(v));
  const save = async () => {
    setBusy(true);
    try {
      const r = await apiClient.put('/payments/settings', s);
      onSaved(r.data.data);
      toast.success("Schola's fee saved");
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
      title="Schola's fee on fee payments"
      footer={
        <>
          <Button variant="secondary" onClick={onClose}>
            Cancel
          </Button>
          <Button onClick={() => void save()} disabled={busy}>
            Save
          </Button>
        </>
      }
    >
      <div className="space-y-4">
        <p className="text-sm text-slate-500">Taken from each online school-fee payment by Paystack's split. Whoever the school chooses to pay the payment charge also pays this.</p>
        <div className="grid grid-cols-2 gap-3">
          <Field label="Flat fee (₦)" hint="e.g. 10">
            <Input type="number" min={0} max={1000} value={s.platform.flat} onChange={(e) => setS({ ...s, platform: { ...s.platform, flat: num(e.target.value) } })} />
          </Field>
          <Field label="Percentage (%)" hint="e.g. 0.5 (max 5)">
            <Input type="number" min={0} max={5} step={0.05} value={s.platform.percent} onChange={(e) => setS({ ...s, platform: { ...s.platform, percent: num(e.target.value) } })} />
          </Field>
        </div>
        <details className="text-sm">
          <summary className="cursor-pointer text-slate-500">Paystack's pricing (only change if Paystack changes it)</summary>
          <div className="mt-3 grid grid-cols-2 gap-3">
            <Field label="Percentage (%)">
              <Input type="number" step={0.05} value={s.gateway.percent} onChange={(e) => setS({ ...s, gateway: { ...s.gateway, percent: num(e.target.value) } })} />
            </Field>
            <Field label="Flat (₦)">
              <Input type="number" value={s.gateway.flat} onChange={(e) => setS({ ...s, gateway: { ...s.gateway, flat: num(e.target.value) } })} />
            </Field>
            <Field label="Flat waived below (₦)">
              <Input type="number" value={s.gateway.flatWaivedBelow} onChange={(e) => setS({ ...s, gateway: { ...s.gateway, flatWaivedBelow: num(e.target.value) } })} />
            </Field>
            <Field label="Cap per payment (₦)">
              <Input type="number" value={s.gateway.cap} onChange={(e) => setS({ ...s, gateway: { ...s.gateway, cap: num(e.target.value) } })} />
            </Field>
          </div>
        </details>
      </div>
    </Modal>
  );
};
