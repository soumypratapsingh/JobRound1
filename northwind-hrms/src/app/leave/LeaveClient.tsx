'use client';

import { useMemo, useState } from 'react';
import type { AuthUser } from '@/server/auth/guards';
import { workingDays, type LeaveType } from '@/server/rules/leave';
import type { LeaveBalanceSummary, LeaveRequestRow } from '@/server/services/leave';

const STATUS_BADGES: Record<LeaveRequestRow['status'], string> = {
  pending: 'bg-amber-100 text-amber-800',
  approved: 'bg-emerald-100 text-emerald-800',
  rejected: 'bg-red-100 text-red-700',
  cancelled: 'bg-slate-200 text-slate-600',
};

export function LeaveClient({
  currentUser,
  initialBalances,
  initialRequests,
  holidays,
}: {
  currentUser: AuthUser;
  initialBalances: Record<LeaveType, LeaveBalanceSummary>;
  initialRequests: LeaveRequestRow[];
  holidays: Array<{ date: string; name: string }>;
}) {
  const [balances, setBalances] = useState(initialBalances);
  const [requests, setRequests] = useState(initialRequests);
  const [type, setType] = useState<LeaveType>('casual');
  const [startDate, setStartDate] = useState('');
  const [endDate, setEndDate] = useState('');
  const [reason, setReason] = useState('');
  const [message, setMessage] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const holidaySet = useMemo(() => new Set(holidays.map((h) => h.date)), [holidays]);

  const previewDays = useMemo(() => {
    if (!startDate || !endDate) return null;
    try {
      return workingDays(startDate, endDate, holidaySet);
    } catch {
      return null;
    }
  }, [startDate, endDate, holidaySet]);

  async function refresh() {
    const res = await fetch('/api/leave');
    if (res.ok) {
      const data = await res.json();
      setBalances(data.balances);
      setRequests(data.requests);
    }
  }

  async function handleApply(e: React.FormEvent) {
    e.preventDefault();
    setMessage(null);
    setSubmitting(true);
    try {
      const res = await fetch('/api/leave', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          type,
          start_date: startDate,
          end_date: endDate,
          reason,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setMessage({ type: 'err', text: data.error || 'Failed to apply for leave.' });
        return;
      }
      setMessage({
        type: 'ok',
        text: `Applied for ${data.request.days} day(s) of ${data.request.type} leave.`,
      });
      setStartDate('');
      setEndDate('');
      setReason('');
      await refresh();
    } finally {
      setSubmitting(false);
    }
  }

  async function handleDecision(id: number, status: 'approved' | 'rejected') {
    setMessage(null);
    const res = await fetch(`/api/leave/${id}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ status }),
    });
    const data = await res.json();
    if (!res.ok) {
      setMessage({ type: 'err', text: data.error || 'Action failed.' });
      return;
    }
    setMessage({ type: 'ok', text: `Request #${id} ${status}.` });
    await refresh();
  }

  async function handleCancel(id: number) {
    setMessage(null);
    const res = await fetch(`/api/leave/${id}/cancel`, { method: 'POST' });
    const data = await res.json();
    if (!res.ok) {
      setMessage({ type: 'err', text: data.error || 'Cancel failed.' });
      return;
    }
    setMessage({ type: 'ok', text: `Request #${id} cancelled and days returned.` });
    await refresh();
  }

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-slate-900">Leave Management</h1>
        <p className="text-sm text-slate-500">
          Weekends and company holidays are excluded automatically. Pending requests reserve balance.
        </p>
      </div>

      {/* Balance Cards */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
        {(['casual', 'sick'] as const).map((t) => {
          const b = balances[t];
          return (
            <div key={t} className="rounded-xl border border-slate-200 bg-white p-5">
              <div className="flex items-center justify-between">
                <span className="text-sm font-semibold uppercase tracking-wide text-slate-500">
                  {t} Leave
                </span>
                <span className="text-2xl font-bold text-slate-900">
                  {b.available} <span className="text-sm font-normal text-slate-500">avail</span>
                </span>
              </div>
              <div className="mt-3 flex gap-4 text-xs text-slate-600">
                <span>Credited: <strong>{b.credits}</strong></span>
                <span>Approved: <strong>{b.approved}</strong></span>
                <span>Pending (reserved): <strong>{b.pending}</strong></span>
              </div>
            </div>
          );
        })}
      </div>

      {message && (
        <div
          className={`rounded-md border px-4 py-2.5 text-sm ${
            message.type === 'ok'
              ? 'border-emerald-200 bg-emerald-50 text-emerald-800'
              : 'border-red-200 bg-red-50 text-red-700'
          }`}
        >
          {message.text}
        </div>
      )}

      {/* Apply Leave Form */}
      <form
        onSubmit={handleApply}
        className="space-y-4 rounded-xl border border-slate-200 bg-white p-5"
      >
        <h2 className="text-base font-semibold text-slate-900">Apply for Leave</h2>
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-4">
          <div>
            <label className="block text-xs font-medium text-slate-600">Leave Type</label>
            <select
              value={type}
              onChange={(e) => setType(e.target.value as LeaveType)}
              className="mt-1 w-full rounded-md border border-slate-300 px-3 py-2 text-sm"
            >
              <option value="casual">Casual Leave</option>
              <option value="sick">Sick Leave</option>
            </select>
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-600">Start Date</label>
            <input
              type="date"
              required
              value={startDate}
              onChange={(e) => setStartDate(e.target.value)}
              className="mt-1 w-full rounded-md border border-slate-300 px-3 py-2 text-sm"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-600">End Date</label>
            <input
              type="date"
              required
              value={endDate}
              onChange={(e) => setEndDate(e.target.value)}
              className="mt-1 w-full rounded-md border border-slate-300 px-3 py-2 text-sm"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-600">Chargeable Days</label>
            <div className="mt-1 rounded-md border border-slate-200 bg-slate-50 px-3 py-2 text-sm font-semibold text-slate-900">
              {previewDays === null ? '—' : `${previewDays} working day(s)`}
            </div>
          </div>
        </div>
        <div className="flex flex-wrap items-center gap-3">
          <input
            type="text"
            placeholder="Reason (optional)"
            value={reason}
            onChange={(e) => setReason(e.target.value)}
            className="flex-1 rounded-md border border-slate-300 px-3 py-2 text-sm"
          />
          <button
            type="submit"
            disabled={submitting}
            className="rounded-md bg-slate-900 px-5 py-2 text-sm font-medium text-white hover:bg-slate-800 disabled:opacity-50"
          >
            {submitting ? 'Submitting...' : 'Submit Request'}
          </button>
        </div>
      </form>

      {/* Requests Table */}
      <div className="overflow-x-auto rounded-xl border border-slate-200 bg-white">
        <table className="w-full text-left text-sm">
          <thead className="border-b border-slate-200 bg-slate-50 text-xs uppercase text-slate-500">
            <tr>
              <th className="px-4 py-3">Employee</th>
              <th className="px-4 py-3">Type</th>
              <th className="px-4 py-3">Dates</th>
              <th className="px-4 py-3">Days</th>
              <th className="px-4 py-3">Reason</th>
              <th className="px-4 py-3">Status</th>
              <th className="px-4 py-3 text-right">Actions</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {requests.map((r) => {
              const canDecide =
                r.status === 'pending' &&
                (currentUser.role === 'hr' ||
                  (currentUser.role === 'manager' && r.employee_id !== currentUser.id));
              const canCancel =
                (r.status === 'pending' || r.status === 'approved') &&
                (currentUser.role === 'hr' || r.employee_id === currentUser.id);

              return (
                <tr key={r.id}>
                  <td className="px-4 py-3">
                    <div className="font-medium text-slate-900">{r.employee_name}</div>
                    <div className="text-xs text-slate-500">{r.employee_code}</div>
                  </td>
                  <td className="px-4 py-3 capitalize">{r.type}</td>
                  <td className="px-4 py-3 text-xs">
                    {r.start_date} → {r.end_date}
                  </td>
                  <td className="px-4 py-3 font-semibold">{r.days}</td>
                  <td className="px-4 py-3 text-slate-600">{r.reason || '—'}</td>
                  <td className="px-4 py-3">
                    <span
                      className={`inline-block rounded-full px-2 py-0.5 text-xs font-medium capitalize ${STATUS_BADGES[r.status]}`}
                    >
                      {r.status}
                    </span>
                  </td>
                  <td className="px-4 py-3 text-right space-x-2">
                    {canDecide && (
                      <>
                        <button
                          type="button"
                          onClick={() => handleDecision(r.id, 'approved')}
                          className="text-xs font-medium text-emerald-700 hover:underline"
                        >
                          Approve
                        </button>
                        <button
                          type="button"
                          onClick={() => handleDecision(r.id, 'rejected')}
                          className="text-xs font-medium text-red-600 hover:underline"
                        >
                          Reject
                        </button>
                      </>
                    )}
                    {canCancel && (
                      <button
                        type="button"
                        onClick={() => handleCancel(r.id)}
                        className="text-xs font-medium text-slate-600 hover:underline"
                      >
                        Cancel
                      </button>
                    )}
                  </td>
                </tr>
              );
            })}
            {requests.length === 0 && (
              <tr>
                <td colSpan={7} className="px-4 py-6 text-center text-slate-400">
                  No leave requests yet.
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
}
