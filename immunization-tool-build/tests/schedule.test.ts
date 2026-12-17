// Schedule engine (SPEC.md §7): one describe block per rule, then the four
// sample children (§5b) as end-to-end expectations.
import { describe, expect, it } from 'vitest';
import type { CustomVaccineEntry, DoseRecord, DoseStatus, Exemption } from '@/lib/api/schemas';
import { schedule } from '@/lib/data';
import { addAge, addDays } from '@/lib/dates';
import {
  appointmentTypesFor,
  blockingIssues,
  canBeNotNeeded,
  checkDoseDate,
  computeChildSchedule,
  dosesDueAt,
  type ChildSchedule,
  type ScheduleInput,
  vaccinesForAppointment,
} from '@/lib/schedule';
import { seedDb } from '@/mocks/db';

const stamp = '2026-01-01T00:00:00.000Z';
let n = 0;
function dose(vaccineId: string, doseNumber: number, status: DoseStatus, extra: Partial<DoseRecord> = {}): DoseRecord {
  return { id: `d${n++}`, childId: 'c', vaccineId, doseNumber, status, source: 'manual', createdAt: stamp, updatedAt: stamp, ...extra };
}
const got = (vaccineId: string, doseNumber: number, dateGiven: string) => dose(vaccineId, doseNumber, 'received', { dateGiven });

/** trackedFrom: when the child was added (defaults to today: a late add with no assumed history). */
function run(args: { dob: string; today: string; doses?: DoseRecord[]; exemptions?: Exemption[]; trackedFrom?: string }): ChildSchedule {
  const input: ScheduleInput = {
    child: { dateOfBirth: args.dob, createdAt: `${args.trackedFrom ?? args.today}T00:00:00.000Z` },
    doses: args.doses ?? [],
    exemptions: args.exemptions ?? [],
    schedule,
    today: args.today,
  };
  return computeChildSchedule(input);
}
const stateOf = (r: ChildSchedule, vaccineId: string, doseNumber: number) =>
  r.series.find((s) => s.vaccineId === vaccineId)!.doses.find((d) => d.doseNumber === doseNumber)!;

describe('rule 1: age ranges are not deadlines until they end', () => {
  // HepB dose 3: "6–18 months", overdue from 19 months (data: overdueFrom).
  const dob = '2025-01-15';
  const history = [got('hepb', 1, dob), got('hepb', 2, '2025-02-15')];
  const firstDay = addAge(dob, { value: 6, unit: 'months' }); // 2025-07-15
  const overdueDay = addAge(dob, { value: 19, unit: 'months' }); // 2026-08-15
  const lastDay = addDays(overdueDay, -1);
  const at = (today: string) => run({ dob, today, doses: history });

  it('is upcoming the day before the range opens', () => {
    expect(stateOf(at(addDays(firstDay, -1)), 'hepb', 3).state).toBe('upcoming');
  });

  it('is due now on the first day of the range', () => {
    expect(stateOf(at(firstDay), 'hepb', 3).state).toBe('dueNow');
  });

  it('is still due now, not overdue, on the last day of the range', () => {
    const r = at(lastDay);
    expect(stateOf(r, 'hepb', 3)).toMatchObject({ state: 'dueNow', windowStart: firstDay, windowEnd: lastDay, overdueDate: overdueDay });
    // The overall status can't be overdue because of a range that's still open,
    // and the catch-up path leaves it out.
    expect(r.status).not.toBe('overdue');
    expect(r.catchUp.find((c) => c.vaccineId === 'hepb')).toBeUndefined();
  });

  it('is overdue once the range has fully ended, and joins the catch-up path', () => {
    const r = at(overdueDay);
    expect(stateOf(r, 'hepb', 3).state).toBe('overdue');
    expect(r.status).toBe('overdue');
    expect(r.catchUp).toContainEqual({ vaccineId: 'hepb', doseNumber: 3, earliestDate: overdueDay });
  });
});

describe('rule 2: missing history is not missed', () => {
  const dob = '2021-10-14';
  const today = '2026-11-23'; // 5 years and ~1 month; added today with no records

  it('shows earlier doses as not entered and recommends from now on', () => {
    const r = run({ dob, today });
    expect(stateOf(r, 'hepb', 1).state).toBe('notEntered');
    expect(stateOf(r, 'dtap', 4).state).toBe('notEntered');
    expect(stateOf(r, 'mmr', 1).state).toBe('notEntered');
    for (const [v, d] of [
      ['dtap', 5],
      ['ipv', 4],
      ['mmr', 2],
      ['varicella', 2],
    ] as const) {
      expect(stateOf(r, v, d).state).toBe('dueNow');
    }
    expect(r.counts.overdue).toBe(0);
    expect(r.status).toBe('dueSoon');
  });

  it('does count a dose overdue if its window opened after the child was added', () => {
    // Tracked since birth, nothing recorded: the birth dose is missed.
    const r = run({ dob: '2026-06-01', today: '2026-08-01', trackedFrom: '2026-06-01' });
    expect(stateOf(r, 'hepb', 1).state).toBe('overdue');
  });

  it('does not treat a "not sure" or postponed entry as history', () => {
    const r = run({ dob, today, doses: [dose('dtap', 5, 'notSure')] });
    expect(stateOf(r, 'dtap', 5).state).toBe('needsInfo');
    for (const d of [1, 2, 3, 4]) expect(stateOf(r, 'dtap', d).state).toBe('notEntered');
    expect(r.status).toBe('needsInfo');
  });

  it('does count a dose overdue when the caregiver entered history for that vaccine', () => {
    const r = run({ dob, today, doses: [got('mmr', 1, '2022-10-20')] });
    expect(stateOf(r, 'mmr', 2).state).toBe('dueNow');
    expect(stateOf(r, 'hepb', 1).state).toBe('notEntered');
    const ava = run({ dob: '2025-03-20', today: '2026-11-23', doses: [got('hib', 1, '2025-05-20'), got('hib', 2, '2025-07-20'), got('hib', 3, '2025-09-20')] });
    expect(stateOf(ava, 'hib', 4).state).toBe('overdue');
  });
});

describe('rule 3: received dates are checked', () => {
  const dob = '2026-01-10';
  const today = '2026-11-23';
  const data = (v: string, d: number) => schedule.series.find((s) => s.vaccineId === v)!.doses.find((x) => x.dose === d)!;

  it('rejects a month before the birth month or after this month (given dates are month and year)', () => {
    expect(checkDoseDate({ dateGiven: '2025-12-01', dob, today, dose: data('hepb', 1) })).toContain('beforeBirth');
    expect(checkDoseDate({ dateGiven: '2026-12-01', dob, today, dose: data('hepb', 1) })).toContain('inFuture');
    expect(checkDoseDate({ dateGiven: '2026-01-01', dob, today, dose: data('hepb', 1) })).toEqual([]);
    expect(blockingIssues.has('beforeBirth') && blockingIssues.has('inFuture')).toBe(true);
  });

  it('flags a month that is wholly before the minimum age', () => {
    // Rotavirus dose 1: minimum age 6 weeks (Feb 21). January is too early; February could be fine.
    expect(checkDoseDate({ dateGiven: '2026-01-01', dob, today, dose: data('rotavirus', 1) })).toEqual(['beforeMinimumAge']);
    expect(checkDoseDate({ dateGiven: '2026-02-01', dob, today, dose: data('rotavirus', 1) })).toEqual([]);
  });

  it('flags a dose whose month is wholly too soon after the previous one', () => {
    // HepA dose 2: at least 6 months after dose 1 (March 2026), so from September.
    const older = '2024-01-10';
    const prev = '2026-03-01';
    expect(checkDoseDate({ dateGiven: '2026-06-01', dob: older, today, dose: data('hepa', 2), previousDate: prev })).toEqual(['intervalTooShort']);
    expect(checkDoseDate({ dateGiven: '2026-09-01', dob: older, today, dose: data('hepa', 2), previousDate: prev })).toEqual([]);
    // DTaP 2 (4 weeks): the same or next month can't be proven too close, so no flag.
    expect(checkDoseDate({ dateGiven: '2026-03-01', dob, today, dose: data('dtap', 2), previousDate: prev })).toEqual([]);
    expect(blockingIssues.has('intervalTooShort')).toBe(false);
  });

  it('flags a first rotavirus dose after its maximum age', () => {
    expect(checkDoseDate({ dateGiven: addAge(dob, { value: 16, unit: 'weeks' }), dob, today, dose: data('rotavirus', 1) })).toContain('afterMaximumAge');
  });

  it('reports problem doses in the schedule', () => {
    const r = run({ dob: '2024-01-10', today, doses: [got('hepa', 1, '2026-03-01'), got('hepa', 2, '2026-06-01')] });
    expect(stateOf(r, 'hepa', 2)).toMatchObject({ state: 'received', issues: ['intervalTooShort'] });
    expect(r.invalidDoses.map((d) => [d.vaccineId, d.doseNumber])).toEqual([['hepa', 2]]);
  });
});

describe('rule 4: postponed shifts the following doses', () => {
  const dob = '2026-01-01';
  const doses = [got('dtap', 1, '2026-03-01'), dose('dtap', 2, 'postponed', { postponedUntil: '2026-06-20' })];

  it('keeps the postponed dose with its target date', () => {
    const r = run({ dob, today: '2026-06-01', doses });
    expect(stateOf(r, 'dtap', 2)).toMatchObject({ state: 'postponed', plannedDate: '2026-06-20' });
    expect(r.counts.overdue).toBe(0);
  });

  it('moves the next dose to the minimum interval after the new target', () => {
    // DTaP 3 is normally due at 6 months (Jul 1); 4 weeks after Jun 20 is Jul 18.
    const r = run({ dob, today: '2026-07-10', doses });
    expect(stateOf(r, 'dtap', 3)).toMatchObject({ state: 'upcoming', windowStart: '2026-07-18' });
  });

  it("doesn't make the shifted dose overdue on its old date", () => {
    // Normally overdue from 7 months (Aug 1); shifted, it gets a month from Jul 18.
    const r = run({ dob, today: '2026-08-05', doses });
    expect(stateOf(r, 'dtap', 3)).toMatchObject({ state: 'dueNow', overdueDate: '2026-08-18' });
  });

  describe('a delay carries through the rest of the series', () => {
    // Maya's case: HepB 3 delayed first, then HepB 1 delayed to a later date.
    const hepb = [dose('hepb', 1, 'postponed', { postponedUntil: '2027-02-10' }), dose('hepb', 3, 'postponed', { postponedUntil: '2027-02-13' })];
    const r = run({ dob: '2026-05-25', today: '2026-11-30', doses: hepb });

    it('moves the dose after the delayed one (4 weeks after Feb 10 is Mar 10) and marks it as moved by a delay', () => {
      expect(stateOf(r, 'hepb', 2)).toMatchObject({ state: 'upcoming', windowStart: '2027-03-10', delayedByEarlier: true });
    });

    it('keeps where each delayed dose sits on the regular schedule (scheduledStart), for the Timeline', () => {
      // HepB 2: 1 month; HepB 3: 6 months (from the May 25 birth date), not their new dates.
      expect(stateOf(r, 'hepb', 2).scheduledStart).toBe('2026-06-25');
      expect(stateOf(r, 'hepb', 3).scheduledStart).toBe('2026-11-25');
    });

    it('moves a later Delayed dose by the latest rule: HepB 3 is 16 weeks after dose 1 (Jun 2), later than 8 weeks after dose 2 (May 5)', () => {
      expect(stateOf(r, 'hepb', 3)).toMatchObject({ state: 'postponed', plannedDate: '2027-06-02' });
    });

    it('keeps a later Delayed date that already leaves enough time', () => {
      const later = [hepb[0], dose('hepb', 3, 'postponed', { postponedUntil: '2027-07-01' })];
      const r2 = run({ dob: '2026-05-25', today: '2026-11-30', doses: later });
      expect(stateOf(r2, 'hepb', 3)).toMatchObject({ state: 'postponed', plannedDate: '2027-07-01' });
    });

    it('applies the spacing from dose 1 to an upcoming dose too (HepB 3 with nothing recorded)', () => {
      const r3 = run({ dob: '2026-05-25', today: '2026-11-30', doses: [hepb[0]] });
      expect(stateOf(r3, 'hepb', 3)).toMatchObject({ state: 'upcoming', windowStart: '2027-06-02', delayedByEarlier: true });
    });

    it("doesn't call a dose delayed when a late given dose moved it", () => {
      const late = run({ dob: '2026-01-01', today: '2026-06-01', doses: [got('hepb', 1, '2026-01-01'), got('hepb', 2, '2026-05-20')] });
      expect(stateOf(late, 'hepb', 3).delayedByEarlier).toBeUndefined();
    });

    it('times a dose set from the previous dose (HPV 2) from the Delayed date of dose 1, and marks it delayed', () => {
      const hpv = run({ dob: '2026-05-25', today: '2026-11-30', doses: [dose('hpv', 1, 'postponed', { postponedUntil: '2036-06-01' })] });
      // HPV 2: 6–12 months after dose 1.
      expect(stateOf(hpv, 'hpv', 2)).toMatchObject({ state: 'upcoming', windowStart: '2036-12-01', delayedByEarlier: true });
    });

    it('never moves a dose before its minimum age (DTaP 4: 12 months)', () => {
      // DTaP 3 given early-ish; 6 months after it would be before 12 months of age.
      const early = run({
        dob: '2026-01-01',
        today: '2026-08-01',
        doses: [got('dtap', 1, '2026-03-01'), got('dtap', 2, '2026-05-01'), dose('dtap', 3, 'postponed', { postponedUntil: '2026-06-15' })],
      });
      const d4 = stateOf(early, 'dtap', 4);
      expect(d4.windowStart! >= '2027-01-01').toBe(true);
    });
  });
});

describe('rule 5: exemptions apply from a dose onward', () => {
  const dob = '2025-01-01';
  const today = '2026-11-23';
  const history = [got('dtap', 1, '2025-03-01')];
  const exemption: Exemption = { id: 'e', childId: 'c', vaccineId: 'dtap', fromDoseNumber: 2, createdAt: stamp, updatedAt: stamp };

  it('marks that dose and the rest of the series exempt, and none overdue', () => {
    const without = run({ dob, today, doses: history });
    expect(stateOf(without, 'dtap', 2).state).toBe('overdue');

    const r = run({ dob, today, doses: history, exemptions: [exemption] });
    expect(stateOf(r, 'dtap', 1).state).toBe('received');
    for (const d of [2, 3, 4, 5]) expect(stateOf(r, 'dtap', d).state).toBe('exempt');
    expect(r.counts.overdue).toBe(0);
    expect(r.catchUp.find((c) => c.vaccineId === 'dtap')).toBeUndefined();
  });

  it('also honors a single dose recorded as an exemption', () => {
    const r = run({ dob, today, doses: [...history, dose('dtap', 2, 'exemption')] });
    expect(stateOf(r, 'dtap', 2).state).toBe('exempt');
  });
});

describe('rule 6: not sure counts toward needs info, not overdue', () => {
  it('shows needs info even after the window has ended', () => {
    const r = run({ dob: '2014-09-24', today: '2026-11-23', doses: [got('mmr', 1, '2015-09-24'), dose('mmr', 2, 'notSure')] });
    expect(stateOf(r, 'mmr', 2).state).toBe('needsInfo');
    expect(r.counts).toMatchObject({ needsInfo: 1, overdue: 0 });
    expect(r.status).toBe('needsInfo');
    // Home's card chip leaves needs info out: it's timing only.
    expect(['onTrack', 'dueSoon']).toContain(r.timingStatus);
  });

  it('ranks overdue above needs info', () => {
    const r = run({
      dob: '2025-03-20',
      today: '2026-11-23',
      doses: [got('hib', 1, '2025-05-20'), got('hib', 2, '2025-07-20'), got('hib', 3, '2025-09-20'), dose('mmr', 1, 'notSure')],
    });
    expect(r.status).toBe('overdue');
  });
});

describe('rule 7: past catch-up age is no longer recommended, never overdue', () => {
  it('stops Hib after 59 months', () => {
    const doses = [got('hib', 1, '2020-03-01'), got('hib', 2, '2020-05-01')];
    const at59 = run({ dob: '2020-01-01', today: '2024-12-31', doses });
    expect(stateOf(at59, 'hib', 3).state).toBe('overdue');
    const at60 = run({ dob: '2020-01-01', today: '2025-01-01', doses });
    expect(stateOf(at60, 'hib', 3).state).toBe('noLongerRecommended');
    expect(at60.counts.overdue).toBe(0);
  });

  it('stops rotavirus after 8 months, and never starts it after 15 weeks', () => {
    const r = run({ dob: '2026-01-01', today: '2026-09-15', doses: [got('rotavirus', 1, '2026-03-01')] });
    expect(stateOf(r, 'rotavirus', 2).state).toBe('noLongerRecommended');
    expect(stateOf(r, 'rotavirus', 2).ageLimit).toBe('remaining'); // started: past the limit for the doses left
    const late = run({ dob: '2026-01-01', today: '2026-05-01', trackedFrom: '2026-01-01' });
    expect(stateOf(late, 'rotavirus', 1).state).toBe('noLongerRecommended');
    expect(stateOf(late, 'rotavirus', 1).ageLimit).toBe('start'); // never started: past the limit for starting
  });
});

describe('Td/Tdap catch-up from 7 years (Table 2’s Td/Tdap row, catchUpFor on the Tdap series)', () => {
  const tdap = (r: ChildSchedule) => r.series.find((s) => s.vaccineId === 'tdap')!.doses;

  it('first DTaP before the 1st birthday: 4 doses in all; the missing DTaP doses are now Td or Tdap, on the Tdap series', () => {
    const r = run({ dob: '2019-01-01', today: '2026-11-23', doses: [got('dtap', 1, '2019-03-01')] });
    for (const n of [2, 3, 4]) expect(stateOf(r, 'dtap', n)).toMatchObject({ state: 'noLongerRecommended', ageLimit: 'replaced' });
    expect(stateOf(r, 'dtap', 5).state).toBe('notNeeded');
    // Catch-up starts at 7 years (Jan 1, 2026). Only the first missing dose is overdue: the next is 4 weeks after today at
    // the earliest, then 6 months after that; the booster follows.
    expect(tdap(r).map((d) => [d.doseNumber, d.state, d.olderCatchUp ?? false, d.windowStart])).toEqual([
      [1, 'overdue', true, '2026-01-01'],
      [2, 'upcoming', true, '2026-12-21'],
      [3, 'upcoming', true, '2027-06-21'],
      [4, 'upcoming', false, '2030-01-01'],
    ]);
    // A missing dose opens a new Tdap record.
    expect(tdap(r)[0].link).toEqual({ vaccineId: 'tdap', doseNumber: 1 });
    expect(r.catchUp.filter((c) => c.vaccineId === 'tdap').map((c) => [c.doseNumber, c.earliestDate, c.olderCatchUp])).toEqual([
      [1, '2026-11-23', true],
    ]);
  });

  it('first DTaP at or after the 1st birthday: 3 doses in all', () => {
    const r = run({ dob: '2016-06-01', today: '2026-11-23', doses: [got('dtap', 1, '2018-01-01')] });
    for (const n of [2, 3]) expect(stateOf(r, 'dtap', n).ageLimit).toBe('replaced');
    for (const n of [4, 5]) expect(stateOf(r, 'dtap', n).state).toBe('notNeeded');
    expect(tdap(r).map((d) => [d.state, d.windowStart])).toEqual([
      ['overdue', '2023-06-01'],
      ['upcoming', '2027-05-23'], // the final dose: 6 months after today at the earliest
      ['upcoming', '2027-06-01'],
    ]);
  });

  it('Td and Tdap records fill the catch-up doses by date, whatever their dose number; a Tdap at 10+ is also the booster', () => {
    const dob = '2016-06-01';
    const viaTd = run({ dob, today: '2026-11-23', doses: [got('dtap', 1, '2018-01-01'), got('td', 1, '2026-10-01')] });
    expect(tdap(viaTd).map((d) => [d.state, d.link, d.windowStart])).toEqual([
      ['received', { vaccineId: 'td', doseNumber: 1 }, undefined],
      ['upcoming', { vaccineId: 'tdap', doseNumber: 1 }, '2027-04-01'], // the final dose: 6 months later
      ['upcoming', { vaccineId: 'tdap', doseNumber: 1 }, '2027-06-01'], // a Td isn't the booster
    ]);
    const viaTdap = run({ dob, today: '2026-11-23', doses: [got('dtap', 1, '2018-01-01'), got('tdap', 5, '2026-10-01')] });
    expect(tdap(viaTdap).map((d) => [d.state, d.link])).toEqual([
      ['received', { vaccineId: 'tdap', doseNumber: 5 }],
      ['upcoming', { vaccineId: 'tdap', doseNumber: 6 }],
      ['received', { vaccineId: 'tdap', doseNumber: 5 }], // 10 years 4 months: also the booster
    ]);
  });

  it('a Tdap at 7–9 counts toward catch-up, and the booster is still needed', () => {
    const r = run({ dob: '2016-06-01', today: '2025-03-15', doses: [got('dtap', 1, '2018-01-01'), got('tdap', 1, '2024-09-01')] });
    expect(tdap(r).map((d) => d.state)).toEqual(['received', 'dueNow', 'upcoming']); // the final dose: 6 months after the Tdap
    expect(tdap(r)[2].windowStart).toBe('2027-06-01');
  });

  it('a Tdap at 7–9 beyond the catch-up doesn’t count; the booster is still due', () => {
    const five = [1, 2, 3, 4, 5].map((n, i) => got('dtap', n, ['2014-03-01', '2014-05-01', '2014-07-01', '2015-04-01', '2018-02-01'][i]));
    const r = run({ dob: '2014-01-15', today: '2025-06-15', doses: [...five, got('tdap', 1, '2022-06-01')] });
    expect(tdap(r).map((d) => [d.state, d.issues])).toEqual([
      ['received', ['doesNotCount']],
      ['dueNow', []],
    ]);
  });

  it('a DTaP given by mistake at 10+ counts as a catch-up dose and the booster', () => {
    const r = run({ dob: '2014-01-15', today: '2025-06-15', doses: [got('dtap', 1, '2024-03-01')] });
    expect(tdap(r).map((d) => d.state)).toEqual(['overdue', 'upcoming', 'notNeeded']); // 2 more catch-up doses; the booster is done
  });

  it('Delayed, Not sure and the like apply to the missing doses in order', () => {
    const r = run({
      dob: '2016-06-01',
      today: '2026-11-23',
      doses: [got('dtap', 1, '2018-01-01'), dose('tdap', 1, 'postponed', { postponedUntil: '2027-01-01' })],
    });
    expect(tdap(r).map((d) => [d.state, d.plannedDate])).toEqual([
      ['postponed', '2027-01-01'],
      ['upcoming', undefined],
      ['upcoming', undefined],
    ]);
    expect(tdap(r)[1].windowStart).toBe('2027-07-01'); // 6 months after the Delayed date
  });

  it('is due (not overdue) for a month once the child turns 7', () => {
    const doses = [got('dtap', 1, '2020-02-01'), got('dtap', 2, '2020-04-01'), got('dtap', 3, '2020-06-01')];
    const r = run({ dob: '2019-12-01', today: '2026-12-15', doses });
    expect(stateOf(r, 'dtap', 4).ageLimit).toBe('replaced');
    expect(stateOf(r, 'dtap', 5).state).toBe('notNeeded');
    expect(tdap(r)[0]).toMatchObject({ state: 'dueNow', olderCatchUp: true, windowStart: '2026-12-01' });
  });

  it('a missing dose is never overdue together with the one before it: the next is spaced from today until that one is given', () => {
    const doses = [got('dtap', 1, '2018-01-01'), got('dtap', 2, '2018-03-01')];
    const base = { dob: '2017-11-01', doses }; // Noah's case: 2 catch-up doses, the second 6 months after the first
    const at = (today: string) => tdap(run({ ...base, today })).filter((d) => d.olderCatchUp);
    expect(at('2026-12-17').map((d) => [d.state, d.windowStart])).toEqual([
      ['overdue', '2024-11-01'],
      ['upcoming', '2027-06-17'],
    ]);
    expect(at('2027-12-17').map((d) => d.state)).toEqual(['overdue', 'upcoming']);
    const given = run({ ...base, today: '2026-12-17', doses: [...doses, got('tdap', 1, '2026-05-01')] });
    expect(tdap(given).map((d) => d.state)).toEqual(['received', 'overdue', 'upcoming']); // dose 1 given: dose 2 was due Nov 1
  });

  it('with no DTaP history, catch-up doses are Not entered, not overdue (rule 2)', () => {
    const r = run({ dob: '2016-06-01', today: '2026-11-23' });
    expect(
      tdap(r)
        .filter((d) => d.olderCatchUp)
        .map((d) => d.state),
    ).toEqual(['notEntered', 'notEntered', 'notEntered']);
    expect(r.counts.overdue).toBe(0);
  });

  it('needs nothing more once enough doses are given, and never applies before 7', () => {
    const four = [1, 2, 3, 4].map((n, i) => got('dtap', n, `2019-0${2 * i + 3}-01`));
    const done = run({ dob: '2019-01-01', today: '2026-11-23', doses: four });
    expect(stateOf(done, 'dtap', 5)).toMatchObject({ state: 'notNeeded' });
    expect(tdap(done).some((d) => d.olderCatchUp)).toBe(false);
    const six = run({ dob: '2020-01-01', today: '2026-11-23', doses: [got('dtap', 1, '2020-03-01')] });
    expect(tdap(six).some((d) => d.olderCatchUp)).toBe(false);
    expect(stateOf(six, 'dtap', 2).ageLimit).toBeUndefined();
  });
});

describe('Not needed (Table 2 catch-up rules in data/schedule)', () => {
  it('DTaP 5 and IPV 4: not needed when the previous dose was at 4 years or older and 6 months after the one before', () => {
    const dob = '2019-01-01';
    const doses = [
      ...[1, 2, 3].map((n) => got('dtap', n, `2019-0${2 * n + 1}-01`)),
      got('dtap', 4, '2023-02-01'), // 4 years 1 month
      ...[1, 2].map((n) => got('ipv', n, `2019-0${2 * n + 1}-01`)),
      got('ipv', 3, '2023-02-01'),
    ];
    const r = run({ dob, today: '2024-06-01', doses });
    expect(stateOf(r, 'dtap', 5).state).toBe('notNeeded');
    expect(stateOf(r, 'ipv', 4).state).toBe('notNeeded');
    // Dose 4 before 4 years: dose 5 is still needed.
    const early = run({ dob, today: '2024-06-01', doses: [...doses.slice(0, 3), got('dtap', 4, '2020-06-01')] });
    expect(stateOf(early, 'dtap', 5).state).not.toBe('notNeeded');
  });

  it('MenACWY 2: not needed when dose 1 was at 16 or older', () => {
    const r = run({ dob: '2009-01-01', today: '2026-11-23', doses: [got('menacwy', 1, '2025-06-01')] });
    expect(stateOf(r, 'menacwy', 2).state).toBe('notNeeded');
    const r2 = run({ dob: '2010-01-01', today: '2026-11-23', doses: [got('menacwy', 1, '2022-01-01')] });
    expect(stateOf(r2, 'menacwy', 2).state).not.toBe('notNeeded');
  });

  it('Hib: a dose at 15 months or older is the last one; a child that age needs only one more', () => {
    const dob = '2024-01-01';
    const given = run({ dob, today: '2026-01-15', doses: [got('hib', 1, '2024-03-01'), got('hib', 2, '2025-05-01')] });
    for (const n of [3, 4]) expect(stateOf(given, 'hib', n).state).toBe('notNeeded');
    // 2 years, doses 1–2 in infancy: dose 3 is the one more, dose 4 not needed.
    const behind = run({ dob, today: '2026-01-15', doses: [got('hib', 1, '2024-03-01'), got('hib', 2, '2024-05-01')] });
    expect(stateOf(behind, 'hib', 3).state).toBe('overdue');
    expect(stateOf(behind, 'hib', 4).state).toBe('notNeeded');
  });

  it('PCV: from 24 months, only one more dose', () => {
    const r = run({ dob: '2023-06-01', today: '2026-01-15', doses: [got('pcv', 1, '2023-08-01'), got('pcv', 2, '2023-10-01')] });
    expect(stateOf(r, 'pcv', 3).state).toBe('overdue');
    expect(stateOf(r, 'pcv', 4).state).toBe('notNeeded');
  });

  it('keeps past-the-age-limit for a child past catch-up with no history (Hib at 5 years)', () => {
    const r = run({ dob: '2020-01-01', today: '2026-01-15' });
    for (const n of [1, 2, 3, 4]) expect(stateOf(r, 'hib', n).state).toBe('noLongerRecommended');
  });

  it('a caregiver can record a dose as not needed; it never counts as due or overdue', () => {
    const r = run({ dob: '2024-01-01', today: '2026-01-15', doses: [dose('hib', 1, 'notNeeded')], trackedFrom: '2024-01-01' });
    expect(stateOf(r, 'hib', 1).state).toBe('notNeeded');
  });

  it('offers "Not needed" in Dose Edit only where a rule could apply', () => {
    expect(canBeNotNeeded(schedule, 'dtap', 5)).toBe(true);
    expect(canBeNotNeeded(schedule, 'dtap', 4)).toBe(true); // older-child catch-up can need only 3
    expect(canBeNotNeeded(schedule, 'dtap', 3)).toBe(false);
    expect(canBeNotNeeded(schedule, 'ipv', 4)).toBe(true);
    expect(canBeNotNeeded(schedule, 'menacwy', 2)).toBe(true);
    expect(canBeNotNeeded(schedule, 'hib', 1)).toBe(false);
    expect(canBeNotNeeded(schedule, 'hib', 2)).toBe(true);
    expect(canBeNotNeeded(schedule, 'pcv', 4)).toBe(true);
    expect(canBeNotNeeded(schedule, 'tdap', 1)).toBe(true); // a DTaP-series dose at 10+ counts as the booster
    for (const [v, n] of [
      ['hepb', 3],
      ['mmr', 2],
      ['hpv', 2],
    ] as const)
      expect(canBeNotNeeded(schedule, v, n)).toBe(false);
    // Only the pediatrician can tell: rotavirus 3 (2-dose brand), varicella (evidence of immunity).
    expect(canBeNotNeeded(schedule, 'rotavirus', 3)).toBe(true);
    expect(canBeNotNeeded(schedule, 'rotavirus', 2)).toBe(false);
    for (const n of [1, 2]) expect(canBeNotNeeded(schedule, 'varicella', n)).toBe(true);
  });

  it('rotavirus 3 recorded as not needed (2-dose brand) is never due or overdue', () => {
    const doses = [got('rotavirus', 1, '2026-03-01'), got('rotavirus', 2, '2026-05-01'), dose('rotavirus', 3, 'notNeeded')];
    const r = run({ dob: '2026-01-01', today: '2026-08-15', doses, trackedFrom: '2026-01-01' });
    expect(stateOf(r, 'rotavirus', 3).state).toBe('notNeeded');
    expect(r.catchUp.some((c) => c.vaccineId === 'rotavirus')).toBe(false);
  });

  it('varicella recorded as not needed (had chickenpox) covers the rest of the series', () => {
    const r = run({ dob: '2020-01-01', today: '2026-01-15', doses: [dose('varicella', 1, 'notNeeded')], trackedFrom: '2020-01-01' });
    for (const n of [1, 2]) expect(stateOf(r, 'varicella', n).state).toBe('notNeeded');
  });
});

describe('rule 8: seasonal and conditional vaccines never make a child overdue', () => {
  const dob = '2025-03-20';

  it('reports flu and COVID-19 as due this season, outside the dose series', () => {
    // Two earlier flu doses and a COVID-19 dose before this season: 1 dose of each this season.
    const prior = [got('influenza', 1, '2025-10-01'), got('influenza', 2, '2025-11-01'), got('covid19', 1, '2025-10-01')];
    const r = run({ dob, today: '2026-11-23', doses: prior });
    expect(r.series.map((s) => s.vaccineId)).not.toContain('influenza');
    expect(r.seasonal).toContainEqual({ vaccineId: 'influenza', kind: 'annual', state: 'dueThisSeason' });
    expect(r.seasonal).toContainEqual({ vaccineId: 'covid19', kind: 'annual', state: 'dueThisSeason' });
    expect(r.status).not.toBe('overdue');
  });

  it('knows a dose this season, and when the season is over', () => {
    const prior = [got('influenza', 1, '2025-10-01'), got('influenza', 2, '2025-11-01')];
    expect(run({ dob, today: '2026-11-23', doses: [...prior, got('influenza', 3, '2026-10-01')] }).seasonal).toContainEqual({
      vaccineId: 'influenza',
      kind: 'annual',
      state: 'received',
    });
    expect(run({ dob, today: '2026-07-01' }).seasonal.find((x) => x.vaccineId === 'influenza')?.state).toBe('outOfSeason');
  });

  it('sends RSV antibody and MenB to the pediatrician', () => {
    expect(run({ dob: '2026-08-01', today: '2026-11-23' }).seasonal).toContainEqual({
      vaccineId: 'rsv-mab',
      kind: 'conditional',
      state: 'askPediatrician',
    });
    const teen = run({ dob: '2010-01-01', today: '2026-11-23' });
    expect(teen.seasonal).toContainEqual({ vaccineId: 'menb', kind: 'conditional', state: 'askPediatrician' });
    expect(teen.seasonal.find((s) => s.vaccineId === 'rsv-mab')).toBeUndefined();
  });
});

describe('rule 9: single-age doses become overdue at overdueFrom', () => {
  // DTaP 1 at "2 months", overdueFrom 3 months; tracked since birth.
  const dob = '2026-01-15';
  const at = (today: string) => stateOf(run({ dob, today, trackedFrom: dob }), 'dtap', 1);
  const threeMonths = addAge(dob, { value: 3, unit: 'months' });

  it('uses overdueFrom from the data', () => {
    expect(at('2026-03-15')).toMatchObject({ state: 'dueNow', windowStart: '2026-03-15', overdueDate: threeMonths });
  });

  it('is still due now the day before, and overdue from that day', () => {
    expect(at(addDays(threeMonths, -1)).state).toBe('dueNow');
    expect(at(threeMonths).state).toBe('overdue');
  });
});

describe('rule 10: custom vaccines never change AAP dose states', () => {
  it('gives the same schedule with or without custom entries', () => {
    const base = { dob: '2014-09-24', today: '2026-11-23', doses: [got('mmr', 1, '2015-09-24')] };
    const custom: CustomVaccineEntry = {
      id: 'cv',
      childId: 'c',
      nameAsWritten: 'BCG',
      country: 'Mexico',
      dateGiven: { year: 2014, month: 9, day: 26 },
      source: 'manual',
      createdAt: stamp,
      updatedAt: stamp,
    };
    const withCustom = computeChildSchedule({
      child: { dateOfBirth: base.dob, createdAt: `${base.today}T00:00:00.000Z` },
      doses: base.doses,
      exemptions: [],
      schedule,
      today: base.today,
      customVaccines: [custom],
    });
    expect(withCustom).toEqual(run(base));
  });
});

describe('rule 11: changing the DOB recomputes everything and surfaces invalid doses', () => {
  const today = '2026-11-23';
  const doses = [got('hepb', 1, '2026-05-18'), got('hepb', 2, '2026-06-18')];

  it('recomputes states and flags doses that become impossible', () => {
    const before = run({ dob: '2026-05-18', today, doses });
    expect(stateOf(before, 'hepb', 3).state).toBe('dueNow');
    expect(before.invalidDoses).toEqual([]);

    // DOB moved a month later: the birth dose is now before birth, and HepB 3 isn't due yet.
    const after = run({ dob: '2026-06-01', today, doses });
    expect(after.invalidDoses.map((d) => [d.vaccineId, d.doseNumber, d.issues])).toContainEqual(['hepb', 1, ['beforeBirth']]);
    expect(stateOf(after, 'hepb', 3).state).toBe('upcoming');
  });
});

describe('a declined dose', () => {
  it('shows Declined, never overdue, and is not history for earlier doses', () => {
    const r = run({ dob: '2021-10-14', today: '2026-11-23', doses: [dose('mmr', 1, 'declined')] });
    expect(stateOf(r, 'mmr', 1).state).toBe('declined');
    expect(r.status).not.toBe('overdue');
  });
});

describe('a planned date (Customize timing)', () => {
  it("shows the caregiver's date without changing the state, and isn't history", () => {
    const r = run({ dob: '2021-10-14', today: '2026-11-23', doses: [dose('mmr', 2, 'planned', { customTargetDate: '2026-12-10' })] });
    expect(stateOf(r, 'mmr', 2)).toMatchObject({ state: 'dueNow', plannedDate: '2026-12-10' });
    // Still no history for MMR: dose 1 stays "not entered", not overdue.
    expect(stateOf(r, 'mmr', 1).state).toBe('notEntered');
  });
});

describe('due soon and due at a date', () => {
  it('is due soon when a dose opens within 30 days', () => {
    // 2 months on Jan 15; 20 days before.
    const r = run({ dob: '2025-11-15', today: '2025-12-26', doses: [got('hepb', 1, '2025-11-15'), got('hepb', 2, '2025-12-20')] });
    expect(r.counts.due).toBe(0);
    expect(r.status).toBe('dueSoon');
    expect(run({ dob: '2025-11-15', today: '2025-12-01', doses: [got('hepb', 1, '2025-11-15')] }).status).toBe('dueSoon');
  });

  it('lists the vaccines due at a future appointment', () => {
    const due = dosesDueAt(
      { child: { dateOfBirth: '2026-01-15', createdAt: stamp }, doses: [got('hepb', 1, '2026-01-15'), got('hepb', 2, '2026-02-15')], exemptions: [], schedule },
      '2026-03-20',
    );
    const ids = due.map((d) => `${d.vaccineId}${d.doseNumber}`);
    expect(ids).toEqual(expect.arrayContaining(['dtap1', 'hib1', 'pcv1', 'ipv1', 'rotavirus1']));
    expect(ids).not.toContain('hepb3');
  });
});

describe('vaccines for an appointment type (Visit Prep)', () => {
  // 16 months during flu season: 12–15 month doses due; flu and COVID-19 due this season.
  const input = { child: { dateOfBirth: '2025-06-15', createdAt: stamp }, doses: [], exemptions: [], schedule };
  const date = '2026-10-20';
  const ids = (r: { doses: { vaccineId: string }[]; seasonal: { vaccineId: string }[] }) => [
    ...new Set([...r.doses.map((d) => d.vaccineId), ...r.seasonal.map((x) => x.vaccineId)]),
  ];

  it('a checkup shows schedule doses and any-time vaccines (COVID-19), not flu', () => {
    const r = vaccinesForAppointment(input, date, 'checkup');
    expect(r.doses.length).toBeGreaterThan(0);
    expect(ids(r)).toContain('covid19');
    expect(ids(r)).not.toContain('influenza');
  });

  it('a seasonal vaccination visit shows only seasonal vaccines (flu, COVID-19)', () => {
    const r = vaccinesForAppointment(input, date, 'seasonal');
    expect(r.doses).toEqual([]);
    expect(ids(r).sort()).toEqual(['covid19', 'influenza']);
  });

  it('with no type, shows everything due then', () => {
    const r = vaccinesForAppointment(input, date);
    expect(ids(r)).toEqual(expect.arrayContaining(['influenza', 'covid19', 'mmr']));
  });

  it('reads appointment types from the schedule data (series are checkups)', () => {
    expect(appointmentTypesFor(schedule, 'mmr')).toEqual(['checkup']);
    expect(appointmentTypesFor(schedule, 'influenza')).toEqual(['seasonal']);
    expect(appointmentTypesFor(schedule, 'covid19')).toEqual(['checkup', 'seasonal']);
  });
});

describe('the four sample children (SPEC.md §5b)', () => {
  const today = '2026-11-23';
  const db = seedDb(today);
  const account = db.accounts.find((a) => a.key === 'demo-family')!;
  const kid = (name: string) => {
    const c = db.children.find((x) => x.accountId === account.id && x.name === name)!;
    return computeChildSchedule({
      child: { dateOfBirth: c.dateOfBirth!, createdAt: c.createdAt },
      doses: db.doses.filter((d) => d.childId === c.id),
      exemptions: db.exemptions.filter((e) => e.childId === c.id),
      schedule,
      today,
    });
  };

  it('Maya (6 months): 6-month doses and HepB 3 due now, nothing overdue', () => {
    const r = kid('Maya');
    for (const v of ['hepb', 'rotavirus', 'dtap', 'hib', 'pcv', 'ipv']) expect(stateOf(r, v, 3).state).toBe('dueNow');
    expect(r.counts.overdue).toBe(0);
    expect(r.status).toBe('dueSoon');
  });

  it('Leo (5 years, no history): earlier doses not entered, 4–6 year doses due now', () => {
    const r = kid('Leo');
    expect(r.counts).toMatchObject({ received: 0, overdue: 0 });
    expect(stateOf(r, 'hepb', 1).state).toBe('notEntered');
    for (const [v, d] of [
      ['dtap', 5],
      ['ipv', 4],
      ['mmr', 2],
      ['varicella', 2],
    ] as const)
      expect(stateOf(r, v, d).state).toBe('dueNow');
  });

  it('Ava (20 months, behind): boosters and DTaP 4 overdue with a catch-up path; HepA 2 due now', () => {
    const r = kid('Ava');
    for (const [v, d] of [
      ['hib', 4],
      ['pcv', 4],
      ['dtap', 4],
    ] as const)
      expect(stateOf(r, v, d).state).toBe('overdue');
    expect(stateOf(r, 'hepa', 2).state).toBe('dueNow');
    expect(r.status).toBe('overdue');
    expect(r.catchUp.map((c) => `${c.vaccineId}${c.doseNumber}`).sort()).toEqual(['dtap4', 'hib4', 'pcv4']);
  });

  it('Sofía (12 years): MMR 2 needs info; Tdap, MenACWY and HPV 2 due now; rotavirus no longer recommended', () => {
    const r = kid('Sofía');
    expect(stateOf(r, 'mmr', 2).state).toBe('needsInfo');
    for (const [v, d] of [
      ['tdap', 1],
      ['menacwy', 1],
      ['hpv', 2],
    ] as const)
      expect(stateOf(r, v, d).state).toBe('dueNow');
    expect(stateOf(r, 'rotavirus', 1).state).toBe('noLongerRecommended');
    expect(r.status).toBe('needsInfo');
  });
});

describe('AAP rules that were gaps (docs/vaccine-rules.md §5)', () => {
  const hib4 = schedule.series.find((s) => s.vaccineId === 'hib')!.doses[3];
  const pcv4 = schedule.series.find((s) => s.vaccineId === 'pcv')!.doses[3];
  const ruleOf = (v: string, n: number) => schedule.series.find((s) => s.vaccineId === v)!.doses.find((d) => d.dose === n)!;

  it('1: the Hib booster and PCV dose 4 have a 12-month minimum age', () => {
    const args = { dob: '2025-01-15', today: '2026-06-01', dateGiven: '2025-11-01' }; // 9–10 months
    expect(checkDoseDate({ ...args, dose: hib4 })).toContain('beforeMinimumAge');
    expect(checkDoseDate({ ...args, dose: pcv4 })).toContain('beforeMinimumAge');
    expect(checkDoseDate({ ...args, dateGiven: '2026-02-01', dose: hib4 })).not.toContain('beforeMinimumAge');
  });

  it('2: varicella dose 2 counts from 4 weeks after dose 1, and is planned 4 weeks after it from 13 years', () => {
    const v2 = ruleOf('varicella', 2);
    // 2 months after dose 1 (under the usual 3): counts, not flagged.
    expect(checkDoseDate({ dob: '2020-01-15', today: '2026-01-15', dateGiven: '2025-03-01', previousDate: '2025-01-01', dose: v2 })).not.toContain(
      'intervalTooShort',
    );
    // A 16-year-old with dose 1 last month: dose 2 is due 4 weeks after it, not in 3 months.
    const r = run({ dob: '2010-01-15', today: '2026-01-15', doses: [got('varicella', 1, '2025-12-01')] });
    expect(stateOf(r, 'varicella', 2)).toMatchObject({ state: 'dueNow', windowStart: '2025-12-29' });
  });

  it('3: DTaP dose 4 given early by mistake counts from 4 months after dose 3', () => {
    const d4 = ruleOf('dtap', 4);
    const args = { dob: '2025-01-15', today: '2026-06-01', dateGiven: '2026-01-01', dose: d4 };
    expect(checkDoseDate({ ...args, previousDate: '2025-09-01' })).not.toContain('intervalTooShort'); // 4 months
    expect(checkDoseDate({ ...args, previousDate: '2025-10-01' })).toContain('intervalTooShort'); // 3 months
  });

  it('4: COVID-19 has no season (due in July too); flu does', () => {
    const r = run({
      dob: '2025-03-20',
      today: '2026-07-01',
      doses: [got('covid19', 1, '2025-10-01'), got('covid19', 2, '2025-11-01'), got('influenza', 1, '2025-10-01'), got('influenza', 2, '2025-11-01')],
    });
    expect(r.seasonal.find((x) => x.vaccineId === 'covid19')?.state).toBe('received'); // given in this vaccine year (from August)
    const fresh = run({ dob: '2025-03-20', today: '2026-07-01' });
    expect(fresh.seasonal.find((x) => x.vaccineId === 'covid19')?.state).toBe('dueThisSeason');
    expect(fresh.seasonal.find((x) => x.vaccineId === 'influenza')?.state).toBe('outOfSeason');
  });

  it('6: Hib started at 7–11 months is 3 doses, the last at 12 months; started at 12–14 months, 2 doses 8 weeks apart', () => {
    const dob = '2025-01-15';
    const late = run({ dob, today: '2025-10-15', doses: [got('hib', 1, '2025-09-01')] });
    expect(stateOf(late, 'hib', 3).windowStart).toBe('2026-01-15');
    expect(stateOf(late, 'hib', 4).state).toBe('notNeeded');
    const later = run({ dob, today: '2026-03-01', doses: [got('hib', 1, '2026-02-01')] });
    expect(stateOf(later, 'hib', 2).windowStart).toBe(addAge('2026-02-01', { value: 8, unit: 'weeks' }));
    for (const n of [3, 4]) expect(stateOf(later, 'hib', n).state).toBe('notNeeded');
  });

  it('6: Hib doses 1–2 before 12 months, none since: dose 3 (8 weeks after dose 2) is the last one', () => {
    const r = run({ dob: '2025-01-15', today: '2026-02-20', doses: [got('hib', 1, '2025-03-01'), got('hib', 2, '2025-05-01')] });
    expect(stateOf(r, 'hib', 3).state).toBe('overdue');
    expect(stateOf(r, 'hib', 4).state).toBe('notNeeded');
    // Given at 6 months, dose 3 isn't the last: the booster is still needed.
    const routine = run({
      dob: '2025-01-15',
      today: '2026-02-20',
      doses: [got('hib', 1, '2025-03-01'), got('hib', 2, '2025-05-01'), got('hib', 3, '2025-07-01')],
    });
    expect(stateOf(routine, 'hib', 4).state).toBe('dueNow');
  });

  it('7: PCV started at 12–23 months is 2 doses, 8 weeks apart', () => {
    const r = run({ dob: '2025-01-15', today: '2026-04-15', doses: [got('pcv', 1, '2026-03-01')] });
    expect(stateOf(r, 'pcv', 2).windowStart).toBe(addAge('2026-03-01', { value: 8, unit: 'weeks' }));
    for (const n of [3, 4]) expect(stateOf(r, 'pcv', n).state).toBe('notNeeded');
  });

  it('8: HPV started at 15 or older is 3 doses (dose 2 at 1–2 months); at 9–14, 2', () => {
    const late = run({ dob: '2010-01-15', today: '2025-04-15', doses: [got('hpv', 1, '2025-03-01')] });
    expect(stateOf(late, 'hpv', 2)).toMatchObject({ state: 'dueNow', windowStart: '2025-04-01' });
    expect(stateOf(late, 'hpv', 3).state).toBe('upcoming');
    const routine = run({ dob: '2014-01-15', today: '2025-04-15', doses: [got('hpv', 1, '2025-03-01')] });
    expect(routine.series.find((s) => s.vaccineId === 'hpv')!.doses.map((d) => d.doseNumber)).toEqual([1, 2]);
  });

  it('9: flu is 2 doses, 4 weeks apart, for a child under 9 with fewer than 2 earlier doses', () => {
    const dob = '2024-01-15';
    const flu = (today: string, doses: DoseRecord[] = []) => run({ dob, today, doses }).seasonal.find((x) => x.vaccineId === 'influenza');
    expect(flu('2026-10-15')).toMatchObject({ state: 'dueThisSeason', dose: { number: 1, of: 2 } });
    expect(flu('2026-10-15', [got('influenza', 1, '2026-10-01')])).toMatchObject({ state: 'upcoming', nextDoseFrom: '2026-10-29', dose: { number: 2, of: 2 } });
    expect(flu('2026-11-15', [got('influenza', 1, '2026-10-01')])).toMatchObject({ state: 'dueThisSeason', dose: { number: 2, of: 2 } });
    expect(flu('2026-12-15', [got('influenza', 1, '2026-10-01'), got('influenza', 2, '2026-11-01')])?.state).toBe('received');
    // 2 doses before July 1: 1 dose this season.
    expect(flu('2026-10-15', [got('influenza', 1, '2025-10-01'), got('influenza', 2, '2025-11-01')])).toEqual({
      vaccineId: 'influenza',
      kind: 'annual',
      state: 'dueThisSeason',
    });
    // 9 or older: 1 dose.
    expect(run({ dob: '2016-01-15', today: '2026-10-15' }).seasonal.find((x) => x.vaccineId === 'influenza')).toEqual({
      vaccineId: 'influenza',
      kind: 'annual',
      state: 'dueThisSeason',
    });
  });

  it('9: Visit Prep lists flu dose 2 only once it can be given', () => {
    const input = { child: { dateOfBirth: '2024-01-15', createdAt: stamp }, doses: [got('influenza', 1, '2026-10-01')], exemptions: [], schedule };
    expect(vaccinesForAppointment(input, '2026-10-20', 'seasonal').seasonal.map((x) => x.vaccineId)).not.toContain('influenza');
    expect(vaccinesForAppointment(input, '2026-11-02', 'seasonal').seasonal.map((x) => x.vaccineId)).toContain('influenza');
  });

  it('10: COVID-19 is 2 doses for a never-vaccinated child 6–23 months', () => {
    const covid = (doses: DoseRecord[]) => run({ dob: '2025-08-15', today: '2026-10-15', doses }).seasonal.find((x) => x.vaccineId === 'covid19');
    expect(covid([])).toMatchObject({ state: 'dueThisSeason', dose: { number: 1, of: 2 } });
    expect(covid([got('covid19', 1, '2026-03-01')])).toEqual({ vaccineId: 'covid19', kind: 'annual', state: 'dueThisSeason' });
  });

  it('12: a MenACWY dose before 10 years doesn’t replace the adolescent doses', () => {
    const r = run({ dob: '2014-01-15', today: '2025-06-15', doses: [got('menacwy', 1, '2022-06-01')] });
    const doses = r.series.find((s) => s.vaccineId === 'menacwy')!.doses;
    expect(doses.map((d) => [d.doseNumber, d.state, d.rule.dose])).toEqual([
      [1, 'received', 1],
      [2, 'dueNow', 1],
      [3, 'upcoming', 2],
    ]);
    expect(doses[0].issues).toEqual(['doesNotCount']);
  });

  it('13: IPV dose 3 at 4 years or older is the last one, 6 months after dose 2', () => {
    const r = run({ dob: '2020-01-15', today: '2024-03-15', doses: [got('ipv', 1, '2020-03-01'), got('ipv', 2, '2020-05-01')] });
    expect(stateOf(r, 'ipv', 3).state).toBe('overdue');
    expect(stateOf(r, 'ipv', 4).state).toBe('notNeeded');
    expect(checkDoseDate({ dob: '2020-01-15', today: '2024-06-01', dateGiven: '2024-02-01', previousDate: '2023-11-01', dose: ruleOf('ipv', 3) })).toContain(
      'intervalTooShort',
    );
  });

  it('13: 4 IPV doses all before 4 years: one more at 4 or older', () => {
    const four = [got('ipv', 1, '2020-03-01'), got('ipv', 2, '2020-05-01'), got('ipv', 3, '2020-07-01'), got('ipv', 4, '2021-04-01')];
    const r = run({ dob: '2020-01-15', today: '2024-03-15', doses: four });
    expect(stateOf(r, 'ipv', 4).issues).not.toContain('beforeMinimumAge');
    expect(stateOf(r, 'ipv', 5)).toMatchObject({ state: 'overdue', windowStart: '2024-01-15' });
    // A routine child (4 doses, the last at 4+) has no dose 5.
    const routine = run({ dob: '2020-01-15', today: '2024-03-15', doses: [...four.slice(0, 3), got('ipv', 4, '2024-02-01')] });
    expect(routine.series.find((s) => s.vaccineId === 'ipv')!.doses.map((d) => d.doseNumber)).toEqual([1, 2, 3, 4]);
  });
});
