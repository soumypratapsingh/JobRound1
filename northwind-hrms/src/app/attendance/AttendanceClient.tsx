'use client';

import { useState } from 'react';
import type { AuthUser } from '@/server/auth/guards';
import type { AttendanceRecord, AttendanceStatus } from '@/server/services/attendance';
import type { EmployeeRow } from '@/server/services/employees';

const STATUS_STYLE: Record<AttendanceStatus, string> = {
  present: 'bg-emerald-100 text-emerald-800 border-emerald-200',
  absent: 'bg-red-100 text-red-700 border-red-200',
  half_day: 'bg-amber-100 text-amber-800 border-amber-200',
};

const STATUS_LABEL: Record<AttendanceStatus, string> = {
  present: 'Present',
  absent: 'Absent',
  half_day: 'Half-day',
};

export function AttendanceClient({
  currentUser,
  employees,
  initialEmployeeId,
  initialMonth,
  initialRecords,
  initialHolidays,
}: {
  currentUser: AuthUser;
  employees: EmployeeRow[];
  initialEmployeeId: number;
  initialMonth: string;
  initialRecords: AttendanceRecord[];
  initialHolidays: Array<{ date: string; name: string }>;
}) {
  const [selectedEmpId, setSelectedEmpId] = useState(initialEmployeeId);
  const [month, setMonth] = useState(initialMonth);
  const [records, setRecords] = useState<AttendanceRecord[]>(initialRecords);
  const [holidays, setHolidays] = useState(initialHolidays);

  const [markDate, setMarkDate] = useState(new Date().toISOString().slice(0, 10));
  const [markStatus, setMarkStatus] = useState<AttendanceStatus>('present');
  const [message, setMessage] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);

  const canMark =
    currentUser.role === 'hr' ||
    (currentUser.role === 'manager' && selectedEmpId !== currentUser.id);

  async function loadMonth(empId: number, m: string) {
    const res = await fetch(`/api/attendance?employeeId=${empId}&month=${encodeURIComponent(m)}`);
    if (res.ok) {
      const data = await res.json();
      setRecords(data.records);
      setHolidays(data.holidays);
    }
  }

  async function handleMark(e: React.FormEvent) {
    e.preventDefault();
    setMessage(null);
    const res = await fetch('/api/attendance', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        employee_id: selectedEmpId,
        date: markDate,
        status: markStatus,
      }),
    });
    const data = await res.json();
    if (!res.ok) {
      setMessage({ type: 'err', text: data.error || 'Failed to mark attendance.' });
      return;
    }
    setMessage({ type: 'ok', text: `Marked ${markDate} as ${STATUS_LABEL[markStatus]}.` });
    await loadMonth(selectedEmpId, month);
  }

  // Build days in selected month
  const [y, m] = month.split('-').map(Number);
  const daysInMonth = new Date(Date.UTC(y, m, 0)).getUTCDate();
  const recordMap = new Map(records.map((r) => [r.date, r.status]));
  const holidayMap = new Map(holidays.map((h) => [h.date, h.name]));

  const daysList = Array.from({ length: daysInMonth }, (_, i) => {
    const dayNum = i + 1;
    const iso = `${month}-${String(dayNum).padStart(2, '0')}`;
    const dow = new Date(Date.UTC(y, m - 1, dayNum)).getUTCDay();
    return {
      dayNum,
      iso,
      isWeekend: dow === 0 || dow === 6,
      holiday: holidayMap.get(iso) ?? null,
      status: recordMap.get(iso) ?? null,
    };
  });

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">Attendance</h1>
          <p className="text-sm text-slate-500">Monthly attendance view per employee</p>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          <select
            value={selectedEmpId}
            onChange={(e) => {
              const id = Number(e.target.value);
              setSelectedEmpId(id);
              loadMonth(id, month);
            }}
            className="rounded-md border border-slate-300 bg-white px-3 py-2 text-sm"
          >
            {employees.map((emp) => (
              <option key={emp.id} value={emp.id}>
                {emp.name} ({emp.employee_code})
              </option>
            ))}
          </select>
          <input
            type="month"
            value={month}
            onChange={(e) => {
              const nextMonth = e.target.value;
              setMonth(nextMonth);
              loadMonth(selectedEmpId, nextMonth);
            }}
            className="rounded-md border border-slate-300 bg-white px-3 py-2 text-sm"
          />
        </div>
      </div>

      {message && (
        <div
          className={`rounded-md border px-4 py-2.5 text-sm ${
            message.type === 'ok'
              ? 'border-emerald-200 bg-emerald-50 text-emerald-800'
              : 'border-red-200 bg-red-50 text-red-700'
          }`}
        >
          {message.text}
        </div>
      )}

      {canMark && (
        <form
          onSubmit={handleMark}
          className="flex flex-wrap items-end gap-3 rounded-xl border border-slate-200 bg-white p-4"
        >
          <div>
            <label className="block text-xs font-medium text-slate-600">Date</label>
            <input
              type="date"
              required
              value={markDate}
              onChange={(e) => setMarkDate(e.target.value)}
              className="mt-1 rounded-md border border-slate-300 px-3 py-2 text-sm"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-600">Status</label>
            <select
              value={markStatus}
              onChange={(e) => setMarkStatus(e.target.value as AttendanceStatus)}
              className="mt-1 rounded-md border border-slate-300 px-3 py-2 text-sm"
            >
              <option value="present">Present</option>
              <option value="absent">Absent</option>
              <option value="half_day">Half-day</option>
            </select>
          </div>
          <button
            type="submit"
            className="rounded-md bg-slate-900 px-4 py-2 text-sm font-medium text-white hover:bg-slate-800"
          >
            Mark Attendance
          </button>
        </form>
      )}

      <div className="grid grid-cols-2 gap-2 sm:grid-cols-4 md:grid-cols-7">
        {daysList.map((d) => (
          <div
            key={d.iso}
            className={`rounded-lg border p-3 text-xs ${
              d.status
                ? STATUS_STYLE[d.status]
                : d.holiday
                  ? 'border-indigo-200 bg-indigo-50 text-indigo-800'
                  : d.isWeekend
                    ? 'border-slate-200 bg-slate-100 text-slate-400'
                    : 'border-slate-200 bg-white text-slate-600'
            }`}
          >
            <div className="flex items-center justify-between font-semibold">
              <span>{d.dayNum}</span>
              <span className="text-[10px] opacity-75">{d.iso}</span>
            </div>
            <div className="mt-2 font-medium">
              {d.status
                ? STATUS_LABEL[d.status]
                : d.holiday
                  ? d.holiday
                  : d.isWeekend
                    ? 'Weekend'
                    : 'Unmarked'}
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}
