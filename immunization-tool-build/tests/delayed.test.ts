import { describe, expect, it } from 'vitest';
import type { DoseRecord } from '@/lib/api/schemas';
import { delayLength, recommendedDate } from '@/lib/delayed';

describe('delayed vaccines (2b)', () => {
  it('recommends a dose from the birth date (DTaP dose 3 at 6 months)', () => {
    expect(recommendedDate('dtap', 3, '2026-05-01', [])).toEqual({ iso: '2026-11-01', fromBirth: true });
  });

  it('gives no recommended date for an unknown dose', () => {
    expect(recommendedDate('nope', 1, '2026-05-01', [])).toBeUndefined();
  });

  it('measures a delay in months, else weeks, else days', () => {
    expect(delayLength('2026-03-01', '2026-09-04')).toEqual({ unit: 'months', count: 6 });
    expect(delayLength('2026-03-01', '2026-03-22')).toEqual({ unit: 'weeks', count: 3 });
    expect(delayLength('2026-03-01', '2026-03-05')).toEqual({ unit: 'days', count: 4 });
    expect(delayLength('2026-03-01', '2026-03-01')).toBeUndefined();
    expect(delayLength('2026-03-01', '2026-02-01')).toBeUndefined();
  });

  it("falls back to when the schedule recommends the previous dose (HPV 2: 6 months after HPV 1's 9 years)", () => {
    expect(recommendedDate('hpv', 2, '2026-05-01', [])).toEqual({ iso: '2035-11-01', fromBirth: true });
  });

  it('uses the previous dose for doses timed after it, when that one was given', () => {
    const doses = [{ vaccineId: 'hpv', doseNumber: 1, status: 'received', dateGiven: '2026-01-10' }] as DoseRecord[];
    const r = recommendedDate('hpv', 2, '2014-09-24', doses);
    expect(r?.fromBirth).toBe(false);
    expect(r!.iso > '2026-01-10').toBe(true);
  });
});
