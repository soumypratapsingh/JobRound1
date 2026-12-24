import { NextResponse } from 'next/server';
import { requireAuth } from '@/server/auth/guards';
import { getDashboardSummary } from '@/server/services/dashboard';

export async function GET() {
  const auth = await requireAuth();
  if (auth.error) return auth.error;

  const summary = getDashboardSummary(auth.user);
  return NextResponse.json(summary);
}
