import bcrypt from 'bcryptjs';
import { getDb } from '@/server/db/client';
import { AuthUser } from './guards';

interface EmployeeAuthRow extends AuthUser {
  password_hash: string;
}

export type LoginResult =
  | { ok: true; user: AuthUser }
  | { ok: false; status: 401 | 403; error: string };

export function authenticateUser(email: string, password: string): LoginResult {
  const normalizedEmail = email.trim().toLowerCase();
  const db = getDb();

  const row = db
    .prepare(
      `SELECT id, employee_code, name, email, password_hash, role, department, designation, manager_id, join_date, status
       FROM employees WHERE lower(email) = ?`,
    )
    .get(normalizedEmail) as EmployeeAuthRow | undefined;

  if (!row) {
    return { ok: false, status: 401, error: 'Invalid email or password.' };
  }

  if (row.status !== 'active') {
    return {
      ok: false,
      status: 403,
      error: 'Account is deactivated. Contact HR administrator.',
    };
  }

  const valid = bcrypt.compareSync(password, row.password_hash);
  if (!valid) {
    return { ok: false, status: 401, error: 'Invalid email or password.' };
  }

  const { password_hash: _ignored, ...user } = row;
  void _ignored;
  return { ok: true, user };
}
