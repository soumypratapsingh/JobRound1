import { NextResponse } from 'next/server';
import { requireAuth } from '@/server/auth/guards';

export async function GET() {
  const auth = await requireAuth();
  if (auth.error) return auth.error;
  return NextResponse.json({ user: auth.user });
}
