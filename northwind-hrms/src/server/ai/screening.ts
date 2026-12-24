import fs from 'node:fs';
import path from 'node:path';
import { z } from 'zod';
import { AiDisabledError, callLlmJson, isAiEnabled } from './llm';

export interface ResumeInput {
  name: string;
  text: string;
}

export interface RequirementMatch {
  requirement: string;
  supported: boolean;
  quote: string | null;
  quoteVerified: boolean;
}

export interface ResumeScreeningEntry {
  resumeName: string;
  matches: RequirementMatch[];
}

export type ScreeningResult =
  | { status: 'AI_DISABLED'; message: string }
  | { status: 'OK'; requirements: string[]; results: ResumeScreeningEntry[] };

const requirementsSchema = z.object({
  requirements: z.array(z.string()).min(1),
});

const resumeEvalSchema = z.object({
  matches: z.array(
    z.object({
      requirement: z.string(),
      supported: z.boolean(),
      quote: z.string().nullable(),
    }),
  ),
});

function normalizeWhitespace(s: string): string {
  return s.replace(/\s+/g, ' ').trim().toLowerCase();
}

/**
 * Plain-rules anti-hallucination guard: checks that the quoted line
 * literally appears inside the resume text.
 */
export function verifyQuoteInText(resumeText: string, quote: string | null): boolean {
  if (!quote || quote.trim().length < 4) return false;
  return normalizeWhitespace(resumeText).includes(normalizeWhitespace(quote));
}

export async function extractTextFromFile(filePath: string): Promise<string> {
  const ext = path.extname(filePath).toLowerCase();
  if (ext === '.pdf') {
    const { PDFParse } = await import('pdf-parse');
    const parser = new PDFParse({ data: fs.readFileSync(filePath) });
    const data = await parser.getText();
    await parser.destroy();
    return data.text || '';
  }
  if (ext === '.docx') {
    const mammoth = await import('mammoth');
    const res = await mammoth.extractRawText({ path: filePath });
    return res.value || '';
  }
  return fs.readFileSync(filePath, 'utf-8');
}

export async function screenResumes(
  jdText: string,
  resumes: ResumeInput[],
): Promise<ScreeningResult> {
  if (!isAiEnabled()) {
    return {
      status: 'AI_DISABLED',
      message: 'AI features are disabled because AI_API_KEY is not configured.',
    };
  }

  try {
    const reqOut = await callLlmJson({
      systemPrompt: `Extract the key concrete job requirements from the job description.
Return valid JSON: {"requirements": ["req 1", "req 2", ...]}. Keep each requirement concise (5-15 words).`,
      userPrompt: jdText,
      schema: requirementsSchema,
    });

    const results: ResumeScreeningEntry[] = [];

    for (const resume of resumes) {
      const evalOut = await callLlmJson({
        systemPrompt: `You are evaluating a candidate resume against a list of job requirements.
For EACH requirement, determine if the resume supports it.
Rules:
1. If supported, set "supported": true and "quote" to an EXACT verbatim line/phrase copied from the resume text.
2. If not supported, set "supported": false and "quote": null.
3. Return valid JSON: {"matches": [{"requirement": "...", "supported": true/false, "quote": "..." | null}]}.`,
        userPrompt: `Requirements:\n${reqOut.requirements.map((r, i) => `${i + 1}. ${r}`).join('\n')}\n\nResume (${resume.name}):\n${resume.text}`,
        schema: resumeEvalSchema,
      });

      const verifiedMatches: RequirementMatch[] = evalOut.matches.map((m) => {
        const verified = m.supported ? verifyQuoteInText(resume.text, m.quote) : false;
        return {
          requirement: m.requirement,
          supported: m.supported,
          quote: m.quote,
          quoteVerified: verified,
        };
      });

      results.push({
        resumeName: resume.name,
        matches: verifiedMatches,
      });
    }

    return {
      status: 'OK',
      requirements: reqOut.requirements,
      results,
    };
  } catch (err) {
    if (err instanceof AiDisabledError) {
      return { status: 'AI_DISABLED', message: err.message };
    }
    throw err;
  }
}
