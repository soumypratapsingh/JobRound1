import { describe, expect, it } from 'vitest';
import {
  availableBalance,
  hasOverlap,
  proRatedCredits,
  validateApplication,
  workingDays,
  type ExistingLeave,
} from '@/server/rules/leave';

describe('Section 3 Leave Rules', () => {
  const holidays2026 = new Set([
    '2026-07-03', // Friday holiday
    '2026-12-25', // Friday Christmas
  ]);

  it('1. excludes weekends and supplied holidays when counting leave days', () => {
    // Thu Jul 2 -> Mon Jul 6: Thu(1), Fri Jul 3(holiday=0), Sat(0), Sun(0), Mon(1) = 2 days
    const days = workingDays('2026-07-02', '2026-07-06', holidays2026);
    expect(days).toBe(2);
  });

  it('2. rejects overlapping pending or approved requests, but ignores rejected/cancelled', () => {
    const existing: ExistingLeave[] = [
      { startDate: '2026-08-10', endDate: '2026-08-12', status: 'pending', days: 3, type: 'casual' },
      { startDate: '2026-09-01', endDate: '2026-09-02', status: 'approved', days: 2, type: 'sick' },
      { startDate: '2026-10-05', endDate: '2026-10-06', status: 'rejected', days: 2, type: 'casual' },
      { startDate: '2026-10-12', endDate: '2026-10-13', status: 'cancelled', days: 2, type: 'casual' },
    ];

    expect(hasOverlap({ startDate: '2026-08-12', endDate: '2026-08-14' }, existing)).toBe(true);
    expect(hasOverlap({ startDate: '2026-09-02', endDate: '2026-09-02' }, existing)).toBe(true);
    expect(hasOverlap({ startDate: '2026-10-05', endDate: '2026-10-06' }, existing)).toBe(false);
    expect(hasOverlap({ startDate: '2026-10-12', endDate: '2026-10-13' }, existing)).toBe(false);
  });

  it('3. reserves balance for pending requests', () => {
    // 12 credits, 2 approved, 3 pending -> 7 available
    expect(availableBalance(12, 2, 3)).toBe(7);

    const res = validateApplication({
      startDate: '2026-11-02',
      endDate: '2026-11-11', // 8 working days
      type: 'casual',
      holidays: holidays2026,
      existingRequests: [],
      availableBalanceForType: availableBalance(12, 2, 3), // 7
    });
    expect(res.ok).toBe(false);
  });

  it('4. rejects requests exceeding available balance with a clear error message', () => {
    const res = validateApplication({
      startDate: '2026-11-02',
      endDate: '2026-11-06', // 5 working days
      type: 'casual',
      holidays: holidays2026,
      existingRequests: [],
      availableBalanceForType: 3,
    });
    expect(res.ok).toBe(false);
    if (!res.ok) {
      expect(res.error).toContain('Insufficient casual leave balance');
      expect(res.error).toContain('requested 5');
      expect(res.error).toContain('3 available');
    }
  });

  it('5. pro-rates casual and sick leave for mid-year joiners', () => {
    // Joined 1 Jul 2026 -> 6 remaining months (Jul-Dec)
    expect(proRatedCredits('2026-07-01', 2026, 'casual')).toBe(6);
    expect(proRatedCredits('2026-07-01', 2026, 'sick')).toBe(4);
    // Joined 20 Jul 2026 (after 15th) -> 5 remaining months (Aug-Dec)
    expect(proRatedCredits('2026-07-20', 2026, 'casual')).toBe(5);
  });

  it('6. returns days when a pending request is cancelled', () => {
    const credits = 12;
    const beforeCancel = availableBalance(credits, 0, 4);
    expect(beforeCancel).toBe(8);

    // After cancellation, pending days drop from 4 to 0
    const afterCancel = availableBalance(credits, 0, 0);
    expect(afterCancel).toBe(12);
  });

  it('7. returns days when a pending request is rejected', () => {
    const credits = 8;
    const whilePending = availableBalance(credits, 2, 3);
    expect(whilePending).toBe(3);

    // Rejected -> pending drops to 0, approved stays 2
    const afterReject = availableBalance(credits, 2, 0);
    expect(afterReject).toBe(6);
  });

  it('8. credits 8 sick leave days on 1 Jan for full-year employees and 12 CL (1/month, no carry-forward)', () => {
    expect(proRatedCredits('2024-02-01', 2026, 'sick')).toBe(8);
    expect(proRatedCredits('2026-01-01', 2026, 'sick')).toBe(8);
    expect(proRatedCredits('2024-02-01', 2026, 'casual')).toBe(12);
    // Accrual up to March (month 3) = 3 days
    expect(proRatedCredits('2024-02-01', 2026, 'casual', 3)).toBe(3);
  });

  it('9. rejects leave applications with 0 working days (weekend/holiday only)', () => {
    const res = validateApplication({
      startDate: '2026-07-03', // Friday holiday
      endDate: '2026-07-05',   // Sunday
      type: 'casual',
      holidays: holidays2026,
      existingRequests: [],
      availableBalanceForType: 12,
    });
    expect(res.ok).toBe(false);
    if (!res.ok) {
      expect(res.error).toContain('0 working days');
    }
  });
});
