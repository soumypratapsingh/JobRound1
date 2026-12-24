import bcrypt from 'bcryptjs';
import { z } from 'zod';
import type { AuthUser } from '@/server/auth/guards';
import { getDb } from '@/server/db/client';
import { proRatedCredits } from '@/server/rules/leave';

export interface EmployeeRow {
  id: number;
  employee_code: string;
  name: string;
  email: string;
  role: 'hr' | 'manager' | 'employee';
  department: string;
  designation: string;
  manager_id: number | null;
  manager_name: string | null;
  join_date: string;
  status: 'active' | 'inactive';
  created_at: string;
}

export const createEmployeeSchema = z.object({
  employee_code: z.string().trim().min(2, 'Employee code is required (min 2 chars).'),
  name: z.string().trim().min(2, 'Name is required (min 2 chars).'),
  email: z.string().trim().email('Valid email is required.'),
  password: z.string().min(6, 'Password must be at least 6 characters.').optional(),
  role: z.enum(['hr', 'manager', 'employee']),
  department: z.string().trim().min(1).default('General'),
  designation: z.string().trim().min(1).default('Staff'),
  manager_id: z.number().int().positive().nullable().optional(),
  join_date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Join date must be YYYY-MM-DD.'),
});

export const hrUpdateEmployeeSchema = z.object({
  name: z.string().trim().min(2).optional(),
  email: z.string().trim().email().optional(),
  role: z.enum(['hr', 'manager', 'employee']).optional(),
  department: z.string().trim().min(1).optional(),
  designation: z.string().trim().min(1).optional(),
  manager_id: z.number().int().positive().nullable().optional(),
  join_date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(),
  status: z.enum(['active', 'inactive']).optional(),
});

export const selfUpdateEmployeeSchema = z.object({
  name: z.string().trim().min(2).optional(),
  department: z.string().trim().min(1).optional(),
  designation: z.string().trim().min(1).optional(),
});

const EMPLOYEE_SELECT = `
  SELECT e.id, e.employee_code, e.name, e.email, e.role, e.department, e.designation,
         e.manager_id, m.name AS manager_name, e.join_date, e.status, e.created_at
  FROM employees e
  LEFT JOIN employees m ON m.id = e.manager_id
`;

export function listEmployeesForActor(actor: AuthUser, query: string): EmployeeRow[] {
  const db = getDb();
  const q = query.trim().toLowerCase();
  const conditions: string[] = [];
  const params: Array<string | number> = [];

  if (actor.role === 'employee') {
    conditions.push('e.id = ?');
    params.push(actor.id);
  } else if (actor.role === 'manager') {
    conditions.push('(e.id = ? OR e.manager_id = ?)');
    params.push(actor.id, actor.id);
  }

  if (q) {
    conditions.push(
      '(lower(e.name) LIKE ? OR lower(e.email) LIKE ? OR lower(e.employee_code) LIKE ? OR lower(e.department) LIKE ?)',
    );
    const pattern = `%${q}%`;
    params.push(pattern, pattern, pattern, pattern);
  }

  const where = conditions.length > 0 ? `WHERE ${conditions.join(' AND ')}` : '';
  return db
    .prepare(`${EMPLOYEE_SELECT} ${where} ORDER BY e.employee_code ASC`)
    .all(...params) as EmployeeRow[];
}

export function getEmployeeById(id: number): EmployeeRow | null {
  const db = getDb();
  const row = db
    .prepare(`${EMPLOYEE_SELECT} WHERE e.id = ?`)
    .get(id) as EmployeeRow | undefined;
  return row ?? null;
}

export function createEmployee(input: z.infer<typeof createEmployeeSchema>): EmployeeRow {
  const db = getDb();
  const hash = bcrypt.hashSync(input.password ?? 'Passw0rd!', 10);
  const year = new Date().getUTCFullYear();

  const tx = db.transaction(() => {
    const info = db
      .prepare(
        `INSERT INTO employees (employee_code, name, email, password_hash, role, department, designation, manager_id, join_date, status)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 'active')`,
      )
      .run(
        input.employee_code.trim(),
        input.name.trim(),
        input.email.trim().toLowerCase(),
        hash,
        input.role,
        input.department.trim(),
        input.designation.trim(),
        input.manager_id ?? null,
        input.join_date,
      );

    const newId = Number(info.lastInsertRowid);
    const insertCredit = db.prepare(
      `INSERT INTO leave_credits (employee_id, year, type, days) VALUES (?, ?, ?, ?)`,
    );
    insertCredit.run(newId, year, 'casual', proRatedCredits(input.join_date, year, 'casual'));
    insertCredit.run(newId, year, 'sick', proRatedCredits(input.join_date, year, 'sick'));
    return newId;
  });

  const newId = tx();
  return getEmployeeById(newId)!;
}

export function updateEmployeeById(
  id: number,
  updates: Partial<z.infer<typeof hrUpdateEmployeeSchema>>,
): EmployeeRow | null {
  const db = getDb();
  const fields: string[] = [];
  const params: Array<string | number | null> = [];

  if (updates.name !== undefined) {
    fields.push('name = ?');
    params.push(updates.name.trim());
  }
  if (updates.email !== undefined) {
    fields.push('email = ?');
    params.push(updates.email.trim().toLowerCase());
  }
  if (updates.role !== undefined) {
    fields.push('role = ?');
    params.push(updates.role);
  }
  if (updates.department !== undefined) {
    fields.push('department = ?');
    params.push(updates.department.trim());
  }
  if (updates.designation !== undefined) {
    fields.push('designation = ?');
    params.push(updates.designation.trim());
  }
  if (updates.manager_id !== undefined) {
    fields.push('manager_id = ?');
    params.push(updates.manager_id);
  }
  if (updates.join_date !== undefined) {
    fields.push('join_date = ?');
    params.push(updates.join_date);
  }
  if (updates.status !== undefined) {
    fields.push('status = ?');
    params.push(updates.status);
  }

  if (fields.length === 0) {
    return getEmployeeById(id);
  }

  params.push(id);
  db.prepare(`UPDATE employees SET ${fields.join(', ')} WHERE id = ?`).run(...params);
  return getEmployeeById(id);
}
