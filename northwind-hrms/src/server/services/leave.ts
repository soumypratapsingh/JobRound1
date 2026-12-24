import { z } from 'zod';
import { isManagerOf, type AuthUser } from '@/server/auth/guards';
import { getDb } from '@/server/db/client';
import {
  availableBalance,
  proRatedCredits,
  validateApplication,
  type ExistingLeave,
  type LeaveStatus,
  type LeaveType,
} from '@/server/rules/leave';

export interface LeaveBalanceSummary {
  type: LeaveType;
  credits: number;
  approved: number;
  pending: number;
  available: number;
}

export interface LeaveRequestRow {
  id: number;
  employee_id: number;
  employee_name: string;
  employee_code: string;
  type: LeaveType;
  start_date: string;
  end_date: string;
  days: number;
  reason: string;
  status: LeaveStatus;
  decided_by: number | null;
  decided_by_name: string | null;
  decided_at: string | null;
  applied_at: string;
}

export const applyLeaveSchema = z.object({
  type: z.enum(['casual', 'sick']),
  start_date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Start date must be YYYY-MM-DD.'),
  end_date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'End date must be YYYY-MM-DD.'),
  reason: z.string().trim().max(500).default(''),
});

export function listHolidays(): Array<{ date: string; name: string }> {
  const db = getDb();
  return db
    .prepare('SELECT date, name FROM holidays ORDER BY date ASC')
    .all() as Array<{ date: string; name: string }>;
}

function ensureYearCredits(employeeId: number, year: number): void {
  const db = getDb();
  const emp = db
    .prepare('SELECT join_date FROM employees WHERE id = ?')
    .get(employeeId) as { join_date: string } | undefined;
  if (!emp) return;

  const insert = db.prepare(
    'INSERT OR IGNORE INTO leave_credits (employee_id, year, type, days) VALUES (?, ?, ?, ?)',
  );
  insert.run(employeeId, year, 'casual', proRatedCredits(emp.join_date, year, 'casual'));
  insert.run(employeeId, year, 'sick', proRatedCredits(emp.join_date, year, 'sick'));
}

export function getLeaveBalances(
  employeeId: number,
  year: number,
): Record<LeaveType, LeaveBalanceSummary> {
  const db = getDb();
  ensureYearCredits(employeeId, year);

  const creditRows = db
    .prepare('SELECT type, days FROM leave_credits WHERE employee_id = ? AND year = ?')
    .all(employeeId, year) as Array<{ type: LeaveType; days: number }>;

  const creditMap: Record<LeaveType, number> = { casual: 0, sick: 0 };
  for (const row of creditRows) {
    creditMap[row.type] = row.days;
  }

  const usageRows = db
    .prepare(
      `SELECT type, status, COALESCE(SUM(days), 0) AS total
       FROM leave_requests
       WHERE employee_id = ?
         AND substr(start_date, 1, 4) = ?
         AND status IN ('approved', 'pending')
       GROUP BY type, status`,
    )
    .all(employeeId, String(year)) as Array<{
    type: LeaveType;
    status: 'approved' | 'pending';
    total: number;
  }>;

  const approved: Record<LeaveType, number> = { casual: 0, sick: 0 };
  const pending: Record<LeaveType, number> = { casual: 0, sick: 0 };
  for (const row of usageRows) {
    if (row.status === 'approved') approved[row.type] = row.total;
    if (row.status === 'pending') pending[row.type] = row.total;
  }

  return {
    casual: {
      type: 'casual',
      credits: creditMap.casual,
      approved: approved.casual,
      pending: pending.casual,
      available: availableBalance(creditMap.casual, approved.casual, pending.casual),
    },
    sick: {
      type: 'sick',
      credits: creditMap.sick,
      approved: approved.sick,
      pending: pending.sick,
      available: availableBalance(creditMap.sick, approved.sick, pending.sick),
    },
  };
}

export function listLeaveRequestsForActor(actor: AuthUser): LeaveRequestRow[] {
  const db = getDb();
  const baseSql = `
    SELECT lr.*, e.name AS employee_name, e.employee_code AS employee_code,
           d.name AS decided_by_name
    FROM leave_requests lr
    JOIN employees e ON e.id = lr.employee_id
    LEFT JOIN employees d ON d.id = lr.decided_by
  `;

  if (actor.role === 'hr') {
    return db.prepare(`${baseSql} ORDER BY lr.applied_at DESC, lr.id DESC`).all() as LeaveRequestRow[];
  }
  if (actor.role === 'manager') {
    return db
      .prepare(
        `${baseSql} WHERE lr.employee_id = ? OR e.manager_id = ? ORDER BY lr.applied_at DESC, lr.id DESC`,
      )
      .all(actor.id, actor.id) as LeaveRequestRow[];
  }
  return db
    .prepare(`${baseSql} WHERE lr.employee_id = ? ORDER BY lr.applied_at DESC, lr.id DESC`)
    .all(actor.id) as LeaveRequestRow[];
}

export function applyLeave(
  employeeId: number,
  input: z.infer<typeof applyLeaveSchema>,
): { ok: true; request: LeaveRequestRow } | { ok: false; status: number; error: string } {
  const db = getDb();
  const year = Number(input.start_date.slice(0, 4));

  const tx = db.transaction(() => {
    const holidayRows = db.prepare('SELECT date FROM holidays').all() as Array<{ date: string }>;
    const holidays = new Set(holidayRows.map((h) => h.date));

    const existingRows = db
      .prepare(
        `SELECT id, start_date, end_date, status, days, type
         FROM leave_requests WHERE employee_id = ?`,
      )
      .all(employeeId) as Array<{
      id: number;
      start_date: string;
      end_date: string;
      status: LeaveStatus;
      days: number;
      type: LeaveType;
    }>;

    const existingRequests: ExistingLeave[] = existingRows.map((r) => ({
      id: r.id,
      startDate: r.start_date,
      endDate: r.end_date,
      status: r.status,
      days: r.days,
      type: r.type,
    }));

    const balances = getLeaveBalances(employeeId, year);
    const availableForType = balances[input.type].available;

    const validation = validateApplication({
      startDate: input.start_date,
      endDate: input.end_date,
      type: input.type,
      holidays,
      existingRequests,
      availableBalanceForType: availableForType,
    });

    if (!validation.ok) {
      return { ok: false as const, status: 400, error: validation.error };
    }

    const info = db
      .prepare(
        `INSERT INTO leave_requests (employee_id, type, start_date, end_date, days, reason, status)
         VALUES (?, ?, ?, ?, ?, ?, 'pending')`,
      )
      .run(
        employeeId,
        input.type,
        input.start_date,
        input.end_date,
        validation.days,
        input.reason.trim(),
      );

    const created = db
      .prepare(
        `SELECT lr.*, e.name AS employee_name, e.employee_code AS employee_code,
                NULL AS decided_by_name
         FROM leave_requests lr
         JOIN employees e ON e.id = lr.employee_id
         WHERE lr.id = ?`,
      )
      .get(Number(info.lastInsertRowid)) as LeaveRequestRow;

    return { ok: true as const, request: created };
  });

  return tx();
}

export function decideLeave(
  actor: AuthUser,
  requestId: number,
  decision: 'approved' | 'rejected',
): { ok: true; request: LeaveRequestRow } | { ok: false; status: number; error: string } {
  const db = getDb();
  const row = db
    .prepare('SELECT * FROM leave_requests WHERE id = ?')
    .get(requestId) as { id: number; employee_id: number; status: LeaveStatus } | undefined;

  if (!row) {
    return { ok: false, status: 404, error: 'Leave request not found.' };
  }

  if (actor.role === 'employee') {
    return { ok: false, status: 403, error: 'Forbidden: employees cannot approve or reject leave.' };
  }

  if (actor.role === 'manager') {
    if (row.employee_id === actor.id) {
      return { ok: false, status: 403, error: 'Forbidden: managers cannot approve their own leave.' };
    }
    if (!isManagerOf(actor.id, row.employee_id)) {
      return {
        ok: false,
        status: 403,
        error: 'Forbidden: you can only approve or reject leave for your own team.',
      };
    }
  }

  if (row.status !== 'pending') {
    return {
      ok: false,
      status: 400,
      error: `Cannot ${decision === 'approved' ? 'approve' : 'reject'} a request that is already ${row.status}.`,
    };
  }

  db.prepare(
    `UPDATE leave_requests
     SET status = ?, decided_by = ?, decided_at = datetime('now')
     WHERE id = ?`,
  ).run(decision, actor.id, requestId);

  const updated = db
    .prepare(
      `SELECT lr.*, e.name AS employee_name, e.employee_code AS employee_code,
              d.name AS decided_by_name
       FROM leave_requests lr
       JOIN employees e ON e.id = lr.employee_id
       LEFT JOIN employees d ON d.id = lr.decided_by
       WHERE lr.id = ?`,
    )
    .get(requestId) as LeaveRequestRow;

  return { ok: true, request: updated };
}

export function cancelLeave(
  actor: AuthUser,
  requestId: number,
): { ok: true; request: LeaveRequestRow } | { ok: false; status: number; error: string } {
  const db = getDb();
  const row = db
    .prepare('SELECT * FROM leave_requests WHERE id = ?')
    .get(requestId) as {
    id: number;
    employee_id: number;
    start_date: string;
    status: LeaveStatus;
  } | undefined;

  if (!row) {
    return { ok: false, status: 404, error: 'Leave request not found.' };
  }

  const isOwner = row.employee_id === actor.id;
  if (actor.role !== 'hr' && !isOwner) {
    return { ok: false, status: 403, error: 'Forbidden: you can only cancel your own leave.' };
  }

  if (row.status === 'cancelled' || row.status === 'rejected') {
    return { ok: false, status: 400, error: `Request is already ${row.status}.` };
  }

  const todayIso = new Date().toISOString().slice(0, 10);
  if (actor.role !== 'hr' && row.status === 'approved' && row.start_date < todayIso) {
    return { ok: false, status: 400, error: 'Cannot cancel an approved leave that has already started.' };
  }

  db.prepare(
    `UPDATE leave_requests
     SET status = 'cancelled', decided_by = ?, decided_at = datetime('now')
     WHERE id = ?`,
  ).run(actor.id, requestId);

  const updated = db
    .prepare(
      `SELECT lr.*, e.name AS employee_name, e.employee_code AS employee_code,
              d.name AS decided_by_name
       FROM leave_requests lr
       JOIN employees e ON e.id = lr.employee_id
       LEFT JOIN employees d ON d.id = lr.decided_by
       WHERE lr.id = ?`,
    )
    .get(requestId) as LeaveRequestRow;

  return { ok: true, request: updated };
}
