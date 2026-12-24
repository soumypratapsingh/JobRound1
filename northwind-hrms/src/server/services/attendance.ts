import { z } from 'zod';
import { canAccessEmployee, isManagerOf, type AuthUser } from '@/server/auth/guards';
import { getDb } from '@/server/db/client';

export type AttendanceStatus = 'present' | 'absent' | 'half_day';

export interface AttendanceRecord {
  id: number;
  employee_id: number;
  date: string;
  status: AttendanceStatus;
  marked_by: number | null;
}

export const markAttendanceSchema = z.object({
  employee_id: z.number().int().positive(),
  date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Date must be YYYY-MM-DD.'),
  status: z.enum(['present', 'absent', 'half_day']),
});

export function getMonthlyAttendance(
  actor: AuthUser,
  employeeId: number,
  month: string, // YYYY-MM
):
  | { ok: true; records: AttendanceRecord[]; holidays: Array<{ date: string; name: string }> }
  | { ok: false; status: number; error: string } {
  if (!/^\d{4}-\d{2}$/.test(month)) {
    return { ok: false, status: 400, error: 'Month must be YYYY-MM.' };
  }

  if (!canAccessEmployee(actor, employeeId)) {
    return {
      ok: false,
      status: 403,
      error: 'Forbidden: you cannot view attendance for this employee.',
    };
  }

  const db = getDb();
  const records = db
    .prepare(
      `SELECT id, employee_id, date, status, marked_by
       FROM attendance
       WHERE employee_id = ? AND substr(date, 1, 7) = ?
       ORDER BY date ASC`,
    )
    .all(employeeId, month) as AttendanceRecord[];

  const holidays = db
    .prepare(
      `SELECT date, name FROM holidays WHERE substr(date, 1, 7) = ? ORDER BY date ASC`,
    )
    .all(month) as Array<{ date: string; name: string }>;

  return { ok: true, records, holidays };
}

export function markAttendance(
  actor: AuthUser,
  input: z.infer<typeof markAttendanceSchema>,
): { ok: true; record: AttendanceRecord } | { ok: false; status: number; error: string } {
  if (actor.role === 'employee') {
    return {
      ok: false,
      status: 403,
      error: 'Forbidden: employees cannot mark attendance.',
    };
  }

  if (actor.role === 'manager' && !isManagerOf(actor.id, input.employee_id)) {
    return {
      ok: false,
      status: 403,
      error: 'Forbidden: managers can only mark attendance for their own team.',
    };
  }

  const db = getDb();
  const emp = db
    .prepare('SELECT id FROM employees WHERE id = ?')
    .get(input.employee_id) as { id: number } | undefined;
  if (!emp) {
    return { ok: false, status: 404, error: 'Employee not found.' };
  }

  db.prepare(
    `INSERT INTO attendance (employee_id, date, status, marked_by, updated_at)
     VALUES (?, ?, ?, ?, datetime('now'))
     ON CONFLICT (employee_id, date)
     DO UPDATE SET status = excluded.status, marked_by = excluded.marked_by, updated_at = datetime('now')`,
  ).run(input.employee_id, input.date, input.status, actor.id);

  const record = db
    .prepare(
      `SELECT id, employee_id, date, status, marked_by
       FROM attendance WHERE employee_id = ? AND date = ?`,
    )
    .get(input.employee_id, input.date) as AttendanceRecord;

  return { ok: true, record };
}
