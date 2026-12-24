export type LeaveType = 'casual' | 'sick';
export type LeaveStatus = 'pending' | 'approved' | 'rejected' | 'cancelled';

export interface DateRange {
  startDate: string; // YYYY-MM-DD
  endDate: string;   // YYYY-MM-DD
}

export interface ExistingLeave extends DateRange {
  id?: number;
  status: LeaveStatus;
  days: number;
  type: LeaveType;
}

export interface ValidateApplicationInput {
  startDate: string;
  endDate: string;
  type: LeaveType;
  holidays: Set<string>;
  existingRequests: ExistingLeave[];
  availableBalanceForType: number;
  weekendDays?: number[]; // 0=Sun, 6=Sat
}

export type ValidationResult =
  | { ok: true; days: number }
  | { ok: false; error: string };

const ISO_DATE_RE = /^\d{4}-\d{2}-\d{2}$/;

/**
 * Parse YYYY-MM-DD as a UTC midnight Date so timezone offsets never shift calendar days.
 */
export function parseIsoDate(dateStr: string): Date {
  if (!ISO_DATE_RE.test(dateStr)) {
    throw new Error(`Invalid date format "${dateStr}". Expected YYYY-MM-DD.`);
  }
  const [y, m, d] = dateStr.split('-').map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d));
  if (
    dt.getUTCFullYear() !== y ||
    dt.getUTCMonth() !== m - 1 ||
    dt.getUTCDate() !== d
  ) {
    throw new Error(`Invalid calendar date "${dateStr}".`);
  }
  return dt;
}

export function formatIsoDate(date: Date): string {
  const y = date.getUTCFullYear();
  const m = String(date.getUTCMonth() + 1).padStart(2, '0');
  const d = String(date.getUTCDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

/**
 * Count chargeable working days between startDate and endDate inclusive,
 * excluding weekends (default Sat=6, Sun=0) and company holidays.
 */
export function workingDays(
  startDate: string,
  endDate: string,
  holidays: Set<string>,
  weekendDays: number[] = [0, 6],
): number {
  const start = parseIsoDate(startDate);
  const end = parseIsoDate(endDate);
  if (end < start) {
    return 0;
  }

  const weekendSet = new Set(weekendDays);
  let count = 0;
  const cursor = new Date(start.getTime());

  while (cursor <= end) {
    const dayOfWeek = cursor.getUTCDay();
    const iso = formatIsoDate(cursor);
    if (!weekendSet.has(dayOfWeek) && !holidays.has(iso)) {
      count += 1;
    }
    cursor.setUTCDate(cursor.getUTCDate() + 1);
  }

  return count;
}

/**
 * Returns true if candidate overlaps any existing pending or approved leave request.
 * Rejected and cancelled requests do NOT block new applications.
 */
export function hasOverlap(
  candidate: DateRange,
  existing: Array<DateRange & { status: LeaveStatus }>,
): boolean {
  const cStart = parseIsoDate(candidate.startDate);
  const cEnd = parseIsoDate(candidate.endDate);

  for (const req of existing) {
    if (req.status !== 'pending' && req.status !== 'approved') {
      continue;
    }
    const eStart = parseIsoDate(req.startDate);
    const eEnd = parseIsoDate(req.endDate);
    if (cStart <= eEnd && cEnd >= eStart) {
      return true;
    }
  }
  return false;
}

/**
 * Pending requests reserve balance; rejected/cancelled requests are excluded so days return.
 */
export function availableBalance(
  credits: number,
  approvedDays: number,
  pendingDays: number,
): number {
  return Math.max(0, Number((credits - approvedDays - pendingDays).toFixed(2)));
}

/**
 * Compute annual leave credits for a given year, pro-rating mid-year joiners.
 * - Casual Leave: 12 days/year (1/month), no carry-forward.
 *   If joined in `year`, counts remaining months from joining month (inclusive if day <= 15, else next month).
 *   Optionally pass `asOfMonth` (1-12) to compute accrued CL up to that month.
 * - Sick Leave: 8 days/year, credited on 1 Jan; mid-year joiners get pro-rated (rounded to nearest integer).
 */
export function proRatedCredits(
  joinDateStr: string,
  year: number,
  type: LeaveType,
  asOfMonth?: number,
): number {
  const join = parseIsoDate(joinDateStr);
  const joinYear = join.getUTCFullYear();
  const joinMonth = join.getUTCMonth() + 1; // 1..12
  const joinDay = join.getUTCDate();

  if (joinYear > year) {
    return 0;
  }

  let effectiveStartMonth = 1;
  if (joinYear === year) {
    effectiveStartMonth = joinDay <= 15 ? joinMonth : joinMonth + 1;
  }

  if (effectiveStartMonth > 12) {
    return 0;
  }

  if (type === 'sick') {
    if (joinYear < year || (joinYear === year && joinMonth === 1 && joinDay === 1)) {
      return 8;
    }
    const remainingMonths = 12 - effectiveStartMonth + 1;
    return Math.round((8 * remainingMonths) / 12);
  }

  // Casual leave: 1 per month, no carry-forward
  const endMonth = asOfMonth !== undefined ? Math.min(12, Math.max(1, asOfMonth)) : 12;
  if (endMonth < effectiveStartMonth) {
    return 0;
  }
  return endMonth - effectiveStartMonth + 1;
}

/**
 * Full deterministic validation of a leave application.
 */
export function validateApplication(input: ValidateApplicationInput): ValidationResult {
  let start: Date;
  let end: Date;
  try {
    start = parseIsoDate(input.startDate);
    end = parseIsoDate(input.endDate);
  } catch (err) {
    return { ok: false, error: err instanceof Error ? err.message : 'Invalid dates.' };
  }

  if (end < start) {
    return { ok: false, error: 'End date cannot be earlier than start date.' };
  }

  const days = workingDays(
    input.startDate,
    input.endDate,
    input.holidays,
    input.weekendDays,
  );

  if (days <= 0) {
    return {
      ok: false,
      error: 'Selected range contains 0 working days (only weekends or holidays).',
    };
  }

  if (hasOverlap({ startDate: input.startDate, endDate: input.endDate }, input.existingRequests)) {
    return {
      ok: false,
      error: 'Leave request overlaps with an existing pending or approved request.',
    };
  }

  if (days > input.availableBalanceForType) {
    return {
      ok: false,
      error: `Insufficient ${input.type} leave balance: requested ${days} day(s), ${input.availableBalanceForType} available.`,
    };
  }

  return { ok: true, days };
}
