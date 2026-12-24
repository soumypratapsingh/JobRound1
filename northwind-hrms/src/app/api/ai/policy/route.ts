import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import { requireAuth } from '@/server/auth/guards';
import { askPolicyAssistant } from '@/server/ai/assistant';
import { isAiEnabled } from '@/server/ai/llm';
import { loadPolicyIndex } from '@/server/ai/policyIndex';

const questionSchema = z.object({
  question: z.string().trim().min(2, 'Please enter a question.'),
});

export async function GET() {
  const auth = await requireAuth();
  if (auth.error) return auth.error;

  const sections = loadPolicyIndex();
  return NextResponse.json({
    enabled: isAiEnabled(),
    sectionsCount: sections.length,
  });
}

export async function POST(req: NextRequest) {
  const auth = await requireAuth();
  if (auth.error) return auth.error;

  if (!isAiEnabled()) {
    return NextResponse.json(
      {
        status: 'AI_DISABLED',
        error: 'AI features are disabled: AI_API_KEY is not configured.',
      },
      { status: 503 },
    );
  }

  try {
    const body = await req.json();
    const parsed = questionSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message ?? 'Invalid question.' },
        { status: 400 },
      );
    }

    const result = await askPolicyAssistant(parsed.data.question);
    if (result.status === 'AI_DISABLED') {
      return NextResponse.json(
        { status: 'AI_DISABLED', error: result.message },
        { status: 503 },
      );
    }
    return NextResponse.json(result);
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : 'Policy assistant failed.' },
      { status: 500 },
    );
  }
}
