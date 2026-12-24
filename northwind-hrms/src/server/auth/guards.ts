import { cookies } from 'next/headers';
import { NextResponse } from 'next/server';
import { getDb } from '@/server/db/client';
import { Role, SESSION_COOKIE_NAME, verifySession } from './session';

export interface AuthUser {
  id: number;
  employee_code: string;
  name: string;
  email: string;
  role: Role;
  department: string;
  designation: string;
  manager_id: number | null;
  join_date: string;
  status: 'active' | 'inactive';
}

export type GuardResult =
  | { user: AuthUser; error: null }
  | { user: null; error: NextResponse };

export async function getAuthUser(): Promise<AuthUser | null> {
  const cookieStore = await cookies();
  const token = cookieStore.get(SESSION_COOKIE_NAME)?.value;
  if (!token) return null;

  const payload = await verifySession(token);
  if (!payload) return null;

  const db = getDb();
  const row = db
    .prepare(
      `SELECT id, employee_code, name, email, role, department, designation, manager_id, join_date, status
       FROM employees WHERE id = ?`,
    )
    .get(payload.userId) as AuthUser | undefined;

  if (!row || row.status !== 'active') {
    return null;
  }

  return row;
}

export async function requireAuth(): Promise<GuardResult> {
  const user = await getAuthUser();
  if (!user) {
    return {
      user: null,
      error: NextResponse.json(
        { error: 'Unauthorized: please sign in with an active account.' },
        { status: 401 },
      ),
    };
  }
  return { user, error: null };
}

export async function requireRole(allowedRoles: Role[]): Promise<GuardResult> {
  const auth = await requireAuth();
  if (auth.error) return auth;

  if (!allowedRoles.includes(auth.user.role)) {
    return {
      user: null,
      error: NextResponse.json(
        { error: 'Forbidden: insufficient permissions for this action.' },
        { status: 403 },
      ),
    };
  }

  return auth;
}

export function isManagerOf(managerId: number, targetEmployeeId: number): boolean {
  const db = getDb();
  const row = db
    .prepare('SELECT manager_id FROM employees WHERE id = ?')
    .get(targetEmployeeId) as { manager_id: number | null } | undefined;
  return Boolean(row && row.manager_id === managerId);
}

export function canAccessEmployee(actor: AuthUser, targetEmployeeId: number): boolean {
  if (actor.role === 'hr') return true;
  if (actor.id === targetEmployeeId) return true;
  if (actor.role === 'manager') {
    return isManagerOf(actor.id, targetEmployeeId);
  }
  return false;
}
