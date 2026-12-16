import React, { useEffect, useMemo, useState } from 'react';
import type { PaymentMethod, TenantSchool } from '@/types';
import { plansApi, type SchoolSession, type SubscriptionPlan } from '@/lib/api';
import { Button, Field, Input, Modal, MoneyInput, Select, Textarea, naira } from '@/components/ui';

interface RecordManualPaymentModalProps {
  schools: TenantSchool[];
  isOpen: boolean;
  onClose: () => void;
  onSubmit: (data: {
    schoolId: string;
    amount: number;
    term: string;
    academicSession: string;
    paymentMethod: PaymentMethod;
    bankName?: string;
    accountNumber?: string;
    tellerNumber?: string;
    depositorName?: string;
    auditorNote?: string;
    termId?: string;
    planId?: string;
  }) => Promise<void>;
}

/** Default to the current Nigerian school session (Sept → July). */
const currentSession = () => {
  const d = new Date();
  const start = d.getMonth() >= 8 ? d.getFullYear() : d.getFullYear() - 1;
  return `${start}/${start + 1}`;
};
const shortDate = (iso: string) => new Date(iso).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' });

const Form: React.FC<Omit<RecordManualPaymentModalProps, 'isOpen'>> = ({ schools, onClose, onSubmit }) => {
  const billable = schools.filter((s) => s.onboardingStatus === 'APPROVED');
  const [schoolId, setSchoolId] = useState(billable[0]?.id || '');
  const school = billable.find((s) => s.id === schoolId);
  const [amount, setAmount] = useState(school?.computedBilling?.totalAmount ? String(school.computedBilling.totalAmount) : '');
  const [session, setSession] = useState(currentSession());
  const [term, setTerm] = useState(`First Term ${currentSession()}`);
  const [method, setMethod] = useState<PaymentMethod>('MANUAL_WIRE');
  const [bankName, setBankName] = useState('');
  const [teller, setTeller] = useState('');
  const [depositor, setDepositor] = useState('');
  const [note, setNote] = useState('');
  const [busy, setBusy] = useState(false);
  const [plans, setPlans] = useState<SubscriptionPlan[]>([]);
  const [planId, setPlanId] = useState('');
  const [sessions, setSessions] = useState<SchoolSession[] | null>(null);
  const [termId, setTermId] = useState('');

  useEffect(() => {
    void plansApi.list().then((r) => setPlans(r.plans.filter((p) => p.key !== 'free' && p.isActive !== false)));
  }, []);
  // The school's own terms: the payment runs to the end of the one chosen.
  useEffect(() => {
    setSessions(null);
    setTermId('');
    if (!schoolId) return;
    plansApi.calendar(schoolId).then(
      (r) => {
        setSessions(r.sessions);
        const open = r.sessions.flatMap((s) => s.terms).filter((t) => t.state !== 'PAST');
        const pickTerm = open.find((t) => t.state === 'NOW') ?? open.sort((a, b) => a.startDate.localeCompare(b.startDate))[0];
        setTermId(pickTerm?.id ?? '');
      },
      () => setSessions([]),
    );
  }, [schoolId]);
  useEffect(() => {
    if (!plans.length) return;
    setPlanId(school?.planId && plans.some((p) => p.id === school.planId) ? school.planId : '');
  }, [school?.planId, plans]);

  const openTerms = useMemo(
    () => (sessions ?? []).flatMap((s) => s.terms.filter((t) => t.state !== 'PAST').map((t) => ({ ...t, session: s.name }))),
    [sessions],
  );
  const chosenTerm = openTerms.find((t) => t.id === termId);

  const pick = (id: string) => {
    setSchoolId(id);
    const s = billable.find((x) => x.id === id);
    if (s?.computedBilling?.totalAmount) setAmount(String(s.computedBilling.totalAmount));
  };

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!schoolId || !amount || (!chosenTerm && !term)) return;
    setBusy(true);
    try {
      await onSubmit({
        schoolId,
        amount: parseFloat(amount),
        term: chosenTerm ? chosenTerm.name : term,
        academicSession: chosenTerm ? chosenTerm.session : session,
        paymentMethod: method,
        bankName: bankName || undefined,
        tellerNumber: teller || undefined,
        depositorName: depositor || undefined,
        auditorNote: note || undefined,
        termId: chosenTerm?.id,
        planId: planId || undefined,
      });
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
      title="Record a payment"
      description="For a bank transfer or cash payment you've already received. The school's subscription runs to the end of the term it pays for."
      footer={
        <>
          <Button variant="secondary" onClick={onClose} disabled={busy}>
            Cancel
          </Button>
          <Button variant="primary" type="submit" form="manual-payment" loading={busy} disabled={!schoolId}>
            Record payment
          </Button>
        </>
      }
    >
      <form id="manual-payment" onSubmit={submit} className="grid gap-4 sm:grid-cols-2">
        <Field label="School" className="sm:col-span-2" hint={school ? `This term's bill: ${naira(school.computedBilling.totalAmount)} (${school.computedBilling.billableStudentCount} students × ${naira(school.computedBilling.appliedRate)})` : undefined}>
          <Select required value={schoolId} onChange={(e) => pick(e.target.value)}>
            {billable.length === 0 && <option value="">No approved schools</option>}
            {billable.map((s) => (
              <option key={s.id} value={s.id}>{s.schoolName}</option>
            ))}
          </Select>
        </Field>
        <Field label="Amount received">
          <MoneyInput required min="1" value={amount} onChange={(e) => setAmount(e.target.value)} placeholder="0" />
        </Field>
        <Field label="Paid by">
          <Select value={method} onChange={(e) => setMethod(e.target.value as PaymentMethod)}>
            <option value="MANUAL_WIRE">Bank transfer</option>
            <option value="OFFLINE_BANK_TRANSFER">Bank deposit (teller)</option>
            <option value="MANUAL_CASH">Cash</option>
          </Select>
        </Field>
        <Field label="Plan paid for">
          <Select value={planId} onChange={(e) => setPlanId(e.target.value)}>
            <option value="">Keep the school's current plan</option>
            {plans.map((p) => (
              <option key={p.id} value={p.id}>
                {p.name} ({naira(p.pricePerStudent)} / student)
              </option>
            ))}
          </Select>
        </Field>
        {sessions === null ? (
          <Field label="Term paid for">
            <Input disabled value="Loading the school's terms…" />
          </Field>
        ) : openTerms.length ? (
          <Field
            label="Term paid for"
            hint={chosenTerm ? `Access runs to ${shortDate(chosenTerm.endDate)}, the last day of ${chosenTerm.name}.` : 'Type the term below if it is not listed.'}
          >
            <Select value={termId} onChange={(e) => setTermId(e.target.value)}>
              {openTerms.map((t) => (
                <option key={t.id} value={t.id}>
                  {t.name} {t.session} ({shortDate(t.startDate)} – {shortDate(t.endDate)})
                </option>
              ))}
              <option value="">Not listed (type it)</option>
            </Select>
          </Field>
        ) : (
          <p className="self-end text-xs text-slate-500">This school has no upcoming term dates set, so access runs for 105 days from today.</p>
        )}
        {!chosenTerm && sessions !== null && (
          <>
            <Field label="Term">
              <Input required value={term} onChange={(e) => setTerm(e.target.value)} placeholder="First Term 2026/2027" />
            </Field>
            <Field label="Session">
              <Input value={session} onChange={(e) => setSession(e.target.value)} placeholder="2026/2027" />
            </Field>
          </>
        )}
        <Field label="Bank (optional)">
          <Input value={bankName} onChange={(e) => setBankName(e.target.value)} placeholder="e.g. GTBank" />
        </Field>
        <Field label="Reference / teller no. (optional)">
          <Input value={teller} onChange={(e) => setTeller(e.target.value)} />
        </Field>
        <Field label="Sender's name (optional)" className="sm:col-span-2">
          <Input value={depositor} onChange={(e) => setDepositor(e.target.value)} placeholder="e.g. School bursar" />
        </Field>
        <Field label="Note (optional)" className="sm:col-span-2">
          <Textarea rows={2} value={note} onChange={(e) => setNote(e.target.value)} />
        </Field>
      </form>
    </Modal>
  );
};

export const RecordManualPaymentModal: React.FC<RecordManualPaymentModalProps> = ({ isOpen, ...rest }) =>
  isOpen ? <Form {...rest} /> : null;
