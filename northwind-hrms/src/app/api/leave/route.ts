import { NextRequest, NextResponse } from 'next/server';
import { requireAuth } from '@/server/auth/guards';
import {
  applyLeave,
  applyLeaveSchema,
  getLeaveBalances,
  listHolidays,
  listLeaveRequestsForActor,
} from '@/server/services/leave';

export async function GET() {
  const auth = await requireAuth();
  if (auth.error) return auth.error;

  const year = new Date().getUTCFullYear();
  const requests = listLeaveRequestsForActor(auth.user);
  const balances = getLeaveBalances(auth.user.id, year);
  const holidays = listHolidays();

  return NextResponse.json({ requests, balances, holidays });
}

export async function POST(req: NextRequest) {
  const auth = await requireAuth();
  if (auth.error) return auth.error;

  try {
    const body = await req.json();
    const parsed = applyLeaveSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message ?? 'Invalid leave request.' },
        { status: 400 },
      );
    }

    const result = applyLeave(auth.user.id, parsed.data);
    if (!result.ok) {
      return NextResponse.json({ error: result.error }, { status: result.status });
    }

    return NextResponse.json({ request: result.request }, { status: 201 });
  } catch {
    return NextResponse.json({ error: 'Malformed request body.' }, { status: 400 });
  }
}
