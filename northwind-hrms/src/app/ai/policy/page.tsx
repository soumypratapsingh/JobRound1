import { redirect } from 'next/navigation';
import { Navbar } from '@/components/Navbar';
import { getAuthUser } from '@/server/auth/guards';
import { isAiEnabled } from '@/server/ai/llm';
import { loadPolicyIndex } from '@/server/ai/policyIndex';
import { PolicyClient } from './PolicyClient';

export default async function PolicyAssistantPage() {
  const user = await getAuthUser();
  if (!user) {
    redirect('/login');
  }

  const aiEnabled = isAiEnabled();
  const sectionsCount = loadPolicyIndex().length;

  return (
    <div className="min-h-screen bg-slate-50">
      <Navbar user={user} />
      <main className="mx-auto max-w-4xl px-4 py-6">
        <PolicyClient aiEnabled={aiEnabled} sectionsCount={sectionsCount} />
      </main>
    </div>
  );
}
