import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import { requireAuth } from '@/server/auth/guards';
import { decideLeave } from '@/server/services/leave';

const decisionSchema = z.object({
  status: z.enum(['approved', 'rejected']),
});

export async function PATCH(
  req: NextRequest,
  context: { params: Promise<{ id: string }> },
) {
  const auth = await requireAuth();
  if (auth.error) return auth.error;

  const { id: rawId } = await context.params;
  const requestId = Number(rawId);
  if (!Number.isInteger(requestId) || requestId <= 0) {
    return NextResponse.json({ error: 'Invalid leave request ID.' }, { status: 400 });
  }

  try {
    const body = await req.json();
    const parsed = decisionSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: 'Status must be "approved" or "rejected".' },
        { status: 400 },
      );
    }

    const result = decideLeave(auth.user, requestId, parsed.data.status);
    if (!result.ok) {
      return NextResponse.json({ error: result.error }, { status: result.status });
    }

    return NextResponse.json({ request: result.request });
  } catch {
    return NextResponse.json({ error: 'Malformed request body.' }, { status: 400 });
  }
}
