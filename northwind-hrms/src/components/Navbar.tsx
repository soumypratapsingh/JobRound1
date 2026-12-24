'use client';

import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';

export interface NavUser {
  id: number;
  name: string;
  email: string;
  role: 'hr' | 'manager' | 'employee';
}

const ROLE_LABELS: Record<NavUser['role'], string> = {
  hr: 'HR Admin',
  manager: 'Manager',
  employee: 'Employee',
};

export function Navbar({ user }: { user: NavUser }) {
  const pathname = usePathname();
  const router = useRouter();

  const links = [
    { href: '/dashboard', label: 'Dashboard' },
    { href: '/employees', label: 'Employees' },
    { href: '/attendance', label: 'Attendance' },
    { href: '/leave', label: 'Leave' },
    { href: '/ai/policy', label: 'Policy Assistant' },
    ...(user.role === 'hr'
      ? [{ href: '/ai/screening', label: 'Resume Screening' }]
      : []),
  ];

  async function handleLogout() {
    await fetch('/api/auth/logout', { method: 'POST' });
    router.push('/login');
    router.refresh();
  }

  return (
    <header className="border-b border-slate-200 bg-white">
      <div className="mx-auto flex max-w-6xl items-center justify-between px-4 py-3">
        <div className="flex items-center gap-6">
          <Link href="/dashboard" className="text-base font-bold text-slate-900">
            Northwind HRMS
          </Link>
          <nav className="flex flex-wrap items-center gap-1 text-sm">
            {links.map((item) => {
              const active = pathname.startsWith(item.href);
              return (
                <Link
                  key={item.href}
                  href={item.href}
                  className={`rounded-md px-3 py-1.5 font-medium transition ${
                    active
                      ? 'bg-slate-900 text-white'
                      : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900'
                  }`}
                >
                  {item.label}
                </Link>
              );
            })}
          </nav>
        </div>
        <div className="flex items-center gap-3 text-sm">
          <div className="text-right">
            <div className="font-medium text-slate-900">{user.name}</div>
            <div className="text-xs text-slate-500">{ROLE_LABELS[user.role]}</div>
          </div>
          <button
            type="button"
            onClick={handleLogout}
            className="rounded-md border border-slate-300 px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50"
          >
            Sign out
          </button>
        </div>
      </div>
    </header>
  );
}
