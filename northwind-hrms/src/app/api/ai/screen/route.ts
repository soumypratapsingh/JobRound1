import fs from 'node:fs';
import path from 'node:path';
import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import { requireRole } from '@/server/auth/guards';
import { isAiEnabled } from '@/server/ai/llm';
import {
  extractTextFromFile,
  screenResumes,
  type ResumeInput,
} from '@/server/ai/screening';

const screenPayloadSchema = z.object({
  jdText: z.string().trim().min(10, 'Job description text is required.'),
  resumes: z
    .array(
      z.object({
        name: z.string().trim().min(1),
        text: z.string().trim().min(10),
      }),
    )
    .min(1, 'At least one resume is required.')
    .max(5, 'Maximum 5 resumes supported.'),
});

async function loadAttachedFiles(): Promise<{
  jdText: string | null;
  resumes: ResumeInput[];
}> {
  const dir = path.resolve(process.cwd(), 'attachments');
  if (!fs.existsSync(dir)) {
    return { jdText: null, resumes: [] };
  }
  const files = fs.readdirSync(dir);
  let jdText: string | null = null;
  const resumes: ResumeInput[] = [];

  for (const file of files) {
    const lower = file.toLowerCase();
    const fullPath = path.join(dir, file);
    if (lower.includes('jd') || lower.includes('job_description') || lower.includes('job-description')) {
      jdText = await extractTextFromFile(fullPath);
    } else if (lower.includes('resume') || lower.includes('cv')) {
      resumes.push({ name: file, text: await extractTextFromFile(fullPath) });
    }
  }

  return { jdText, resumes: resumes.slice(0, 5) };
}

export async function GET() {
  const auth = await requireRole(['hr']);
  if (auth.error) return auth.error;

  const attached = await loadAttachedFiles();
  return NextResponse.json({
    enabled: isAiEnabled(),
    hasAttachedJd: Boolean(attached.jdText),
    attachedResumesCount: attached.resumes.length,
  });
}

export async function POST(req: NextRequest) {
  const auth = await requireRole(['hr']);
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
    const body = await req.json().catch(() => ({}));
    let jdText: string | undefined = body.jdText;
    let resumes: ResumeInput[] | undefined = body.resumes;

    if (!jdText || !resumes || resumes.length === 0) {
      const attached = await loadAttachedFiles();
      jdText = jdText || attached.jdText || undefined;
      resumes = resumes && resumes.length > 0 ? resumes : attached.resumes;
    }

    const parsed = screenPayloadSchema.safeParse({ jdText, resumes });
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message ?? 'Provide a JD and up to 5 resumes.' },
        { status: 400 },
      );
    }

    const result = await screenResumes(parsed.data.jdText, parsed.data.resumes);
    if (result.status === 'AI_DISABLED') {
      return NextResponse.json(
        { status: 'AI_DISABLED', error: result.message },
        { status: 503 },
      );
    }
    return NextResponse.json(result);
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : 'Resume screening failed.' },
      { status: 500 },
    );
  }
}
