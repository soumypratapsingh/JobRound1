import bcrypt from 'bcryptjs';
import type Database from 'better-sqlite3';
import { proRatedCredits } from '@/server/rules/leave';

const DEMO_PASSWORD_PLAIN = 'Passw0rd!';

interface SeedEmployee {
  employee_code: string;
  name: string;
  email: string;
  role: 'hr' | 'manager' | 'employee';
  department: string;
  designation: string;
  manager_code: string | null;
  join_date: string;
  status: 'active' | 'inactive';
}

const DEFAULT_HOLIDAYS: Array<{ date: string; name: string }> = [
  { date: '2026-01-01', name: "New Year's Day" },
  { date: '2026-01-26', name: 'Republic Day' },
  { date: '2026-04-03', name: 'Good Friday' },
  { date: '2026-05-25', name: 'Memorial Day' },
  { date: '2026-07-03', name: 'Independence Day (Observed)' },
  { date: '2026-09-07', name: 'Labor Day' },
  { date: '2026-11-26', name: 'Thanksgiving Day' },
  { date: '2026-12-25', name: 'Christmas Day' },
];

function buildDefaultRoster(): SeedEmployee[] {
  const roster: SeedEmployee[] = [
    {
      employee_code: 'EMP001',
      name: 'Priya Sharma',
      email: 'hr@northwind.test',
      role: 'hr',
      department: 'People & HR',
      designation: 'HR Manager',
      manager_code: null,
      join_date: '2023-01-10',
      status: 'active',
    },
    {
      employee_code: 'EMP002',
      name: 'Arjun Mehta',
      email: 'manager1@northwind.test',
      role: 'manager',
      department: 'Engineering',
      designation: 'Engineering Manager',
      manager_code: 'EMP001',
      join_date: '2023-03-15',
      status: 'active',
    },
    {
      employee_code: 'EMP003',
      name: 'Elena Rostova',
      email: 'manager2@northwind.test',
      role: 'manager',
      department: 'Product & Design',
      designation: 'Product Manager',
      manager_code: 'EMP001',
      join_date: '2023-06-01',
      status: 'active',
    },
    {
      employee_code: 'EMP004',
      name: 'Marcus Vance',
      email: 'manager3@northwind.test',
      role: 'manager',
      department: 'Operations',
      designation: 'Operations Lead',
      manager_code: 'EMP001',
      join_date: '2024-01-15',
      status: 'active',
    },
    {
      employee_code: 'EMP005',
      name: 'Aarav Patel',
      email: 'employee1@northwind.test',
      role: 'employee',
      department: 'Engineering',
      designation: 'Software Engineer',
      manager_code: 'EMP002',
      join_date: '2024-02-01',
      status: 'active',
    },
  ];

  const sampleNames = [
    'Neha Kapoor', 'Liam OConnor', 'Sofia Chen', 'Rohan Verma', 'Maya Lin',
    'Ethan Brooks', 'Ananya Rao', 'Noah Kim', 'Zara Ali', 'Lucas Silva',
    'Isha Nair', 'Daniel Park', 'Chloe Martin', 'Vikram Joshi', 'Hannah Weber',
    'Kabir Singh', 'Grace Hopper', 'Omar Farooq', 'Mia Alvarez', 'Dev Kulkarni',
    'Ava Robinson', 'Siddharth Roy', 'Claire Dubois', 'Karan Malhotra', 'Ruby Foster',
    'Nikhil Iyer', 'Emma Watson', 'Tariq Hassan', 'Sanya Mirza', 'Owen Hughes',
    'Pooja Desai', 'Leo Zhang', 'Meera Krishnan', 'Julian Scott',
  ];

  const departments = [
    { dept: 'Engineering', desig: 'Software Engineer', mgr: 'EMP002' },
    { dept: 'Product & Design', desig: 'Product Designer', mgr: 'EMP003' },
    { dept: 'Operations', desig: 'Operations Analyst', mgr: 'EMP004' },
  ];

  const joinDates = [
    '2024-04-10', '2024-08-19', '2025-01-06', '2025-05-12',
    '2026-01-05', '2026-04-01', '2026-07-01', '2026-09-01',
  ];

  sampleNames.forEach((name, idx) => {
    const num = idx + 6; // EMP006 .. EMP039
    const code = `EMP${String(num).padStart(3, '0')}`;
    const slug = name.toLowerCase().replace(/[^a-z]+/g, '.');
    const group = departments[idx % departments.length];
    roster.push({
      employee_code: code,
      name,
      email: `${slug}@northwind.test`,
      role: 'employee',
      department: group.dept,
      designation: group.desig,
      manager_code: group.mgr,
      join_date: joinDates[idx % joinDates.length],
      status: 'active',
    });
  });

  // EMP040: deactivated employee (history preserved, login blocked)
  roster.push({
    employee_code: 'EMP040',
    name: 'Samir Kulkarni',
    email: 'inactive@northwind.test',
    role: 'employee',
    department: 'Engineering',
    designation: 'Former QA Engineer',
    manager_code: 'EMP002',
    join_date: '2024-01-10',
    status: 'inactive',
  });

  return roster;
}

export function seedDatabase(db: Database.Database): void {
  const existingCount = (
    db.prepare('SELECT COUNT(*) AS cnt FROM employees').get() as { cnt: number }
  ).cnt;

  if (existingCount > 0) {
    console.log(`Database already seeded (${existingCount} employees). Skipping seed.`);
    return;
  }

  const passwordHash = bcrypt.hashSync(DEMO_PASSWORD_PLAIN, 10);
  const roster = buildDefaultRoster();
  const currentYear = new Date().getUTCFullYear();
  const todayIso = new Date().toISOString().slice(0, 10);

  const tx = db.transaction(() => {
    const insertEmp = db.prepare(`
      INSERT INTO employees (employee_code, name, email, password_hash, role, department, designation, manager_id, join_date, status)
      VALUES (?, ?, ?, ?, ?, ?, ?, NULL, ?, ?)
    `);

    const codeToId = new Map<string, number>();
    for (const emp of roster) {
      const info = insertEmp.run(
        emp.employee_code,
        emp.name,
        emp.email,
        passwordHash,
        emp.role,
        emp.department,
        emp.designation,
        emp.join_date,
        emp.status,
      );
      codeToId.set(emp.employee_code, Number(info.lastInsertRowid));
    }

    const updateMgr = db.prepare('UPDATE employees SET manager_id = ? WHERE id = ?');
    for (const emp of roster) {
      if (emp.manager_code) {
        const empId = codeToId.get(emp.employee_code);
        const mgrId = codeToId.get(emp.manager_code);
        if (empId && mgrId) {
          updateMgr.run(mgrId, empId);
        }
      }
    }

    const insertHoliday = db.prepare(
      'INSERT OR IGNORE INTO holidays (date, name) VALUES (?, ?)',
    );
    for (const h of DEFAULT_HOLIDAYS) {
      insertHoliday.run(h.date, h.name);
    }

    const insertCredit = db.prepare(`
      INSERT OR IGNORE INTO leave_credits (employee_id, year, type, days)
      VALUES (?, ?, ?, ?)
    `);
    for (const emp of roster) {
      const empId = codeToId.get(emp.employee_code)!;
      insertCredit.run(empId, currentYear, 'casual', proRatedCredits(emp.join_date, currentYear, 'casual'));
      insertCredit.run(empId, currentYear, 'sick', proRatedCredits(emp.join_date, currentYear, 'sick'));
    }

    // Seed sample attendance for today for active employees (first 12 employees)
    const hrId = codeToId.get('EMP001')!;
    const insertAtt = db.prepare(`
      INSERT OR IGNORE INTO attendance (employee_id, date, status, marked_by)
      VALUES (?, ?, ?, ?)
    `);
    for (let i = 1; i <= 12; i++) {
      const empId = codeToId.get(`EMP${String(i).padStart(3, '0')}`);
      if (!empId) continue;
      const status = i === 10 ? 'absent' : i === 11 ? 'half_day' : 'present';
      insertAtt.run(empId, todayIso, status, hrId);
    }

    // Historical attendance for deactivated employee EMP040 (proves history stays)
    const inactiveId = codeToId.get('EMP040')!;
    insertAtt.run(inactiveId, '2026-01-15', 'present', hrId);

    // Sample pending leave requests so Manager & HR dashboards show pending approvals
    const emp1Id = codeToId.get('EMP005')!;
    const emp6Id = codeToId.get('EMP006')!;
    const insertLeave = db.prepare(`
      INSERT INTO leave_requests (employee_id, type, start_date, end_date, days, reason, status)
      VALUES (?, ?, ?, ?, ?, ?, ?)
    `);
    insertLeave.run(emp1Id, 'casual', '2026-12-28', '2026-12-29', 2, 'Year-end family visit', 'pending');
    insertLeave.run(emp6Id, 'sick', '2026-12-30', '2026-12-30', 1, 'Dental appointment', 'pending');
  });

  tx();
  console.log(`Seeded ${roster.length} employees, ${DEFAULT_HOLIDAYS.length} holidays, leave credits, and sample records.`);
}
