import fs from 'node:fs';
import path from 'node:path';

export interface PolicySection {
  id: string;
  title: string;
  content: string;
}

const STOPWORDS = new Set([
  'the', 'is', 'at', 'which', 'on', 'a', 'an', 'and', 'or', 'for', 'to', 'of',
  'in', 'with', 'can', 'i', 'my', 'we', 'our', 'how', 'what', 'when', 'where',
  'who', 'do', 'does', 'are', 'be', 'if', 'it', 'this', 'that', 'from', 'by',
]);

export function getPolicyIndexPath(): string {
  return path.resolve(process.cwd(), 'data', 'policy-index.json');
}

/**
 * Plain-rules section splitter: splits raw policy text into titled sections
 * based on numbered headings (e.g. "1. Leave Policy", "Section 2: Working Hours")
 * or markdown headings.
 */
export function splitPolicyIntoSections(rawText: string): PolicySection[] {
  const lines = rawText.split(/\r?\n/);
  const headingRe = /^(?:#{1,3}\s+|(?:Section\s+)?\d+(?:\.\d+)?[.:)\s]+)[A-Z].{2,80}$/;

  const sections: PolicySection[] = [];
  let currentTitle = 'General Policy';
  let buffer: string[] = [];

  for (const line of lines) {
    const trimmed = line.trim();
    if (!trimmed) {
      buffer.push('');
      continue;
    }
    if (headingRe.test(trimmed)) {
      if (buffer.join('\n').trim().length > 0) {
        sections.push({
          id: `sec-${sections.length + 1}`,
          title: currentTitle,
          content: buffer.join('\n').trim(),
        });
      }
      currentTitle = trimmed.replace(/^#{1,3}\s+/, '');
      buffer = [];
    } else {
      buffer.push(trimmed);
    }
  }

  if (buffer.join('\n').trim().length > 0) {
    sections.push({
      id: `sec-${sections.length + 1}`,
      title: currentTitle,
      content: buffer.join('\n').trim(),
    });
  }

  return sections;
}

export async function buildPolicyIndexFromPdf(pdfPath: string): Promise<PolicySection[]> {
  const { PDFParse } = await import('pdf-parse');
  const buffer = fs.readFileSync(pdfPath);
  const parser = new PDFParse({ data: buffer });
  const parsed = await parser.getText();
  await parser.destroy();
  const sections = splitPolicyIntoSections(parsed.text || '');

  const outPath = getPolicyIndexPath();
  fs.mkdirSync(path.dirname(outPath), { recursive: true });
  fs.writeFileSync(outPath, JSON.stringify(sections, null, 2), 'utf-8');
  return sections;
}

export function loadPolicyIndex(): PolicySection[] {
  const indexPath = getPolicyIndexPath();
  if (!fs.existsSync(indexPath)) {
    return [];
  }
  try {
    const raw = fs.readFileSync(indexPath, 'utf-8');
    return JSON.parse(raw) as PolicySection[];
  } catch {
    return [];
  }
}

function tokenize(text: string): string[] {
  return text
    .toLowerCase()
    .replace(/[^a-z0-9\s]/g, ' ')
    .split(/\s+/)
    .filter((w) => w.length > 1 && !STOPWORDS.has(w));
}

/**
 * Plain-rules keyword retrieval: ranks sections by token overlap + title boost.
 */
export function retrieveTopSections(
  query: string,
  sections: PolicySection[],
  topK = 3,
): PolicySection[] {
  const qTokens = tokenize(query);
  if (qTokens.length === 0 || sections.length === 0) {
    return sections.slice(0, topK);
  }

  const scored = sections.map((sec) => {
    const titleLower = sec.title.toLowerCase();
    const contentLower = sec.content.toLowerCase();
    let score = 0;
    for (const tok of qTokens) {
      if (titleLower.includes(tok)) score += 3;
      if (contentLower.includes(tok)) score += 1;
    }
    return { sec, score };
  });

  scored.sort((a, b) => b.score - a.score);
  return scored.slice(0, topK).map((s) => s.sec);
}
