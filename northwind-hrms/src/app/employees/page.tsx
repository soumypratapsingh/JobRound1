import { redirect } from 'next/navigation';
import { Navbar } from '@/components/Navbar';
import { getAuthUser } from '@/server/auth/guards';
import { listEmployeesForActor } from '@/server/services/employees';
import { EmployeesClient } from './EmployeesClient';

export default async function EmployeesPage() {
  const user = await getAuthUser();
  if (!user) {
    redirect('/login');
  }

  const initialEmployees = listEmployeesForActor(user, '');

  return (
    <div className="min-h-screen bg-slate-50">
      <Navbar user={user} />
      <main className="mx-auto max-w-6xl px-4 py-6">
        <EmployeesClient currentUser={user} initialEmployees={initialEmployees} />
      </main>
    </div>
  );
}
