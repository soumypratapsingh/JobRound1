'use client';

import { useState } from 'react';
import type { ResumeScreeningEntry } from '@/server/ai/screening';

export function ScreeningClient({ aiEnabled }: { aiEnabled: boolean }) {
  const [jdText, setJdText] = useState('');
  const [resumesText, setResumesText] = useState<Array<{ name: string; text: string }>>([
    { name: 'Resume 1', text: '' },
    { name: 'Resume 2', text: '' },
    { name: 'Resume 3', text: '' },
    { name: 'Resume 4', text: '' },
    { name: 'Resume 5', text: '' },
  ]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [requirements, setRequirements] = useState<string[]>([]);
  const [results, setResults] = useState<ResumeScreeningEntry[]>([]);

  async function handleRun(useAttached: boolean) {
    setError(null);
    setLoading(true);
    try {
      const payload = useAttached
        ? {}
        : {
            jdText,
            resumes: resumesText.filter((r) => r.text.trim().length > 0),
          };
      const res = await fetch('/api/ai/screen', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || 'Resume screening failed.');
        return;
      }
      setRequirements(data.requirements || []);
      setResults(data.results || []);
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-slate-900">Resume Screening</h1>
        <p className="text-sm text-slate-500">
          Evaluates up to 5 resumes against each JD requirement with verbatim quote verification.
        </p>
      </div>

      {!aiEnabled && (
        <div className="rounded-xl border border-amber-300 bg-amber-50 p-4 text-sm text-amber-900">
          <strong>AI features disabled:</strong> No <code>AI_API_KEY</code> is configured in{' '}
          <code>.env</code>. The rest of the HRMS portal continues to work normally.
        </div>
      )}

      {error && (
        <div className="rounded-md border border-red-200 bg-red-50 px-4 py-2.5 text-sm text-red-700">
          {error}
        </div>
      )}

      <div className="rounded-xl border border-slate-200 bg-white p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="font-semibold text-slate-900">Job Description & Resumes</h2>
          <button
            type="button"
            disabled={!aiEnabled || loading}
            onClick={() => handleRun(true)}
            className="rounded-md border border-slate-300 px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-50"
          >
            Run on Attached Files (attachments/)
          </button>
        </div>

        <textarea
          rows={4}
          disabled={!aiEnabled}
          placeholder="Paste Job Description here (or leave empty to use attachments/)..."
          value={jdText}
          onChange={(e) => setJdText(e.target.value)}
          className="w-full rounded-md border border-slate-300 p-3 text-sm disabled:bg-slate-100"
        />

        <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
          {resumesText.map((r, i) => (
            <div key={i} className="space-y-1">
              <input
                type="text"
                disabled={!aiEnabled}
                value={r.name}
                onChange={(e) => {
                  const next = [...resumesText];
                  next[i] = { ...next[i], name: e.target.value };
                  setResumesText(next);
                }}
                className="w-full rounded-md border border-slate-300 px-2.5 py-1 text-xs font-semibold"
              />
              <textarea
                rows={3}
                disabled={!aiEnabled}
                placeholder={`Paste ${r.name} text...`}
                value={r.text}
                onChange={(e) => {
                  const next = [...resumesText];
                  next[i] = { ...next[i], text: e.target.value };
                  setResumesText(next);
                }}
                className="w-full rounded-md border border-slate-300 p-2 text-xs disabled:bg-slate-100"
              />
            </div>
          ))}
        </div>

        <button
          type="button"
          disabled={!aiEnabled || loading}
          onClick={() => handleRun(false)}
          className="rounded-md bg-slate-900 px-5 py-2 text-sm font-medium text-white hover:bg-slate-800 disabled:opacity-50"
        >
          {loading ? 'Screening...' : 'Screen Pasted Resumes'}
        </button>
      </div>

      {results.length > 0 && (
        <div className="overflow-x-auto rounded-xl border border-slate-200 bg-white">
          <table className="w-full text-left text-xs">
            <thead className="border-b border-slate-200 bg-slate-50 uppercase text-slate-500">
              <tr>
                <th className="px-4 py-3">Requirement ({requirements.length})</th>
                {results.map((r) => (
                  <th key={r.resumeName} className="px-4 py-3">
                    {r.resumeName}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {requirements.map((reqText, rIdx) => (
                <tr key={rIdx}>
                  <td className="px-4 py-3 font-medium text-slate-900">{reqText}</td>
                  {results.map((entry) => {
                    const match = entry.matches[rIdx];
                    if (!match) return <td key={entry.resumeName} className="px-4 py-3">—</td>;
                    return (
                      <td key={entry.resumeName} className="px-4 py-3 align-top">
                        <span
                          className={`inline-block rounded-full px-2 py-0.5 font-semibold ${
                            match.supported
                              ? 'bg-emerald-100 text-emerald-800'
                              : 'bg-slate-100 text-slate-600'
                          }`}
                        >
                          {match.supported ? 'Supported' : 'Not Supported'}
                        </span>
                        {match.quote && (
                          <blockquote className="mt-1.5 border-l-2 border-slate-300 pl-2 italic text-slate-600">
                            &ldquo;{match.quote}&rdquo;
                            {!match.quoteVerified && (
                              <span className="ml-1 text-[10px] font-semibold text-amber-700">
                                (unverified quote)
                              </span>
                            )}
                          </blockquote>
                        )}
                      </td>
                    );
                  })}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
