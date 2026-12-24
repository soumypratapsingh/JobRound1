import { redirect } from 'next/navigation';
import { Navbar } from '@/components/Navbar';
import { getAuthUser } from '@/server/auth/guards';
import {
  getLeaveBalances,
  listHolidays,
  listLeaveRequestsForActor,
} from '@/server/services/leave';
import { LeaveClient } from './LeaveClient';

export default async function LeavePage() {
  const user = await getAuthUser();
  if (!user) {
    redirect('/login');
  }

  const year = new Date().getUTCFullYear();
  const balances = getLeaveBalances(user.id, year);
  const requests = listLeaveRequestsForActor(user);
  const holidays = listHolidays();

  return (
    <div className="min-h-screen bg-slate-50">
      <Navbar user={user} />
      <main className="mx-auto max-w-6xl px-4 py-6">
        <LeaveClient
          currentUser={user}
          initialBalances={balances}
          initialRequests={requests}
          holidays={holidays}
        />
      </main>
    </div>
  );
}
