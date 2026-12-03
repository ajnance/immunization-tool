// The schedule engine (SPEC.md §7). A pure function: no UI, storage or
// network. Thresholds come from data/schedule (window, overdueFrom, minimum
// ages and intervals, catchUpThrough); nothing is recomputed here.
//
// Conventions (also in the data's `rules`):
// - A dose is dueNow from dob + window.start through the day before
//   dob + overdueFrom, and overdue from dob + overdueFrom.
// - A postponed or late previous dose can push a dose's start later (minimum
//   interval). A pushed dose gets at least 1 month before it's overdue
//   (Table 2's "more than 1 month behind").
// - Doses timed from the previous dose (HPV 2) use its received date; with
//   no received previous dose they're upcoming with no date.
import type { CustomVaccineEntry, DoseRecord, Exemption } from '@/lib/api/schemas';
import type { ScheduleData, ScheduleDose, ScheduleSeries } from '@/lib/data/schemas';
import { addAge, addDays, compareISO, monthEnd, monthStart, type Age } from '@/lib/dates';
import type { CatchUpItem, ChildSchedule, ChildStatus, DoseIssue, DoseState, SeasonalState, SeriesState } from './types';

export interface ScheduleInput {
  /** DOB must be known (a set-up child). createdAt marks when tracking began. */
  child: { dateOfBirth: string; createdAt: string };
  doses: DoseRecord[];
  exemptions: Exemption[];
  schedule: ScheduleData;
  today: string;
  /**
   * Rule 10: custom (non-US) vaccines never change AAP dose states. They're
   * accepted here only so callers can pass the whole record. There's no
   * pediatrician confirmation; counting one would need a mapping to a catalog
   * dose, which v1 doesn't have.
   */
  customVaccines?: CustomVaccineEntry[];
}

/** How far ahead an upcoming dose makes the child "Due soon". */
export const DUE_SOON_DAYS = 30;

const max = (a: string, b: string) => (compareISO(a, b) >= 0 ? a : b);
const before = (a: string, b: string) => compareISO(a, b) < 0;
const ONE_MONTH: Age = { value: 1, unit: 'months' };

// ---------------------------------------------------------------- doses

/** The record that stands for a dose: a received one wins; earliest first. */
function recordFor(records: DoseRecord[], doseNumber: number): DoseRecord | undefined {
  const forDose = records.filter((r) => r.doseNumber === doseNumber);
  const received = forDose.filter((r) => r.status === 'received' && r.dateGiven).sort((a, b) => compareISO(a.dateGiven!, b.dateGiven!));
  return received[0] ?? forDose[0];
}

/** Number of doses in the series (rotavirus: 2 or 3 by product; unknown → the data's default). */
function seriesLength(series: ScheduleSeries): number {
  return series.seriesVariants?.defaultIfUnknown ?? series.doses.length;
}

/** Past the last age Table 1 shows a catch-up bar (or rotavirus's maximum age). */
function pastCatchUp(series: ScheduleSeries, dob: string, today: string, hasFirstDose: boolean): boolean {
  if (series.catchUpThrough) {
    // catchUpThrough is inclusive: "through 18 years" ends at the 19th birthday.
    const through = series.catchUpThrough;
    if (!before(today, addAge(dob, { value: through.value + 1, unit: through.unit }))) return true;
  }
  if (series.maximumAgeForFinalDose && !before(today, addAge(dob, series.maximumAgeForFinalDose))) return true;
  // Rotavirus: if dose 1 wasn't given by its maximum age, the series isn't started.
  const firstMax = series.doses[0]?.maximumAge;
  if (firstMax && !hasFirstDose && !before(today, addAge(dob, firstMax))) return true;
  return false;
}

/**
 * Whether a catch-up rule in the data could make this dose not needed, so Dose Edit offers "Not needed" only there:
 * a dose with `notNeededIf` (DTaP 5, IPV 4, MenACWY 2), any dose after the first in a series with `finalDoseFromAge`
 * (Hib, PCV), DTaP doses beyond the fewest an older child's Tdap/Td catch-up can need (4 and 5), and doses only the
 * pediatrician can rule out (`notNeededByPediatrician`: rotavirus 3, varicella).
 */
export function canBeNotNeeded(schedule: ScheduleData, vaccineId: string, doseNumber: number): boolean {
  const series = schedule.series.find((s) => s.vaccineId === vaccineId);
  const dose = series?.doses.find((d) => d.dose === doseNumber);
  if (!series || !dose) return false;
  if (dose.notNeededIf) return true;
  const byPediatrician = series.notNeededByPediatrician;
  if (byPediatrician && (!byPediatrician.doses || byPediatrician.doses.includes(doseNumber))) return true;
  if (series.finalDoseFromAge && doseNumber > 1) return true;
  return !!series.olderChildren && doseNumber > Math.min(series.olderChildren.totalDoses.ifBefore, series.olderChildren.totalDoses.otherwise);
}

/** Rule 3: problems with a recorded date. */
export function checkDoseDate(args: { dateGiven: string; dob: string; today: string; dose: ScheduleDose; previousDate?: string }): DoseIssue[] {
  const { dateGiven, dob, today, dose, previousDate } = args;
  // Given dates are month and year only: flag a problem only when the whole month is wrong
  // (checked against the month's last day for "too early", its first day for "too late").
  const first = monthStart(dateGiven);
  const last = monthEnd(dateGiven);
  const issues: DoseIssue[] = [];
  if (before(dateGiven.slice(0, 7), dob.slice(0, 7))) issues.push('beforeBirth');
  if (before(today.slice(0, 7), dateGiven.slice(0, 7))) issues.push('inFuture');
  if (dose.minimumAge && !issues.includes('beforeBirth') && before(last, addAge(dob, dose.minimumAge))) {
    issues.push('beforeMinimumAge');
  }
  if (dose.maximumAge && !before(first, addAge(dob, dose.maximumAge))) issues.push('afterMaximumAge');
  if (previousDate && dose.minimumIntervalFromPrevious && before(last, addAge(monthStart(previousDate), dose.minimumIntervalFromPrevious))) {
    issues.push('intervalTooShort');
  }
  return issues;
}

function computeSeries(series: ScheduleSeries, input: ScheduleInput): SeriesState {
  const { child, today } = input;
  const dob = child.dateOfBirth;
  const trackedFrom = child.createdAt.slice(0, 10);
  const records = input.doses.filter((d) => d.vaccineId === series.vaccineId);
  // History = a dose recorded as given. "Not sure", postponed, planned (and the
  // like) say nothing about earlier doses, so they don't turn "Not entered" into "Overdue".
  const historyEntered = records.some((r) => r.status === 'received');
  const exemptFrom = Math.min(...input.exemptions.filter((e) => e.vaccineId === series.vaccineId).map((e) => e.fromDoseNumber), Infinity);
  const hasFirstDose = recordFor(records, 1)?.status === 'received';
  const past = pastCatchUp(series, dob, today, hasFirstDose);

  const out: DoseState[] = [];
  // Anchor for minimum intervals: the previous dose's received date, its postponed target, or (when a delay
  // earlier in the series pushed it back) its new earliest date. So one delay moves every dose after it.
  let anchor: string | undefined;
  // Whether that anchor comes from a delay (a Delayed dose, or a dose a delay moved), not a received date.
  let anchorDelayed = false;
  // Each earlier dose's date for per-vaccine spacing rules (minimumIntervalFromDose): received, Delayed or moved.
  const datesByDose = new Map<number, { date: string; delayed: boolean }>();
  // For doses timed from the previous dose: its received date only.
  let previousReceived: string | undefined;
  // Received dates by dose number, for the not-needed rules.
  const receivedByDose = new Map<number, string>();
  // finalDoseFromAge (Hib, PCV): once the child is that age, only one more missing dose is needed.
  const finalFrom = series.finalDoseFromAge ? addAge(dob, series.finalDoseFromAge) : undefined;
  let oneMoreTaken = false;
  // Whole-series not needed by the pediatrician (varicella with evidence of immunity): once one dose is recorded so.
  const wholeSeriesByPediatrician = !!series.notNeededByPediatrician && !series.notNeededByPediatrician.doses;
  let seriesNotNeeded = false;

  for (const dose of series.doses.slice(0, seriesLength(series))) {
    const rec = recordFor(records, dose.dose);
    const base: Pick<DoseState, 'vaccineId' | 'doseNumber' | 'label' | 'record' | 'issues'> = {
      vaccineId: series.vaccineId,
      doseNumber: dose.dose,
      label: dose.label,
      record: rec,
      issues: [],
    };

    // Window from the data (absolute ages, or relative to the previous dose).
    let start: string | undefined;
    let overdue: string | undefined;
    if (dose.window && dose.overdueFrom) {
      start = addAge(dob, dose.window.start);
      overdue = addAge(dob, dose.overdueFrom);
    } else if (dose.windowRelativeToPrevious && dose.overdueRelativeToPrevious && previousReceived) {
      start = addAge(previousReceived, dose.windowRelativeToPrevious.start);
      overdue = addAge(previousReceived, dose.overdueRelativeToPrevious);
    }
    // Where the dose sits on the regular schedule, before any delay below moves it (the Timeline places it here).
    const scheduledStart = start;
    // Timed from the previous dose, which is Delayed (or was moved by a delay): time it from that new date.
    let fromDelayed = false;
    if (!start && dose.windowRelativeToPrevious && dose.overdueRelativeToPrevious && anchor && anchorDelayed) {
      start = addAge(anchor, dose.windowRelativeToPrevious.start);
      overdue = addAge(anchor, dose.overdueRelativeToPrevious);
      fromDelayed = true;
    }
    // Rule 4: a postponed (or late) previous dose pushes this one back. The earliest date it can be given is the
    // latest of: the minimum interval after the previous dose, the vaccine's spacing from other earlier doses
    // (e.g. HepB 3: 16 weeks after dose 1), and its minimum age.
    const limits: Array<{ date: string; delayed: boolean }> = [];
    if (anchor && dose.minimumIntervalFromPrevious) limits.push({ date: addAge(anchor, dose.minimumIntervalFromPrevious), delayed: anchorDelayed });
    for (const rule of dose.minimumIntervalFromDose ?? []) {
      const from = datesByDose.get(rule.dose);
      if (from) limits.push({ date: addAge(from.date, rule.interval), delayed: from.delayed });
    }
    if (limits.length && dose.minimumAge) limits.push({ date: addAge(dob, dose.minimumAge), delayed: false });
    const binding = limits.reduce<{ date: string; delayed: boolean } | undefined>((a, b) => (!a || before(a.date, b.date) ? b : a), undefined);
    const earliest = binding?.date;
    let pushed = false;
    if (start && overdue && earliest && before(start, earliest)) {
      start = earliest;
      overdue = max(overdue, addAge(earliest, ONE_MONTH));
      pushed = true;
    }
    // Moved back by a delay earlier in the series (shown as Delayed; not by a dose that was simply given late).
    const delayedByEarlier = (pushed && !!binding?.delayed) || fromDelayed;
    const window = {
      ...(start && overdue ? { windowStart: start, windowEnd: addDays(overdue, -1), overdueDate: overdue } : {}),
      ...(scheduledStart ? { scheduledStart } : {}),
    };

    // Not needed by a rule from the doses given (Table 2): DTaP 5 / IPV 4 after a dose at 4 years (6 months after the
    // one before), MenACWY 2 after a first dose at 16; Hib / PCV after any dose at 15 / 24 months.
    // Given dates are month and year only (the 1st), so "at or after" an age counts from that age's month.
    const notNeededByGiven = (() => {
      const prev = receivedByDose.get(dose.dose - 1);
      const r = dose.notNeededIf;
      if (r && prev && !before(prev, monthStart(addAge(dob, r.previousDoseGivenFromAge)))) {
        const ref = r.previousDoseAfterDose && receivedByDose.get(r.previousDoseAfterDose.dose);
        if (!r.previousDoseAfterDose || (ref && !before(prev, monthStart(addAge(ref, r.previousDoseAfterDose.interval))))) return true;
      }
      return !!finalFrom && [...receivedByDose.values()].some((d) => !before(d, monthStart(finalFrom)));
    })();

    let state: DoseState;
    if (rec?.status === 'received') {
      const issues = rec.dateGiven ? checkDoseDate({ dateGiven: rec.dateGiven, dob, today, dose, previousDate: previousReceived }) : [];
      state = { ...base, ...window, state: 'received', issues };
    } else if (dose.dose >= exemptFrom || rec?.status === 'exemption') {
      state = { ...base, ...window, state: 'exempt' }; // rule 5
    } else if (rec?.status === 'notSure') {
      state = { ...base, ...window, state: 'needsInfo' }; // rule 6
    } else if (rec?.status === 'notGiven') {
      state = { ...base, ...window, state: 'notGiven' };
    } else if (rec?.status === 'declined') {
      state = { ...base, ...window, state: 'declined' };
    } else if (rec?.status === 'postponed') {
      // Its own new date, moved later if an earlier dose's delay now needs more spacing (rule 4).
      const planned = rec.postponedUntil && earliest && before(rec.postponedUntil, earliest) ? earliest : rec.postponedUntil;
      state = { ...base, ...window, state: 'postponed', plannedDate: planned };
    } else if (rec?.status === 'notNeeded' || notNeededByGiven || seriesNotNeeded) {
      state = { ...base, ...window, state: 'notNeeded' };
    } else if (finalFrom && !before(today, finalFrom) && oneMoreTaken && !past) {
      state = { ...base, ...window, state: 'notNeeded' }; // only one more dose needed at this age, and an earlier one is it
    } else if (past) {
      state = { ...base, ...window, state: 'noLongerRecommended', ageLimit: historyEntered ? 'remaining' : 'start' }; // rule 7
    } else if (!start || !overdue || before(today, start)) {
      state = { ...base, ...window, state: 'upcoming', plannedDate: rec?.customTargetDate, ...(delayedByEarlier ? { delayedByEarlier } : {}) };
    } else if (before(today, overdue)) {
      // Rules 1, 9: open through the day before overdueFrom.
      state = { ...base, ...window, state: 'dueNow', plannedDate: rec?.customTargetDate };
    } else {
      // Rule 2: missing history isn't missed. Overdue only with history for this
      // vaccine, or when the window opened after tracking began.
      const counts = historyEntered || !before(start, trackedFrom);
      state = { ...base, ...window, state: counts ? 'overdue' : 'notEntered' };
    }
    out.push(state);
    if (wholeSeriesByPediatrician && rec?.status === 'notNeeded') seriesNotNeeded = true;
    if (finalFrom && !before(today, finalFrom) && ['upcoming', 'dueNow', 'overdue', 'notEntered', 'needsInfo', 'postponed'].includes(state.state)) {
      oneMoreTaken = true;
    }

    // Carry anchors to the next dose.
    if (state.state === 'received' && rec?.dateGiven) {
      receivedByDose.set(dose.dose, rec.dateGiven);
      anchor = rec.dateGiven;
      anchorDelayed = false;
      previousReceived = rec.dateGiven;
    } else {
      anchor = state.state === 'postponed' ? state.plannedDate : pushed ? start : undefined;
      anchorDelayed = state.state === 'postponed' || delayedByEarlier;
      previousReceived = undefined;
    }
    if (anchor) datesByDose.set(dose.dose, { date: anchor, delayed: anchorDelayed });
  }
  return { vaccineId: series.vaccineId, doses: olderCatchUp(series, out, input, historyEntered) };
}

/**
 * Catch-up with another product for older children (DTaP → Tdap or Td from 7 years; Table 2, `olderChildren` in the
 * data). Past the series' own catch-up age its missing doses are "no longer recommended"; this turns the first of them
 * into catch-up doses, as many as are still needed: the total (4 if the first dose was before the 1st birthday, else 3)
 * minus the doses already given. Each is 4 weeks after the previous dose, the last one 6 months. A catch-up dose is
 * due for 1 month from its start, then overdue (with history; rule 2 otherwise). The rest are not needed.
 */
function olderCatchUp(series: ScheduleSeries, doses: DoseState[], input: ScheduleInput, historyEntered: boolean): DoseState[] {
  const rule = series.olderChildren;
  if (!rule) return doses;
  const { today } = input;
  const dob = input.child.dateOfBirth;
  const trackedFrom = input.child.createdAt.slice(0, 10);
  const from = addAge(dob, rule.fromAge);
  if (before(today, from) || !before(today, addAge(dob, { value: rule.through.value + 1, unit: rule.through.unit }))) return doses;

  const given = doses
    .filter((d) => d.state === 'received' && d.record?.dateGiven)
    .map((d) => d.record!.dateGiven!)
    .sort(compareISO);
  const total = given[0] && before(given[0], addAge(dob, rule.totalDoses.firstDoseBefore)) ? rule.totalDoses.ifBefore : rule.totalDoses.otherwise;
  let remaining = total - given.length;
  let anchor = given.at(-1);
  return doses.map((d) => {
    if (d.state !== 'noLongerRecommended') return d;
    // Beyond the doses still needed: not needed (rather than past the age limit).
    if (remaining <= 0) return { ...d, ageLimit: undefined, state: 'notNeeded' as const };
    const start = anchor ? max(from, addAge(anchor, remaining === 1 ? rule.finalInterval : rule.interval)) : from;
    const overdue = addAge(start, ONE_MONTH);
    remaining -= 1;
    anchor = start; // the next catch-up dose follows this one
    const state = before(today, start)
      ? 'upcoming'
      : before(today, overdue)
        ? 'dueNow'
        : historyEntered || !before(start, trackedFrom)
          ? 'overdue'
          : 'notEntered';
    return { ...d, ageLimit: undefined, state, windowStart: start, windowEnd: addDays(overdue, -1), overdueDate: overdue, olderCatchUp: true };
  });
}

// ---------------------------------------------------------------- seasonal

function inSeason(today: string, season: { startMonth: number; endMonth: number }): boolean {
  const m = Number(today.slice(5, 7));
  return season.startMonth <= season.endMonth ? m >= season.startMonth && m <= season.endMonth : m >= season.startMonth || m <= season.endMonth;
}

function seasonStart(today: string, startMonth: number): string {
  const y = Number(today.slice(0, 4));
  const m = Number(today.slice(5, 7));
  const year = m >= startMonth ? y : y - 1;
  return `${year}-${String(startMonth).padStart(2, '0')}-01`;
}

/** Rule 8: seasonal and conditional vaccines never make a child overdue. */
function computeSeasonal(input: ScheduleInput): SeasonalState[] {
  const { schedule, today, doses } = input;
  const dob = input.child.dateOfBirth;
  const out: SeasonalState[] = [];
  const fluSeason = schedule.annual.find((a) => a.season)?.season ?? { startMonth: 8, endMonth: 5 };

  for (const a of schedule.annual) {
    if (before(today, addAge(dob, a.startAge))) {
      out.push({ vaccineId: a.vaccineId, kind: 'annual', state: 'notYetEligible' });
      continue;
    }
    const routine = !a.routineThrough || before(today, addAge(dob, { value: a.routineThrough.value + 1, unit: a.routineThrough.unit }));
    if (!routine) {
      out.push({ vaccineId: a.vaccineId, kind: 'annual', state: 'askPediatrician' });
      continue;
    }
    const season = a.season ?? fluSeason;
    const since = seasonStart(today, season.startMonth);
    const gotThisSeason = doses.some((d) => d.vaccineId === a.vaccineId && d.status === 'received' && d.dateGiven && !before(d.dateGiven, since));
    out.push({
      vaccineId: a.vaccineId,
      kind: 'annual',
      state: gotThisSeason ? 'received' : inSeason(today, season) ? 'dueThisSeason' : 'outOfSeason',
    });
  }

  for (const c of schedule.conditional) {
    const recorded = doses.some((d) => d.vaccineId === c.vaccineId);
    // RSV antibody: infants (and a second season through 19 months); MenB: from 16; others only if recorded.
    const relevant =
      recorded ||
      (c.vaccineId === 'rsv-mab' && before(today, addAge(dob, { value: 20, unit: 'months' }))) ||
      (c.vaccineId === 'menb' && !before(today, addAge(dob, { value: 16, unit: 'years' })));
    if (relevant) out.push({ vaccineId: c.vaccineId, kind: 'conditional', state: 'askPediatrician' });
  }
  return out;
}

// ---------------------------------------------------------------- catch-up

/**
 * Next dates for missed doses: only doses whose range has ended (overdue),
 * chained by minimum intervals from the last received dose (rule 1).
 */
function computeCatchUp(series: SeriesState[], input: ScheduleInput): CatchUpItem[] {
  const dob = input.child.dateOfBirth;
  const items: CatchUpItem[] = [];
  for (const s of series) {
    const data = input.schedule.series.find((x) => x.vaccineId === s.vaccineId)!;
    let anchor: string | undefined;
    for (const d of s.doses) {
      const dose = data.doses.find((x) => x.dose === d.doseNumber)!;
      if (d.state === 'received' && d.record?.dateGiven) {
        anchor = d.record.dateGiven;
        continue;
      }
      if (d.state !== 'overdue') continue;
      if (d.olderCatchUp) {
        // Its own catch-up timing (already spaced from the previous dose).
        const earliest = max(input.today, d.windowStart!);
        items.push({ vaccineId: s.vaccineId, doseNumber: d.doseNumber, earliestDate: earliest, olderCatchUp: true });
        anchor = earliest;
        continue;
      }
      let earliest = input.today;
      if (dose.minimumAge) earliest = max(earliest, addAge(dob, dose.minimumAge));
      if (anchor && dose.minimumIntervalFromPrevious) earliest = max(earliest, addAge(anchor, dose.minimumIntervalFromPrevious));
      items.push({ vaccineId: s.vaccineId, doseNumber: d.doseNumber, earliestDate: earliest });
      anchor = earliest; // the next missed dose follows this one
    }
  }
  return items.sort((a, b) => compareISO(a.earliestDate, b.earliestDate));
}

// ---------------------------------------------------------------- public

export function computeChildSchedule(input: ScheduleInput): ChildSchedule {
  const series = input.schedule.series.map((s) => computeSeries(s, input));
  const all = series.flatMap((s) => s.doses);
  const soon = addDays(input.today, DUE_SOON_DAYS);

  const counts = {
    received: all.filter((d) => d.state === 'received').length,
    due: all.filter((d) => d.state === 'dueNow').length,
    overdue: all.filter((d) => d.state === 'overdue').length,
    needsInfo: all.filter((d) => d.state === 'needsInfo').length,
  };
  const dueSoon = counts.due > 0 || all.some((d) => d.state === 'upcoming' && d.windowStart && !before(soon, d.windowStart));

  // Precedence: overdue > needsInfo > dueSoon > onTrack.
  const status: ChildStatus = counts.overdue ? 'overdue' : counts.needsInfo ? 'needsInfo' : dueSoon ? 'dueSoon' : 'onTrack';

  return {
    today: input.today,
    series,
    seasonal: computeSeasonal(input),
    status,
    timingStatus: counts.overdue ? 'overdue' : dueSoon ? 'dueSoon' : 'onTrack',
    counts,
    catchUp: computeCatchUp(series, input),
    invalidDoses: all.filter((d) => d.issues.length > 0),
  };
}

/** Vaccines due at a given date, e.g. the next appointment (used by Visit Prep). */
export function dosesDueAt(input: Omit<ScheduleInput, 'today'>, date: string): DoseState[] {
  return computeChildSchedule({ ...input, today: date })
    .series.flatMap((s) => s.doses)
    .filter((d) => d.state === 'dueNow' || d.state === 'overdue');
}

export type AppointmentType = 'checkup' | 'seasonal';

/** Appointment types a vaccine is offered at: series are given at checkups; annual and conditional vaccines say in the data. */
export function appointmentTypesFor(schedule: ScheduleInput['schedule'], vaccineId: string): AppointmentType[] {
  const extra = [...schedule.annual, ...schedule.conditional].find((a) => a.vaccineId === vaccineId);
  return extra ? extra.appointmentTypes : ['checkup'];
}

/**
 * Vaccines likely offered at an appointment on `date` (Visit Prep): series doses due or overdue then (checkups only),
 * plus seasonal vaccines due that season that are offered at this type of appointment. Without a type, everything.
 */
export function vaccinesForAppointment(
  input: Omit<ScheduleInput, 'today'>,
  date: string,
  type?: AppointmentType,
): { doses: DoseState[]; seasonal: SeasonalState[] } {
  const at = computeChildSchedule({ ...input, today: date });
  const offered = (vaccineId: string) => !type || appointmentTypesFor(input.schedule, vaccineId).includes(type);
  return {
    doses: at.series.flatMap((s) => s.doses).filter((d) => (d.state === 'dueNow' || d.state === 'overdue') && offered(d.vaccineId)),
    seasonal: at.seasonal.filter((x) => x.state === 'dueThisSeason' && offered(x.vaccineId)),
  };
}
