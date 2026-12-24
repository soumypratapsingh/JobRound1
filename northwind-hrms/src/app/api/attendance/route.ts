import { NextRequest, NextResponse } from 'next/server';
import { requireAuth } from '@/server/auth/guards';
import {
  getMonthlyAttendance,
  markAttendance,
  markAttendanceSchema,
} from '@/server/services/attendance';

export async function GET(req: NextRequest) {
  const auth = await requireAuth();
  if (auth.error) return auth.error;

  const employeeIdParam = req.nextUrl.searchParams.get('employeeId');
  const employeeId = employeeIdParam ? Number(employeeIdParam) : auth.user.id;
  if (!Number.isInteger(employeeId) || employeeId <= 0) {
    return NextResponse.json({ error: 'Invalid employeeId.' }, { status: 400 });
  }

  const month =
    req.nextUrl.searchParams.get('month') ?? new Date().toISOString().slice(0, 7);

  const result = getMonthlyAttendance(auth.user, employeeId, month);
  if (!result.ok) {
    return NextResponse.json({ error: result.error }, { status: result.status });
  }

  return NextResponse.json({
    employeeId,
    month,
    records: result.records,
    holidays: result.holidays,
  });
}

export async function POST(req: NextRequest) {
  const auth = await requireAuth();
  if (auth.error) return auth.error;

  try {
    const body = await req.json();
    const parsed = markAttendanceSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message ?? 'Invalid attendance payload.' },
        { status: 400 },
      );
    }

    const result = markAttendance(auth.user, parsed.data);
    if (!result.ok) {
      return NextResponse.json({ error: result.error }, { status: result.status });
    }

    return NextResponse.json({ record: result.record });
  } catch {
    return NextResponse.json({ error: 'Malformed request body.' }, { status: 400 });
  }
}
