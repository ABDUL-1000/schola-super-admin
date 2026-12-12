import React, { useCallback, useEffect, useState } from 'react';
import { toast } from 'sonner';
import { Baby, CircleDollarSign, GraduationCap, RefreshCw, Receipt } from 'lucide-react';
import { apiClient } from '@/lib/api';
import { Badge, Button, Card, EmptyState, Segmented, StatCard, naira, shortDate } from '@/components/ui';

/**
 * Schola Learn sales: parents paying for plans with Paystack (to Schola's account).
 * Payments confirm themselves (on return from checkout, or by Paystack's webhook);
 * "Check" asks Paystack again about one that is still pending or was held back.
 */

interface Payment {
  reference: string;
  parent: string;
  email: string | null;
  track: 'KIDS' | 'STUDENT';
  period: 'MONTH' | 'TERM';
  amount: number;
  children: string[];
  status: 'PENDING' | 'SUCCESSFUL' | 'REJECTED';
  note: string | null;
  date: string;
}
interface Sales {
  totals: { allTime: number; allTimeCount: number; thisMonth: number; thisMonthCount: number; activeKids: number; activeStudents: number };
  page: number;
  pages: number;
  payments: Payment[];
}
type Filter = 'ALL' | Payment['status'];

const errMsg = (e: any, fallback: string) => e?.response?.data?.message || e?.message || fallback;
const TONE = { SUCCESSFUL: 'success', PENDING: 'warning', REJECTED: 'danger' } as const;
const LABEL = { SUCCESSFUL: 'Paid', PENDING: 'Pending', REJECTED: 'Not paid' } as const;

export const LearnSalesView: React.FC = () => {
  const [data, setData] = useState<Sales | null>(null);
  const [filter, setFilter] = useState<Filter>('ALL');
  const [page, setPage] = useState(1);
  const [checking, setChecking] = useState<string | null>(null);

  const load = useCallback(async () => {
    try {
      const r = await apiClient.get('/learning/payments', { params: { status: filter === 'ALL' ? undefined : filter, page } });
      setData(r.data.data);
    } catch (e) {
      toast.error(errMsg(e, "Couldn't load Learn payments."));
    }
  }, [filter, page]);
  useEffect(() => {
    void load();
  }, [load]);

  const check = async (reference: string) => {
    setChecking(reference);
    try {
      const r = await apiClient.post(`/learning/payments/${encodeURIComponent(reference)}/check`);
      const res = r.data.data as { status: string; message: string };
      if (res.status === 'SUCCESSFUL') toast.success(res.message);
      else toast.info(res.message);
      await load();
    } catch (e) {
      toast.error(errMsg(e, "Couldn't check this payment."));
    } finally {
      setChecking(null);
    }
  };

  const t = data?.totals;
  return (
    <div className="space-y-4">
      <div>
        <h2 className="flex items-center gap-2 text-lg font-semibold">
          <Receipt className="size-5" /> Learn sales
        </h2>
        <p className="text-sm text-slate-500">Parents paying for lessons online. Paystack payments confirm themselves and open the lessons straight away.</p>
      </div>

      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <StatCard label="This month" value={naira(t?.thisMonth)} hint={`${t?.thisMonthCount ?? 0} payment${t?.thisMonthCount === 1 ? '' : 's'}`} icon={<CircleDollarSign className="size-4" />} />
        <StatCard label="All time" value={naira(t?.allTime)} hint={`${t?.allTimeCount ?? 0} payment${t?.allTimeCount === 1 ? '' : 's'}`} icon={<CircleDollarSign className="size-4" />} />
        <StatCard label="Kids with a plan" value={t?.activeKids ?? 0} hint="Nursery & primary, right now" icon={<Baby className="size-4" />} />
        <StatCard label="Students with a plan" value={t?.activeStudents ?? 0} hint="JSS – SS, right now" icon={<GraduationCap className="size-4" />} />
      </div>

      <Card padded={false}>
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 p-4 dark:border-slate-800">
          <Segmented<Filter>
            value={filter}
            onChange={(v) => {
              setFilter(v);
              setPage(1);
            }}
            options={[
              { value: 'ALL', label: 'All' },
              { value: 'SUCCESSFUL', label: 'Paid' },
              { value: 'PENDING', label: 'Pending' },
              { value: 'REJECTED', label: 'Not paid' },
            ]}
          />
          <Button variant="secondary" onClick={() => void load()}>
            <RefreshCw className="size-4" /> Refresh
          </Button>
        </div>

        {!data ? (
          <div className="m-4 h-40 animate-pulse rounded-lg bg-slate-100 dark:bg-slate-800" />
        ) : !data.payments.length ? (
          <EmptyState icon={<Receipt className="size-6" />} title="No payments yet" text="When parents pay for Schola Learn, they show up here." />
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead className="bg-slate-50 text-left text-xs uppercase tracking-wide text-slate-500 dark:bg-slate-800/50">
                <tr>
                  <th className="p-3">Date</th>
                  <th className="p-3">Parent</th>
                  <th className="p-3">Children</th>
                  <th className="p-3">Plan</th>
                  <th className="p-3 text-right">Amount</th>
                  <th className="p-3">Status</th>
                  <th className="p-3" />
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                {data.payments.map((p) => (
                  <tr key={p.reference} className="align-top">
                    <td className="whitespace-nowrap p-3">
                      {shortDate(p.date)}
                      <div className="font-mono text-xs text-slate-400">{p.reference}</div>
                    </td>
                    <td className="p-3">
                      <div className="font-medium">{p.parent}</div>
                      {p.email && <div className="text-xs text-slate-500">{p.email}</div>}
                    </td>
                    <td className="p-3">{p.children.join(', ')}</td>
                    <td className="whitespace-nowrap p-3">
                      {p.track === 'KIDS' ? 'Kids' : 'JSS – SS'} · {p.period === 'MONTH' ? 'Monthly' : 'Per term'}
                    </td>
                    <td className="p-3 text-right font-semibold tabular">{naira(p.amount)}</td>
                    <td className="p-3">
                      <Badge tone={TONE[p.status]}>{LABEL[p.status]}</Badge>
                      {p.note && p.status !== 'SUCCESSFUL' && <div className="mt-1 max-w-[240px] text-xs text-slate-500">{p.note}</div>}
                    </td>
                    <td className="p-3 text-right">
                      {p.status !== 'SUCCESSFUL' && (
                        <Button variant="secondary" loading={checking === p.reference} onClick={() => void check(p.reference)}>
                          Check
                        </Button>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}

        {data && data.pages > 1 && (
          <div className="flex items-center justify-end gap-2 border-t border-slate-200 p-3 text-sm dark:border-slate-800">
            <Button variant="secondary" disabled={page <= 1} onClick={() => setPage(page - 1)}>
              Previous
            </Button>
            <span className="text-slate-500">
              Page {data.page} of {data.pages}
            </span>
            <Button variant="secondary" disabled={page >= data.pages} onClick={() => setPage(page + 1)}>
              Next
            </Button>
          </div>
        )}
      </Card>
    </div>
  );
};
