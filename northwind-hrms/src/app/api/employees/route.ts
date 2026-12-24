import { NextRequest, NextResponse } from 'next/server';
import { requireAuth, requireRole } from '@/server/auth/guards';
import {
  createEmployee,
  createEmployeeSchema,
  listEmployeesForActor,
} from '@/server/services/employees';

export async function GET(req: NextRequest) {
  const auth = await requireAuth();
  if (auth.error) return auth.error;

  const q = req.nextUrl.searchParams.get('q') ?? '';
  const employees = listEmployeesForActor(auth.user, q);
  return NextResponse.json({ employees });
}

export async function POST(req: NextRequest) {
  const auth = await requireRole(['hr']);
  if (auth.error) return auth.error;

  try {
    const body = await req.json();
    const parsed = createEmployeeSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message ?? 'Invalid employee data.' },
        { status: 400 },
      );
    }

    const employee = createEmployee(parsed.data);
    return NextResponse.json({ employee }, { status: 201 });
  } catch (err) {
    const msg = err instanceof Error ? err.message : 'Failed to create employee.';
    if (msg.includes('UNIQUE constraint failed')) {
      return NextResponse.json(
        { error: 'An employee with this email or employee code already exists.' },
        { status: 409 },
      );
    }
    return NextResponse.json({ error: msg }, { status: 400 });
  }
}
