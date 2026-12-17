import React, { useEffect, useState } from 'react';
import { AlertTriangle } from 'lucide-react';
import { toast } from 'sonner';
import type { DeletionPreview, TenantSchool } from '@/types';
import { api, APP_DOMAIN, plansApi, type SchoolAddress } from '@/lib/api';
import { Button, Field, Input, Modal, Textarea } from '@/components/ui';

/** Suspend: the school and all its staff, students and parents are blocked until reactivated. */
export const SuspendSchoolModal: React.FC<{
  school: TenantSchool | null;
  onClose: () => void;
  onConfirm: (school: TenantSchool, reason: string) => Promise<void>;
}> = ({ school, onClose, onConfirm }) => {
  const [reason, setReason] = useState('');
  const [busy, setBusy] = useState(false);
  useEffect(() => setReason(''), [school?.id]);
  if (!school) return null;

  const submit = async () => {
    setBusy(true);
    try {
      await onConfirm(school, reason.trim());
      onClose();
    } catch {
      /* error already shown */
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
      title={`Suspend ${school.schoolName}?`}
      description="You can reactivate the school at any time."
      footer={
        <>
          <Button variant="secondary" onClick={onClose} disabled={busy}>
            Cancel
          </Button>
          <Button variant="danger" onClick={submit} loading={busy}>
            Suspend school
          </Button>
        </>
      }
    >
      <div className="space-y-4">
        <ul className="space-y-1.5 text-sm text-slate-600 dark:text-slate-300">
          <li>• The school admin, teachers, students and parents can't sign in.</li>
          <li>• Nothing is deleted; all data stays as it is.</li>
          <li>• We'll email the school the reason below.</li>
        </ul>
        <Field label="Reason" hint="Shown to the school and included in the email.">
          <Textarea rows={3} value={reason} onChange={(e) => setReason(e.target.value)} placeholder="e.g. First term invoice is unpaid." autoFocus />
        </Field>
      </div>
    </Modal>
  );
};

/** Change the email a school signs in with (they keep their password). */
export const ChangeEmailModal: React.FC<{
  school: TenantSchool | null;
  onClose: () => void;
  onConfirm: (school: TenantSchool, email: string) => Promise<void>;
}> = ({ school, onClose, onConfirm }) => {
  const [email, setEmail] = useState('');
  const [busy, setBusy] = useState(false);
  useEffect(() => setEmail(''), [school?.id]);
  if (!school) return null;

  const clean = email.trim().toLowerCase();
  const valid = /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(clean) && clean !== school.email.trim().toLowerCase();

  const submit = async () => {
    if (!valid) return;
    setBusy(true);
    try {
      await onConfirm(school, clean);
      onClose();
    } catch {
      /* error already shown */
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
      title={`Change ${school.schoolName}'s sign-in email`}
      description="Only do this when the school has asked, e.g. they lost access to the old address."
      footer={
        <>
          <Button variant="secondary" onClick={onClose} disabled={busy}>
            Cancel
          </Button>
          <Button onClick={submit} loading={busy} disabled={!valid}>
            Change email
          </Button>
        </>
      }
    >
      <form
        className="space-y-4"
        onSubmit={(e) => {
          e.preventDefault();
          void submit();
        }}
      >
        <Field label="Current email">
          <Input value={school.email} disabled />
        </Field>
        <Field label="New email" hint="The school signs in with this from now on. Their password stays the same.">
          <Input type="email" value={email} onChange={(e) => setEmail(e.target.value)} placeholder="admin@school.com" autoFocus />
        </Field>
        <ul className="space-y-1.5 text-sm text-slate-600 dark:text-slate-300">
          <li>• We'll email both the old and the new address.</li>
          <li>• Staff, students and parents aren't affected.</li>
        </ul>
      </form>
    </Modal>
  );
};

const fmtDay = (d: string) => new Date(d).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' });
const errText = (e: any, fallback: string) => e?.response?.data?.message || e?.message || fallback;

/** Move a school to a new subdomain. The old one forwards there for 6 months. */
export const ChangeAddressModal: React.FC<{
  school: TenantSchool | null;
  onClose: () => void;
  onChanged: () => void | Promise<void>;
}> = ({ school, onClose, onChanged }) => {
  const [slug, setSlug] = useState('');
  const [info, setInfo] = useState<SchoolAddress | null>(null);
  const [check, setCheck] = useState<{ slug: string; available: boolean; problem: string | null } | null>(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    setSlug('');
    setCheck(null);
    setInfo(null);
    if (school) plansApi.address(school.id).then(setInfo).catch(() => {});
  }, [school?.id]);

  const clean = slug.trim().toLowerCase();
  useEffect(() => {
    if (!school || !clean || clean === school.slug) return setCheck(null);
    const t = setTimeout(() => {
      plansApi.checkAddress(school.id, clean).then(setCheck).catch(() => setCheck(null));
    }, 350);
    return () => clearTimeout(t);
  }, [clean, school?.id]);

  if (!school) return null;
  const current = check?.slug === clean ? check : null;
  const valid = !!clean && clean !== school.slug && !!current?.available;

  const submit = async () => {
    if (!valid) return;
    setBusy(true);
    try {
      const res = await plansApi.changeAddress(school.id, clean);
      toast.success(res.message);
      await onChanged();
      onClose();
    } catch (e: any) {
      toast.error(errText(e, "Couldn't change the web address."));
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
      title={`Change ${school.schoolName}'s web address`}
      description="Only do this when the school has asked, e.g. they renamed or want a clearer address."
      footer={
        <>
          <Button variant="secondary" onClick={onClose} disabled={busy}>
            Cancel
          </Button>
          <Button onClick={submit} loading={busy} disabled={!valid}>
            Change address
          </Button>
        </>
      }
    >
      <form
        className="space-y-4"
        onSubmit={(e) => {
          e.preventDefault();
          void submit();
        }}
      >
        <Field label="Current address">
          <Input value={`${school.slug}.${APP_DOMAIN}`} disabled />
        </Field>
        <Field
          label="New address"
          hint={
            !clean
              ? 'Lowercase letters, numbers and hyphens; 3–40 characters.'
              : clean === school.slug
                ? 'That is the current address.'
                : current
                  ? current.available
                    ? `✓ ${clean}.${APP_DOMAIN} is free.`
                    : current.problem ?? 'Not available.'
                  : 'Checking…'
          }
        >
          <div className="flex items-center gap-2">
            <Input value={slug} onChange={(e) => setSlug(e.target.value.replace(/\s+/g, '-'))} placeholder="e.g. greenfield" autoFocus />
            <span className="shrink-0 text-sm text-slate-500">.{APP_DOMAIN}</span>
          </div>
        </Field>
        <ul className="space-y-1.5 text-sm text-slate-600 dark:text-slate-300">
          <li>• The old address forwards to the new one for 6 months, and no other school can take it meanwhile.</li>
          <li>• The school admin signs in again once at the new address.</li>
          <li>• Registration numbers keep their current prefix. Staff, student and parent portals and apps aren't affected.</li>
          <li>• We'll email the school and notify them in Schola.</li>
        </ul>
        {info && info.redirects.length > 0 && (
          <div className="rounded-lg border border-slate-200 p-3 text-sm dark:border-slate-700">
            <p className="font-medium">Old addresses still forwarding</p>
            {info.redirects.map((r) => (
              <p key={r.slug} className="text-slate-500">
                {r.slug}.{APP_DOMAIN} · until {fmtDay(r.expiresAt)}
              </p>
            ))}
          </div>
        )}
      </form>
    </Modal>
  );
};

/** Permanently delete a school. Shows what will be removed and asks for the school's name. */
export const DeleteSchoolModal: React.FC<{
  school: TenantSchool | null;
  onClose: () => void;
  onConfirm: (school: TenantSchool, confirmName: string) => Promise<void>;
}> = ({ school, onClose, onConfirm }) => {
  const [preview, setPreview] = useState<DeletionPreview | null>(null);
  const [previewError, setPreviewError] = useState('');
  const [typed, setTyped] = useState('');
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    setTyped('');
    setPreview(null);
    setPreviewError('');
    if (!school) return;
    let live = true;
    api
      .getDeletionPreview(school.id)
      .then((p) => live && setPreview(p))
      .catch((e) => live && setPreviewError(e?.response?.data?.message || 'Could not load what will be deleted.'));
    return () => {
      live = false;
    };
  }, [school?.id]);

  if (!school) return null;
  const matches = typed.trim() === school.schoolName.trim();

  const submit = async () => {
    if (!matches) return;
    setBusy(true);
    try {
      await onConfirm(school, typed.trim());
      onClose();
    } catch {
      /* error already shown */
    } finally {
      setBusy(false);
    }
  };

  const c = preview?._count;
  const rows: Array<[string, number | undefined]> = [
    ['Students', c?.students],
    ['Staff', c?.staffs],
    ['Classes', c?.classes],
    ['Branches', c?.branches],
    ['Fee payments', c?.feePayments],
    ['Uploaded files', preview?.fileCount],
  ];

  return (
    <Modal
      open
      onClose={onClose}
      busy={busy}
      size="sm"
      title="Delete school permanently"
      footer={
        <>
          <Button variant="secondary" onClick={onClose} disabled={busy}>
            Cancel
          </Button>
          <Button variant="danger" onClick={submit} loading={busy} disabled={!matches}>
            Delete forever
          </Button>
        </>
      }
    >
      <div className="space-y-4">
        <div className="flex gap-3 rounded-lg border border-red-200 bg-red-50 p-3 text-sm text-red-800 dark:border-red-500/30 dark:bg-red-500/10 dark:text-red-200">
          <AlertTriangle className="mt-0.5 size-4 shrink-0" />
          <p>
            This removes <strong>{school.schoolName}</strong> and everything in it: staff, students, parents' access,
            classes, results, exams, attendance, fees, payments and uploaded files. <strong>It can't be undone.</strong>
          </p>
        </div>

        <div className="rounded-lg border border-slate-200 dark:border-slate-800">
          <div className="border-b border-slate-200 px-3 py-2 text-xs font-medium text-slate-500 dark:border-slate-800">What will be deleted</div>
          {previewError ? (
            <p className="px-3 py-3 text-sm text-red-600">{previewError}</p>
          ) : (
            <dl className="grid grid-cols-2 gap-x-4 gap-y-2 px-3 py-3 text-sm sm:grid-cols-3">
              {rows.map(([k, v]) => (
                <div key={k}>
                  <dt className="text-xs text-slate-500">{k}</dt>
                  <dd className="font-medium text-slate-900 tabular dark:text-white">{v === undefined ? '…' : v.toLocaleString()}</dd>
                </div>
              ))}
            </dl>
          )}
        </div>

        <Field label={`Type "${school.schoolName}" to confirm`}>
          <Input value={typed} onChange={(e) => setTyped(e.target.value)} autoComplete="off" placeholder={school.schoolName} />
        </Field>
      </div>
    </Modal>
  );
};
