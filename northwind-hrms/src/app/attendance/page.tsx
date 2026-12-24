import { redirect } from 'next/navigation';
import { Navbar } from '@/components/Navbar';
import { getAuthUser } from '@/server/auth/guards';
import { getMonthlyAttendance } from '@/server/services/attendance';
import { listEmployeesForActor } from '@/server/services/employees';
import { AttendanceClient } from './AttendanceClient';

export default async function AttendancePage() {
  const user = await getAuthUser();
  if (!user) {
    redirect('/login');
  }

  const employees = listEmployeesForActor(user, '').filter((e) => e.status === 'active');
  const month = new Date().toISOString().slice(0, 7);
  const initialEmpId = employees[0]?.id ?? user.id;
  const attResult = getMonthlyAttendance(user, initialEmpId, month);

  return (
    <div className="min-h-screen bg-slate-50">
      <Navbar user={user} />
      <main className="mx-auto max-w-6xl px-4 py-6">
        <AttendanceClient
          currentUser={user}
          employees={employees}
          initialEmployeeId={initialEmpId}
          initialMonth={month}
          initialRecords={attResult.ok ? attResult.records : []}
          initialHolidays={attResult.ok ? attResult.holidays : []}
        />
      </main>
    </div>
  );
}
