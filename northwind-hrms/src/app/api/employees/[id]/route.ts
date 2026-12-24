import { NextRequest, NextResponse } from 'next/server';
import { canAccessEmployee, requireAuth } from '@/server/auth/guards';
import {
  getEmployeeById,
  hrUpdateEmployeeSchema,
  selfUpdateEmployeeSchema,
  updateEmployeeById,
} from '@/server/services/employees';

function parseId(raw: string): number | null {
  const n = Number(raw);
  return Number.isInteger(n) && n > 0 ? n : null;
}

export async function GET(
  _req: NextRequest,
  context: { params: Promise<{ id: string }> },
) {
  const auth = await requireAuth();
  if (auth.error) return auth.error;

  const { id: rawId } = await context.params;
  const targetId = parseId(rawId);
  if (!targetId) {
    return NextResponse.json({ error: 'Invalid employee ID.' }, { status: 400 });
  }

  if (!canAccessEmployee(auth.user, targetId)) {
    return NextResponse.json(
      { error: 'Forbidden: you cannot access another employee record.' },
      { status: 403 },
    );
  }

  const employee = getEmployeeById(targetId);
  if (!employee) {
    return NextResponse.json({ error: 'Employee not found.' }, { status: 404 });
  }

  return NextResponse.json({ employee });
}

export async function PATCH(
  req: NextRequest,
  context: { params: Promise<{ id: string }> },
) {
  const auth = await requireAuth();
  if (auth.error) return auth.error;

  const { id: rawId } = await context.params;
  const targetId = parseId(rawId);
  if (!targetId) {
    return NextResponse.json({ error: 'Invalid employee ID.' }, { status: 400 });
  }

  const existing = getEmployeeById(targetId);
  if (!existing) {
    return NextResponse.json({ error: 'Employee not found.' }, { status: 404 });
  }

  try {
    const body = (await req.json()) as Record<string, unknown>;

    if (auth.user.role === 'hr') {
      const parsed = hrUpdateEmployeeSchema.safeParse(body);
      if (!parsed.success) {
        return NextResponse.json(
          { error: parsed.error.issues[0]?.message ?? 'Invalid update payload.' },
          { status: 400 },
        );
      }
      const updated = updateEmployeeById(targetId, parsed.data);
      return NextResponse.json({ employee: updated });
    }

    // Non-HR users can only edit their own safe profile fields
    if (auth.user.id !== targetId) {
      return NextResponse.json(
        { error: 'Forbidden: only HR can edit other employee records.' },
        { status: 403 },
      );
    }

    const restrictedKeys = ['role', 'status', 'manager_id', 'join_date', 'email', 'employee_code'];
    for (const key of restrictedKeys) {
      if (key in body) {
        return NextResponse.json(
          { error: `Forbidden: only HR can modify "${key}".` },
          { status: 403 },
        );
      }
    }

    const parsed = selfUpdateEmployeeSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message ?? 'Invalid profile update.' },
        { status: 400 },
      );
    }

    const updated = updateEmployeeById(targetId, parsed.data);
    return NextResponse.json({ employee: updated });
  } catch (err) {
    const msg = err instanceof Error ? err.message : 'Failed to update employee.';
    if (msg.includes('UNIQUE constraint failed')) {
      return NextResponse.json(
        { error: 'Email already in use by another employee.' },
        { status: 409 },
      );
    }
    return NextResponse.json({ error: msg }, { status: 400 });
  }
}
