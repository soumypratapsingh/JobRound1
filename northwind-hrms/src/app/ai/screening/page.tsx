import { redirect } from 'next/navigation';
import { Navbar } from '@/components/Navbar';
import { getAuthUser } from '@/server/auth/guards';
import { isAiEnabled } from '@/server/ai/llm';
import { ScreeningClient } from './ScreeningClient';

export default async function ResumeScreeningPage() {
  const user = await getAuthUser();
  if (!user) {
    redirect('/login');
  }
  if (user.role !== 'hr') {
    redirect('/dashboard');
  }

  return (
    <div className="min-h-screen bg-slate-50">
      <Navbar user={user} />
      <main className="mx-auto max-w-6xl px-4 py-6">
        <ScreeningClient aiEnabled={isAiEnabled()} />
      </main>
    </div>
  );
}
