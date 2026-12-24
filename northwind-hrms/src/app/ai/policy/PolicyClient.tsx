'use client';

import { useState } from 'react';

interface QAEntry {
  question: string;
  answer: string;
  section: string | null;
}

export function PolicyClient({
  aiEnabled,
  sectionsCount,
}: {
  aiEnabled: boolean;
  sectionsCount: number;
}) {
  const [question, setQuestion] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [history, setHistory] = useState<QAEntry[]>([]);

  async function handleAsk(e: React.FormEvent) {
    e.preventDefault();
    if (!question.trim()) return;
    setError(null);
    setLoading(true);
    try {
      const res = await fetch('/api/ai/policy', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ question }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || 'Failed to get answer.');
        return;
      }
      setHistory((prev) => [
        { question, answer: data.answer, section: data.section ?? null },
        ...prev,
      ]);
      setQuestion('');
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-slate-900">HR Policy Assistant</h1>
        <p className="text-sm text-slate-500">
          Answers strictly from the company policy PDF ({sectionsCount} indexed section(s)) and cites the section used.
        </p>
      </div>

      {!aiEnabled && (
        <div className="rounded-xl border border-amber-300 bg-amber-50 p-4 text-sm text-amber-900">
          <strong>AI features disabled:</strong> No <code>AI_API_KEY</code> is configured in{' '}
          <code>.env</code>. The rest of the HRMS portal continues to work normally.
        </div>
      )}

      {aiEnabled && sectionsCount === 0 && (
        <div className="rounded-xl border border-slate-200 bg-white p-4 text-sm text-slate-600">
          No policy PDF has been indexed yet. Place the policy PDF in{' '}
          <code>attachments/policy.pdf</code> and run <code>npm run setup</code>.
        </div>
      )}

      {error && (
        <div className="rounded-md border border-red-200 bg-red-50 px-4 py-2.5 text-sm text-red-700">
          {error}
        </div>
      )}

      <form onSubmit={handleAsk} className="flex gap-2">
        <input
          type="text"
          disabled={!aiEnabled || loading}
          value={question}
          onChange={(e) => setQuestion(e.target.value)}
          placeholder="Ask a question about company policy..."
          className="flex-1 rounded-md border border-slate-300 bg-white px-3 py-2 text-sm disabled:bg-slate-100"
        />
        <button
          type="submit"
          disabled={!aiEnabled || loading}
          className="rounded-md bg-slate-900 px-5 py-2 text-sm font-medium text-white hover:bg-slate-800 disabled:opacity-50"
        >
          {loading ? 'Thinking...' : 'Ask'}
        </button>
      </form>

      <div className="space-y-4">
        {history.map((item, idx) => (
          <div key={idx} className="rounded-xl border border-slate-200 bg-white p-4 space-y-2">
            <div className="text-sm font-semibold text-slate-900">Q: {item.question}</div>
            <div className="text-sm text-slate-700">{item.answer}</div>
            {item.section && (
              <div className="inline-block rounded-full bg-slate-100 px-2.5 py-0.5 text-xs font-medium text-slate-700">
                Source: {item.section}
              </div>
            )}
          </div>
        ))}
      </div>
    </div>
  );
}
