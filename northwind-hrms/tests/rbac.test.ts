import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { applySchema, getDb } from '@/server/db/client';
import { seedDatabase } from '@/server/db/seed';
import { authenticateUser } from '@/server/auth/login';
import { canAccessEmployee, type AuthUser } from '@/server/auth/guards';
import { decideLeave } from '@/server/services/leave';
import { retrieveTopSections, splitPolicyIntoSections } from '@/server/ai/policyIndex';
import { verifyQuoteInText } from '@/server/ai/screening';

describe('Server-side RBAC, Deactivation, and Plain-Rules AI Guards', () => {
  let tmpDbPath = '';

  beforeAll(() => {
    tmpDbPath = path.join(os.tmpdir(), `northwind-test-${Date.now()}.db`);
    process.env.DATABASE_PATH = tmpDbPath;
    const db = getDb();
    applySchema(db);
    seedDatabase(db);
  });

  afterAll(() => {
    const db = getDb();
    db.close();
    if (fs.existsSync(tmpDbPath)) {
      fs.unlinkSync(tmpDbPath);
    }
  });

  it('rejects login for deactivated employee while preserving history', () => {
    const res = authenticateUser('inactive@northwind.test', 'Passw0rd!');
    expect(res.ok).toBe(false);
    if (!res.ok) {
      expect(res.status).toBe(403);
      expect(res.error).toContain('deactivated');
    }

    const db = getDb();
    const historyCount = (
      db
        .prepare(
          `SELECT COUNT(*) AS cnt FROM attendance a
           JOIN employees e ON e.id = a.employee_id
           WHERE e.email = 'inactive@northwind.test'`,
        )
        .get() as { cnt: number }
    ).cnt;
    expect(historyCount).toBeGreaterThan(0);
  });

  it('prevents an employee from accessing another employee record', () => {
    const db = getDb();
    const emp1 = db
      .prepare('SELECT id, employee_code, name, email, role, department, designation, manager_id, join_date, status FROM employees WHERE email = ?')
      .get('employee1@northwind.test') as AuthUser;
    const hr = db
      .prepare('SELECT id FROM employees WHERE email = ?')
      .get('hr@northwind.test') as { id: number };

    expect(canAccessEmployee(emp1, emp1.id)).toBe(true);
    expect(canAccessEmployee(emp1, hr.id)).toBe(false);
  });

  it('prevents a manager from approving leave outside their own team', () => {
    const db = getDb();
    const mgr2 = db
      .prepare('SELECT id, employee_code, name, email, role, department, designation, manager_id, join_date, status FROM employees WHERE email = ?')
      .get('manager2@northwind.test') as AuthUser;

    // Seeded pending request #1 belongs to EMP005 (reports to manager1, NOT manager2)
    const req1 = db
      .prepare(
        `SELECT lr.id FROM leave_requests lr
         JOIN employees e ON e.id = lr.employee_id
         WHERE e.email = 'employee1@northwind.test' LIMIT 1`,
      )
      .get() as { id: number };

    const decision = decideLeave(mgr2, req1.id, 'approved');
    expect(decision.ok).toBe(false);
    if (!decision.ok) {
      expect(decision.status).toBe(403);
      expect(decision.error).toContain('own team');
    }
  });

  it('splits policy text into sections and retrieves relevant section', () => {
    const sample = `
1. Working Hours
Core working hours are 10:00 AM to 6:00 PM IST.
2. Casual Leave Policy
Employees receive 12 casual leave days per year, credited 1 per month.
    `;
    const sections = splitPolicyIntoSections(sample);
    expect(sections.length).toBe(2);
    const top = retrieveTopSections('How many casual leave days do we get?', sections, 1);
    expect(top[0]?.title).toContain('Casual Leave');
  });

  it('verifies verbatim resume quotes exist in resume text', () => {
    const resume = 'Led migration of PostgreSQL database and built TypeScript APIs.';
    expect(verifyQuoteInText(resume, 'built TypeScript APIs')).toBe(true);
    expect(verifyQuoteInText(resume, '10 years of Kubernetes experience')).toBe(false);
  });
});
