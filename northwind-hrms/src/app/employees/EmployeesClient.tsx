'use client';

import { useState } from 'react';
import type { AuthUser } from '@/server/auth/guards';
import type { EmployeeRow } from '@/server/services/employees';

export function EmployeesClient({
  currentUser,
  initialEmployees,
}: {
  currentUser: AuthUser;
  initialEmployees: EmployeeRow[];
}) {
  const [employees, setEmployees] = useState<EmployeeRow[]>(initialEmployees);
  const [query, setQuery] = useState('');
  const [message, setMessage] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);
  const [showAdd, setShowAdd] = useState(false);
  const [editing, setEditing] = useState<EmployeeRow | null>(null);

  const [form, setForm] = useState({
    employee_code: '',
    name: '',
    email: '',
    role: 'employee' as 'hr' | 'manager' | 'employee',
    department: 'Engineering',
    designation: 'Software Engineer',
    manager_id: '' as string,
    join_date: new Date().toISOString().slice(0, 10),
  });

  const managers = employees.filter(
    (e) => e.status === 'active' && (e.role === 'manager' || e.role === 'hr'),
  );

  async function refreshList(q = query) {
    const res = await fetch(`/api/employees?q=${encodeURIComponent(q)}`);
    if (res.ok) {
      const data = await res.json();
      setEmployees(data.employees);
    }
  }

  async function handleSearch(e: React.FormEvent) {
    e.preventDefault();
    await refreshList(query);
  }

  async function handleCreate(e: React.FormEvent) {
    e.preventDefault();
    setMessage(null);
    const res = await fetch('/api/employees', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        ...form,
        manager_id: form.manager_id ? Number(form.manager_id) : null,
      }),
    });
    const data = await res.json();
    if (!res.ok) {
      setMessage({ type: 'err', text: data.error || 'Failed to add employee.' });
      return;
    }
    setMessage({ type: 'ok', text: `Added ${data.employee.name}.` });
    setShowAdd(false);
    setForm({
      employee_code: '',
      name: '',
      email: '',
      role: 'employee',
      department: 'Engineering',
      designation: 'Software Engineer',
      manager_id: '',
      join_date: new Date().toISOString().slice(0, 10),
    });
    await refreshList();
  }

  async function handleUpdate(e: React.FormEvent) {
    e.preventDefault();
    if (!editing) return;
    setMessage(null);

    const payload =
      currentUser.role === 'hr'
        ? {
            name: editing.name,
            email: editing.email,
            role: editing.role,
            department: editing.department,
            designation: editing.designation,
            manager_id: editing.manager_id,
            status: editing.status,
          }
        : {
            name: editing.name,
            department: editing.department,
            designation: editing.designation,
          };

    const res = await fetch(`/api/employees/${editing.id}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    });
    const data = await res.json();
    if (!res.ok) {
      setMessage({ type: 'err', text: data.error || 'Failed to update employee.' });
      return;
    }
    setMessage({ type: 'ok', text: `Updated ${data.employee.name}.` });
    setEditing(null);
    await refreshList();
  }

  async function toggleStatus(emp: EmployeeRow) {
    setMessage(null);
    const nextStatus = emp.status === 'active' ? 'inactive' : 'active';
    const res = await fetch(`/api/employees/${emp.id}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ status: nextStatus }),
    });
    const data = await res.json();
    if (!res.ok) {
      setMessage({ type: 'err', text: data.error || 'Status update failed.' });
      return;
    }
    setMessage({
      type: 'ok',
      text: `${emp.name} is now ${nextStatus}.`,
    });
    await refreshList();
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">Employees</h1>
          <p className="text-sm text-slate-500">
            {currentUser.role === 'hr'
              ? 'Manage all Northwind Labs employees, managers, and active status.'
              : currentUser.role === 'manager'
                ? 'Viewing you and your direct reports.'
                : 'Viewing your own employee profile.'}
          </p>
        </div>
        {currentUser.role === 'hr' && (
          <button
            type="button"
            onClick={() => setShowAdd((s) => !s)}
            className="rounded-md bg-slate-900 px-4 py-2 text-sm font-medium text-white hover:bg-slate-800"
          >
            {showAdd ? 'Close' : '+ Add Employee'}
          </button>
        )}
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

      {showAdd && currentUser.role === 'hr' && (
        <form
          onSubmit={handleCreate}
          className="grid grid-cols-1 gap-4 rounded-xl border border-slate-200 bg-white p-5 sm:grid-cols-2 lg:grid-cols-4"
        >
          <input
            required
            placeholder="Code (e.g. EMP041)"
            value={form.employee_code}
            onChange={(e) => setForm({ ...form, employee_code: e.target.value })}
            className="rounded-md border border-slate-300 px-3 py-2 text-sm"
          />
          <input
            required
            placeholder="Full Name"
            value={form.name}
            onChange={(e) => setForm({ ...form, name: e.target.value })}
            className="rounded-md border border-slate-300 px-3 py-2 text-sm"
          />
          <input
            required
            type="email"
            placeholder="Email"
            value={form.email}
            onChange={(e) => setForm({ ...form, email: e.target.value })}
            className="rounded-md border border-slate-300 px-3 py-2 text-sm"
          />
          <select
            value={form.role}
            onChange={(e) =>
              setForm({ ...form, role: e.target.value as 'hr' | 'manager' | 'employee' })
            }
            className="rounded-md border border-slate-300 px-3 py-2 text-sm"
          >
            <option value="employee">Employee</option>
            <option value="manager">Manager</option>
            <option value="hr">HR Admin</option>
          </select>
          <input
            required
            placeholder="Department"
            value={form.department}
            onChange={(e) => setForm({ ...form, department: e.target.value })}
            className="rounded-md border border-slate-300 px-3 py-2 text-sm"
          />
          <input
            required
            placeholder="Designation"
            value={form.designation}
            onChange={(e) => setForm({ ...form, designation: e.target.value })}
            className="rounded-md border border-slate-300 px-3 py-2 text-sm"
          />
          <select
            value={form.manager_id}
            onChange={(e) => setForm({ ...form, manager_id: e.target.value })}
            className="rounded-md border border-slate-300 px-3 py-2 text-sm"
          >
            <option value="">No Manager</option>
            {managers.map((m) => (
              <option key={m.id} value={m.id}>
                {m.name} ({m.employee_code})
              </option>
            ))}
          </select>
          <input
            required
            type="date"
            value={form.join_date}
            onChange={(e) => setForm({ ...form, join_date: e.target.value })}
            className="rounded-md border border-slate-300 px-3 py-2 text-sm"
          />
          <div className="sm:col-span-2 lg:col-span-4 flex justify-end">
            <button
              type="submit"
              className="rounded-md bg-slate-900 px-4 py-2 text-sm font-medium text-white hover:bg-slate-800"
            >
              Create Employee
            </button>
          </div>
        </form>
      )}

      {editing && (
        <form
          onSubmit={handleUpdate}
          className="space-y-4 rounded-xl border border-slate-300 bg-white p-5"
        >
          <div className="flex items-center justify-between">
            <h2 className="font-semibold text-slate-900">
              Edit {editing.name} ({editing.employee_code})
            </h2>
            <button
              type="button"
              onClick={() => setEditing(null)}
              className="text-sm text-slate-500 hover:text-slate-800"
            >
              Cancel
            </button>
          </div>
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
            <input
              required
              value={editing.name}
              onChange={(e) => setEditing({ ...editing, name: e.target.value })}
              className="rounded-md border border-slate-300 px-3 py-2 text-sm"
              placeholder="Name"
            />
            <input
              required
              value={editing.department}
              onChange={(e) => setEditing({ ...editing, department: e.target.value })}
              className="rounded-md border border-slate-300 px-3 py-2 text-sm"
              placeholder="Department"
            />
            <input
              required
              value={editing.designation}
              onChange={(e) => setEditing({ ...editing, designation: e.target.value })}
              className="rounded-md border border-slate-300 px-3 py-2 text-sm"
              placeholder="Designation"
            />
            {currentUser.role === 'hr' && (
              <>
                <select
                  value={editing.role}
                  onChange={(e) =>
                    setEditing({
                      ...editing,
                      role: e.target.value as 'hr' | 'manager' | 'employee',
                    })
                  }
                  className="rounded-md border border-slate-300 px-3 py-2 text-sm"
                >
                  <option value="employee">Employee</option>
                  <option value="manager">Manager</option>
                  <option value="hr">HR Admin</option>
                </select>
                <select
                  value={editing.manager_id ?? ''}
                  onChange={(e) =>
                    setEditing({
                      ...editing,
                      manager_id: e.target.value ? Number(e.target.value) : null,
                    })
                  }
                  className="rounded-md border border-slate-300 px-3 py-2 text-sm"
                >
                  <option value="">No Manager</option>
                  {managers
                    .filter((m) => m.id !== editing.id)
                    .map((m) => (
                      <option key={m.id} value={m.id}>
                        {m.name}
                      </option>
                    ))}
                </select>
              </>
            )}
          </div>
          <button
            type="submit"
            className="rounded-md bg-slate-900 px-4 py-2 text-sm font-medium text-white hover:bg-slate-800"
          >
            Save Changes
          </button>
        </form>
      )}

      <form onSubmit={handleSearch} className="flex gap-2">
        <input
          type="text"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder="Search by name, email, code, or department..."
          className="w-full max-w-md rounded-md border border-slate-300 bg-white px-3 py-2 text-sm"
        />
        <button
          type="submit"
          className="rounded-md border border-slate-300 bg-white px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50"
        >
          Search
        </button>
      </form>

      <div className="overflow-x-auto rounded-xl border border-slate-200 bg-white">
        <table className="w-full text-left text-sm">
          <thead className="border-b border-slate-200 bg-slate-50 text-xs uppercase text-slate-500">
            <tr>
              <th className="px-4 py-3">Code</th>
              <th className="px-4 py-3">Name</th>
              <th className="px-4 py-3">Role</th>
              <th className="px-4 py-3">Department</th>
              <th className="px-4 py-3">Manager</th>
              <th className="px-4 py-3">Joined</th>
              <th className="px-4 py-3">Status</th>
              <th className="px-4 py-3 text-right">Actions</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {employees.map((emp) => (
              <tr key={emp.id} className={emp.status === 'inactive' ? 'bg-slate-50/60 text-slate-400' : ''}>
                <td className="px-4 py-3 font-mono text-xs">{emp.employee_code}</td>
                <td className="px-4 py-3">
                  <div className="font-medium text-slate-900">{emp.name}</div>
                  <div className="text-xs text-slate-500">{emp.email}</div>
                </td>
                <td className="px-4 py-3 uppercase text-xs font-semibold">{emp.role}</td>
                <td className="px-4 py-3">
                  <div>{emp.department}</div>
                  <div className="text-xs text-slate-500">{emp.designation}</div>
                </td>
                <td className="px-4 py-3 text-xs">{emp.manager_name ?? '—'}</td>
                <td className="px-4 py-3 text-xs">{emp.join_date}</td>
                <td className="px-4 py-3">
                  <span
                    className={`inline-block rounded-full px-2 py-0.5 text-xs font-medium ${
                      emp.status === 'active'
                        ? 'bg-emerald-100 text-emerald-700'
                        : 'bg-slate-200 text-slate-600'
                    }`}
                  >
                    {emp.status}
                  </span>
                </td>
                <td className="px-4 py-3 text-right space-x-2">
                  {(currentUser.role === 'hr' || currentUser.id === emp.id) && (
                    <button
                      type="button"
                      onClick={() => setEditing(emp)}
                      className="text-xs font-medium text-slate-700 hover:underline"
                    >
                      Edit
                    </button>
                  )}
                  {currentUser.role === 'hr' && emp.id !== currentUser.id && (
                    <button
                      type="button"
                      onClick={() => toggleStatus(emp)}
                      className="text-xs font-medium text-red-600 hover:underline"
                    >
                      {emp.status === 'active' ? 'Deactivate' : 'Reactivate'}
                    </button>
                  )}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
