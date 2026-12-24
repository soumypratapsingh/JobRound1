import Link from 'next/link';
import { redirect } from 'next/navigation';
import { Navbar } from '@/components/Navbar';
import { getAuthUser } from '@/server/auth/guards';
import { getDashboardSummary } from '@/server/services/dashboard';

export default async function DashboardPage() {
  const user = await getAuthUser();
  if (!user) {
    redirect('/login');
  }

  const summary = getDashboardSummary(user);

  const scopeLabel =
    summary.scope === 'company'
      ? 'Company-wide'
      : summary.scope === 'team'
        ? 'Your Team'
        : 'Personal';

  return (
    <div className="min-h-screen bg-slate-50">
      <Navbar user={user} />
      <main className="mx-auto max-w-6xl space-y-6 px-4 py-6">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">Dashboard</h1>
          <p className="text-sm text-slate-500">
            {scopeLabel} overview · {summary.today}
          </p>
        </div>

        <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
          <div className="rounded-xl border border-slate-200 bg-white p-5">
            <div className="text-xs font-semibold uppercase tracking-wide text-slate-500">
              Active Headcount
            </div>
            <div className="mt-2 text-3xl font-bold text-slate-900">{summary.headcount}</div>
            <Link
              href="/employees"
              className="mt-3 inline-block text-xs font-medium text-slate-600 hover:underline"
            >
              View employees →
            </Link>
          </div>

          <div className="rounded-xl border border-slate-200 bg-white p-5">
            <div className="text-xs font-semibold uppercase tracking-wide text-slate-500">
              Today&apos;s Attendance
            </div>
            <div className="mt-3 grid grid-cols-2 gap-2 text-sm">
              <div className="rounded-md bg-emerald-50 px-2.5 py-1.5 text-emerald-800">
                Present: <strong>{summary.attendanceToday.present}</strong>
              </div>
              <div className="rounded-md bg-red-50 px-2.5 py-1.5 text-red-700">
                Absent: <strong>{summary.attendanceToday.absent}</strong>
              </div>
              <div className="rounded-md bg-amber-50 px-2.5 py-1.5 text-amber-800">
                Half-day: <strong>{summary.attendanceToday.half_day}</strong>
              </div>
              <div className="rounded-md bg-slate-100 px-2.5 py-1.5 text-slate-700">
                Unmarked: <strong>{summary.attendanceToday.unmarked}</strong>
              </div>
            </div>
            <Link
              href="/attendance"
              className="mt-3 inline-block text-xs font-medium text-slate-600 hover:underline"
            >
              Open monthly view →
            </Link>
          </div>

          <div className="rounded-xl border border-slate-200 bg-white p-5">
            <div className="text-xs font-semibold uppercase tracking-wide text-slate-500">
              Pending Leave Approvals
            </div>
            <div className="mt-2 text-3xl font-bold text-slate-900">
              {summary.pendingApprovals}
            </div>
            <Link
              href="/leave"
              className="mt-3 inline-block text-xs font-medium text-slate-600 hover:underline"
            >
              Review leave requests →
            </Link>
          </div>
        </div>
      </main>
    </div>
  );
}
