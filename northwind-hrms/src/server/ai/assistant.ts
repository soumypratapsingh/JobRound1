import { z } from 'zod';
import { AiDisabledError, callLlmJson, isAiEnabled } from './llm';
import { loadPolicyIndex, retrieveTopSections } from './policyIndex';

const policyResponseSchema = z.object({
  answer: z.string(),
  section: z.string().nullable(),
});

export type PolicyAssistantResult =
  | { status: 'AI_DISABLED'; message: string }
  | { status: 'NO_POLICY'; answer: string; section: null }
  | { status: 'OK'; answer: string; section: string | null };

export async function askPolicyAssistant(question: string): Promise<PolicyAssistantResult> {
  if (!isAiEnabled()) {
    return {
      status: 'AI_DISABLED',
      message: 'AI features are disabled because AI_API_KEY is not configured.',
    };
  }

  const sections = loadPolicyIndex();
  if (sections.length === 0) {
    return {
      status: 'NO_POLICY',
      answer: "I don't know",
      section: null,
    };
  }

  const topSections = retrieveTopSections(question, sections, 3);
  const contextText = topSections
    .map((s) => `[Section: ${s.title}]\n${s.content}`)
    .join('\n\n---\n\n');

  try {
    const result = await callLlmJson({
      systemPrompt: `You are Northwind Labs' HR Policy Assistant.
Answer the employee's question using ONLY the provided policy sections.
Rules:
1. If the provided sections do NOT contain the answer, respond with exact JSON: {"answer": "I don't know", "section": null}.
2. Do NOT use outside knowledge or guess.
3. If the answer IS in the provided sections, provide a concise, accurate answer and set "section" to the exact [Section: ...] title you used.
Always return valid JSON with keys "answer" (string) and "section" (string or null).`,
      userPrompt: `Policy Sections:\n${contextText}\n\nEmployee Question: ${question}`,
      schema: policyResponseSchema,
    });

    return {
      status: 'OK',
      answer: result.answer,
      section: result.section,
    };
  } catch (err) {
    if (err instanceof AiDisabledError) {
      return { status: 'AI_DISABLED', message: err.message };
    }
    throw err;
  }
}
