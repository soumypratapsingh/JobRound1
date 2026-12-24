import type { AuthUser } from '@/server/auth/guards';
import { getDb } from '@/server/db/client';

export interface DashboardSummary {
  scope: 'company' | 'team' | 'self';
  headcount: number;
  today: string;
  attendanceToday: {
    present: number;
    absent: number;
    half_day: number;
    unmarked: number;
  };
  pendingApprovals: number;
}

export function getDashboardSummary(actor: AuthUser): DashboardSummary {
  const db = getDb();
  const today = new Date().toISOString().slice(0, 10);

  let scope: DashboardSummary['scope'] = 'self';
  let empFilterSql = 'e.id = ?';
  let empParams: Array<number> = [actor.id];

  if (actor.role === 'hr') {
    scope = 'company';
    empFilterSql = '1 = 1';
    empParams = [];
  } else if (actor.role === 'manager') {
    scope = 'team';
    empFilterSql = '(e.id = ? OR e.manager_id = ?)';
    empParams = [actor.id, actor.id];
  }

  const headcount = (
    db
      .prepare(
        `SELECT COUNT(*) AS cnt FROM employees e WHERE e.status = 'active' AND ${empFilterSql}`,
      )
      .get(...empParams) as { cnt: number }
  ).cnt;

  const attRows = db
    .prepare(
      `SELECT a.status, COUNT(*) AS cnt
       FROM attendance a
       JOIN employees e ON e.id = a.employee_id
       WHERE e.status = 'active' AND a.date = ? AND ${empFilterSql}
       GROUP BY a.status`,
    )
    .all(today, ...empParams) as Array<{
    status: 'present' | 'absent' | 'half_day';
    cnt: number;
  }>;

  const attendanceToday = { present: 0, absent: 0, half_day: 0, unmarked: headcount };
  for (const row of attRows) {
    attendanceToday[row.status] = row.cnt;
    attendanceToday.unmarked -= row.cnt;
  }
  if (attendanceToday.unmarked < 0) attendanceToday.unmarked = 0;

  let pendingSql = `SELECT COUNT(*) AS cnt FROM leave_requests lr JOIN employees e ON e.id = lr.employee_id WHERE lr.status = 'pending'`;
  let pendingParams: Array<number> = [];
  if (actor.role === 'manager') {
    pendingSql += ' AND e.manager_id = ?';
    pendingParams = [actor.id];
  } else if (actor.role === 'employee') {
    pendingSql += ' AND lr.employee_id = ?';
    pendingParams = [actor.id];
  }

  const pendingApprovals = (
    db.prepare(pendingSql).get(...pendingParams) as { cnt: number }
  ).cnt;

  return {
    scope,
    headcount,
    today,
    attendanceToday,
    pendingApprovals,
  };
}
