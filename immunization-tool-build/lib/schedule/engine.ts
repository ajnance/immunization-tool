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
import type { DoseOverride, ScheduleData, ScheduleDose, ScheduleSeries } from '@/lib/data/schemas';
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

/** Number of doses in the series (rotavirus: 2 or 3 by product; unknown → the data's default; else routineDoses). */
function seriesLength(series: ScheduleSeries): number {
  return series.seriesVariants?.defaultIfUnknown ?? series.routineDoses ?? series.doses.length;
}

/** Given (month and year, stored as the 1st) at or after an age: from that age's month. */
const givenFromAge = (date: string, dob: string, age: Age) => !before(date, monthStart(addAge(dob, age)));

/** A dose's timing with a rule's replacement (lateStart): a window of the other kind clears the dose's own. */
function applyOverride(dose: ScheduleDose, o: DoseOverride | undefined): ScheduleDose {
  if (!o) return dose;
  return {
    ...dose,
    ...(o.window ? { windowRelativeToPrevious: undefined, overdueRelativeToPrevious: undefined } : {}),
    ...(o.windowRelativeToPrevious ? { window: null, overdueFrom: null } : {}),
    ...o,
  };
}

/** The minimum interval from the previous dose for a dose given on `date` (shorter from an age: varicella 2 at 13+). */
function intervalFor(dose: ScheduleDose, dob: string, date: string): Age | undefined {
  if (dose.minimumIntervalFromAge && givenFromAge(date, dob, dose.minimumIntervalFromAge.fromAge)) return dose.minimumIntervalFromAge.interval;
  return dose.minimumIntervalFromPrevious;
}

/** Earliest date after `anchor` (the previous dose) by the minimum interval, or the shorter one once the child reaches its age. */
function earliestAfter(dose: ScheduleDose, dob: string, anchor: string): string | undefined {
  if (!dose.minimumIntervalFromPrevious) return undefined;
  const regular = addAge(anchor, dose.minimumIntervalFromPrevious);
  const alt = dose.minimumIntervalFromAge;
  if (!alt) return regular;
  const shorter = max(addAge(anchor, alt.interval), addAge(dob, alt.fromAge));
  return before(shorter, regular) ? shorter : regular;
}

/** The late-start rule (lateStart) that applies for a dose 1 given on `firstGiven`. */
function lateStartFor(series: ScheduleSeries, dob: string, firstGiven: string | undefined) {
  if (!firstGiven) return undefined;
  return series.lateStart?.find(
    (r) => givenFromAge(firstGiven, dob, r.firstDoseFrom) && (!r.firstDoseBefore || !givenFromAge(firstGiven, dob, r.firstDoseBefore)),
  );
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
  // A late start's shorter series, a dose that can be the last one (Hib 3, IPV 3), Tdap (a DTaP by mistake at 10+ is the booster).
  if (series.lateStart?.some((r) => doseNumber > r.totalDoses)) return true;
  if (series.doses.some((d) => d.finalFromAge && d.dose < doseNumber)) return true;
  if (series.catchUpFor) return true;
  // DTaP doses beyond the fewest an older child's Td/Tdap catch-up can need (4 and 5).
  const catchUp = catchUpSeriesFor(schedule, vaccineId)?.catchUpFor;
  return !!catchUp && doseNumber > Math.min(catchUp.totalDoses.ifBefore, catchUp.totalDoses.otherwise);
}

/**
 * Rule 3: problems with a recorded date. `countsFromAge` (the series', MenACWY and Tdap): a dose before it doesn't count.
 * The interval is the dose's own, shorter from an age (varicella 2 at 13+), the final dose's when given at or after
 * its age (finalFromAge), and only flagged below countsIfIntervalAtLeast (a dose given early by mistake that counts).
 */
export function checkDoseDate(args: {
  dateGiven: string;
  dob: string;
  today: string;
  dose: ScheduleDose;
  previousDate?: string;
  countsFromAge?: Age;
}): DoseIssue[] {
  const { dateGiven, dob, today, dose, previousDate, countsFromAge } = args;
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
  const finalNow = dose.finalFromAge && givenFromAge(dateGiven, dob, dose.finalFromAge.age);
  const interval = finalNow ? dose.finalFromAge!.minimumIntervalFromPrevious : intervalFor(dose, dob, dateGiven);
  if (previousDate && interval) {
    const from = monthStart(previousDate);
    const needed = addAge(from, interval);
    const counts = dose.countsIfIntervalAtLeast ? addAge(from, dose.countsIfIntervalAtLeast) : needed;
    if (before(last, before(counts, needed) ? counts : needed)) issues.push('intervalTooShort');
  }
  if (countsFromAge && !issues.includes('beforeBirth') && !givenFromAge(dateGiven, dob, countsFromAge)) issues.push('doesNotCount');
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

  // countsFromAge (MenACWY, Tdap): leading doses given before that age don't count. They're shown first, flagged, and
  // the series' doses follow them: record dose number = data dose number + shift.
  const out: DoseState[] = [];
  let shift = 0;
  if (series.countsFromAge) {
    for (;;) {
      const r = recordFor(records, shift + 1);
      if (r?.status !== 'received' || !r.dateGiven || givenFromAge(r.dateGiven, dob, series.countsFromAge)) break;
      shift += 1;
      const rule = series.doses[0];
      const issues = checkDoseDate({ dateGiven: r.dateGiven, dob, today, dose: rule, countsFromAge: series.countsFromAge });
      out.push({ vaccineId: series.vaccineId, doseNumber: shift, label: rule.label, rule, record: r, issues, state: 'received' });
    }
  }
  const recFor = (n: number) => recordFor(records, n + shift);

  const first = recFor(1);
  const hasFirstDose = first?.status === 'received';
  const past = pastCatchUp(series, dob, today, hasFirstDose);
  // lateStart (Hib, PCV, HPV): another series length and timing by the age at dose 1.
  const late = lateStartFor(series, dob, hasFirstDose ? first?.dateGiven : undefined);
  const routine = seriesLength(series);
  let length = late?.totalDoses ?? routine;
  // lastDoseFromAge (IPV): every routine dose given, all before that age → one more dose.
  let extraDose = false;
  if (series.lastDoseFromAge && series.doses.some((d) => d.dose === length + 1)) {
    const given = Array.from({ length }, (_, i) => recFor(i + 1));
    if (given.every((r) => r?.status === 'received' && r.dateGiven && !givenFromAge(r.dateGiven, dob, series.lastDoseFromAge!))) {
      extraDose = true;
      length += 1;
    }
  }

  // Anchor for minimum intervals: the previous dose's received date, its postponed target, or (when a delay
  // earlier in the series pushed it back) its new earliest date. So one delay moves every dose after it.
  let anchor: string | undefined;
  // Whether that anchor comes from a delay (a Delayed dose, or a dose a delay moved), not a received date.
  let anchorDelayed = false;
  // Each earlier dose's date for per-vaccine spacing rules (minimumIntervalFromDose): received, Delayed or moved.
  const datesByDose = new Map<number, { date: string; delayed: boolean }>();
  // For doses timed from the previous dose: its received date only.
  let previousReceived: string | undefined;
  // Received dates by (data) dose number, for the not-needed rules.
  const receivedByDose = new Map<number, string>();
  // finalDoseFromAge (Hib, PCV): once the child is that age, only one more missing dose is needed.
  const finalFrom = series.finalDoseFromAge ? addAge(dob, series.finalDoseFromAge) : undefined;
  let oneMoreTaken = false;
  // finalFromAge on a dose (Hib 3, IPV 3): once it's the last dose, the later ones aren't needed.
  let finalTaken = false;
  // Whole-series not needed by the pediatrician (varicella with evidence of immunity): once one dose is recorded so.
  const wholeSeriesByPediatrician = !!series.notNeededByPediatrician && !series.notNeededByPediatrician.doses;
  let seriesNotNeeded = false;

  for (const dataDose of series.doses.filter((d) => d.dose <= Math.max(length, routine))) {
    const doseNumber = dataDose.dose + shift;
    const rec = recFor(dataDose.dose);
    let dose = applyOverride(
      dataDose,
      late?.doses.find((o) => o.dose === dataDose.dose),
    );
    // finalFromAge: given at or after the age, or still to come once the child is that age (with history).
    const finalAge = dose.finalFromAge && addAge(dob, dose.finalFromAge.age);
    const finalCandidate =
      !!finalAge &&
      (rec?.status === 'received' && rec.dateGiven
        ? givenFromAge(rec.dateGiven, dob, dose.finalFromAge!.age)
        : historyEntered && !before(today, finalAge) && (!rec || rec.status === 'postponed' || rec.status === 'planned'));
    if (finalCandidate) dose = { ...dose, minimumIntervalFromPrevious: dose.finalFromAge!.minimumIntervalFromPrevious };
    const base: Pick<DoseState, 'vaccineId' | 'doseNumber' | 'label' | 'record' | 'issues' | 'rule'> = {
      vaccineId: series.vaccineId,
      doseNumber,
      label: dose.label,
      rule: dose,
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
    const afterPrevious = anchor && earliestAfter(dose, dob, anchor);
    if (afterPrevious) limits.push({ date: afterPrevious, delayed: anchorDelayed });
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
    // one before), MenACWY 2 after a first dose at 16; Hib / PCV after any dose at 15 / 24 months; after a dose that
    // was the last one (finalFromAge); beyond a late start's shorter series.
    // Given dates are month and year only (the 1st), so "at or after" an age counts from that age's month.
    const notNeededByGiven = (() => {
      if (finalTaken || dataDose.dose > length) return true;
      const prev = receivedByDose.get(dose.dose - 1);
      const r = dose.notNeededIf;
      if (r && prev && givenFromAge(prev, dob, r.previousDoseGivenFromAge)) {
        const ref = r.previousDoseAfterDose && receivedByDose.get(r.previousDoseAfterDose.dose);
        if (!r.previousDoseAfterDose || (ref && !before(prev, monthStart(addAge(ref, r.previousDoseAfterDose.interval))))) return true;
      }
      return !!finalFrom && [...receivedByDose.values()].some((d) => !before(d, monthStart(finalFrom)));
    })();

    let state: DoseState;
    if (rec?.status === 'received') {
      let issues = rec.dateGiven ? checkDoseDate({ dateGiven: rec.dateGiven, dob, today, dose, previousDate: previousReceived }) : [];
      // IPV: with one more dose to come, this one isn't the final dose, so its minimum age (4 years, for the final dose) doesn't apply.
      if (extraDose && dataDose.dose === routine) issues = issues.filter((i) => i !== 'beforeMinimumAge');
      state = { ...base, ...window, state: 'received', issues };
    } else if (doseNumber >= exemptFrom || rec?.status === 'exemption') {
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
    if (finalCandidate) {
      // Received: the last dose if spaced right. Still to come: it will be.
      finalTaken =
        state.state === 'received' ? !state.issues.includes('intervalTooShort') : ['upcoming', 'dueNow', 'overdue', 'postponed'].includes(state.state);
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
  return { vaccineId: series.vaccineId, doses: markReplaced(series, out, input) };
}

/** The series whose `catchUpFor` covers this vaccine (Tdap for DTaP), if any. */
function catchUpSeriesFor(schedule: ScheduleData, vaccineId: string): ScheduleSeries | undefined {
  return schedule.series.find((s) => s.catchUpFor?.vaccineId === vaccineId);
}

/**
 * From 7 years (Table 2's Td/Tdap row), DTaP's missing doses are given as Td or Tdap: say so on as many as the catch-up
 * still needs (4 doses in all if the first DTaP dose was before the 1st birthday, else 3); the rest aren't needed.
 */
function markReplaced(series: ScheduleSeries, doses: DoseState[], input: ScheduleInput): DoseState[] {
  const rule = catchUpSeriesFor(input.schedule, series.vaccineId)?.catchUpFor;
  const dob = input.child.dateOfBirth;
  if (
    !rule ||
    before(input.today, addAge(dob, rule.fromAge)) ||
    !before(input.today, addAge(dob, { value: rule.through.value + 1, unit: rule.through.unit }))
  ) {
    return doses;
  }
  const given = doses
    .filter((d) => d.state === 'received' && d.record?.dateGiven)
    .map((d) => d.record!.dateGiven!)
    .sort(compareISO);
  const total = given[0] && before(given[0], addAge(dob, rule.totalDoses.firstDoseBefore)) ? rule.totalDoses.ifBefore : rule.totalDoses.otherwise;
  let needed = total - given.length;
  return doses.map((d) => {
    if (d.state !== 'noLongerRecommended') return d;
    needed -= 1;
    return needed >= 0 ? { ...d, ageLimit: 'replaced' as const } : { ...d, ageLimit: undefined, state: 'notNeeded' as const };
  });
}

const RECORD_STATE: Partial<Record<DoseRecord['status'], DoseState['state']>> = {
  notSure: 'needsInfo',
  postponed: 'postponed',
  declined: 'declined',
  notGiven: 'notGiven',
  notNeeded: 'notNeeded',
  exemption: 'exempt',
};

/**
 * The Tdap series (`catchUpFor`, Table 2's Td/Tdap row): Td/Tdap catch-up doses for a child 7 or older behind on DTaP,
 * then the 11–12 booster. Doses needed in all = 4 if the first DTaP dose was before the 1st birthday, else 3, minus
 * the DTaP doses given (a DTaP by mistake at 7+ counts); at most one per DTaP dose that's now replaced. Td and Tdap
 * records given at 7 or older fill the catch-up doses in date order; the first Tdap at 10 or older (one of them or
 * not), or a DTaP by mistake then, is the booster. The app works this out from the dates, so a record's dose number
 * doesn't matter. Other entries (Not sure, Delayed, Declined…) apply to the missing doses in order. A missing catch-up
 * dose is due for 1 month from its start (4 weeks after the previous dose, the last 6 months), then overdue (Not
 * entered with no DTaP, Td or Tdap history: rule 2). While one is due or overdue, the next is spaced from today. Td or Tdap given at 7–9 beyond the catch-up doesn't count.
 */
function computeTdFamily(series: ScheduleSeries, input: ScheduleInput, target: SeriesState | undefined): SeriesState {
  const rule = series.catchUpFor!;
  const { today } = input;
  const dob = input.child.dateOfBirth;
  const trackedFrom = input.child.createdAt.slice(0, 10);
  const ids = [series.vaccineId, ...rule.alsoRecordedAs];
  const records = input.doses.filter((d) => ids.includes(d.vaccineId));
  const isGiven = (r: DoseRecord) => r.status === 'received' && !!r.dateGiven;
  const received = records.filter(isGiven).sort((a, b) => compareISO(a.dateGiven!, b.dateGiven!) || a.doseNumber - b.doseNumber);
  // Entries other than Received, in the order they were numbered: they apply to the missing doses in turn.
  const others = records.filter((r) => !isGiven(r)).sort((a, b) => a.doseNumber - b.doseNumber || compareISO(a.createdAt, b.createdAt));
  const nextNumber = Math.max(0, ...records.filter((r) => r.vaccineId === series.vaccineId).map((r) => r.doseNumber)) + 1;
  const newLink = { vaccineId: series.vaccineId, doseNumber: nextNumber };
  const linkOf = (r: DoseRecord) => ({ vaccineId: r.vaccineId, doseNumber: r.doseNumber });
  const exempt = (vaccineId: string) => input.exemptions.some((e) => e.vaccineId === vaccineId);
  const pastThrough = (through: Age) => !before(today, addAge(dob, { value: through.value + 1, unit: through.unit }));

  const targetGiven = (target?.doses ?? []).filter((d) => d.state === 'received' && d.record?.dateGiven).map((d) => d.record!.dateGiven!);
  const firstTarget = [...targetGiven].sort(compareISO)[0];
  const historyEntered = received.length > 0 || targetGiven.length > 0;
  const fromDate = addAge(dob, rule.fromAge);
  const replaced = (target?.doses ?? []).filter((d) => d.state === 'noLongerRecommended' && !before(today, fromDate)).length;
  const total = firstTarget && before(firstTarget, addAge(dob, rule.totalDoses.firstDoseBefore)) ? rule.totalDoses.ifBefore : rule.totalDoses.otherwise;
  const slots = Math.min(replaced, Math.max(0, total - targetGiven.length));

  const out: DoseState[] = [];
  const pool = received.filter((r) => givenFromAge(r.dateGiven!, dob, rule.fromAge));
  const used = new Set<DoseRecord>();
  let anchor = [...targetGiven].sort(compareISO).at(-1);
  const catchUpRule = (n: number, last: boolean): ScheduleDose => ({
    dose: n,
    label: series.doses[0].label,
    window: { start: rule.fromAge, end: rule.through },
    overdueFrom: { value: rule.through.value + 1, unit: rule.through.unit },
    minimumAge: rule.fromAge,
    minimumIntervalFromPrevious: last ? rule.finalInterval : rule.interval,
  });

  for (let i = 0; i < slots; i += 1) {
    const dose = catchUpRule(i + 1, i === slots - 1);
    const base = { vaccineId: series.vaccineId, doseNumber: out.length + 1, label: dose.label, rule: dose, olderCatchUp: true as const };
    const rec = pool[i];
    if (rec) {
      used.add(rec);
      const issues = checkDoseDate({ dateGiven: rec.dateGiven!, dob, today, dose, previousDate: anchor });
      out.push({ ...base, record: rec, link: linkOf(rec), issues, state: 'received' });
      anchor = rec.dateGiven;
      continue;
    }
    const start = anchor ? max(fromDate, addAge(anchor, dose.minimumIntervalFromPrevious!)) : fromDate;
    const overdue = addAge(start, ONE_MONTH);
    const window = { windowStart: start, windowEnd: addDays(overdue, -1), overdueDate: overdue };
    const other = others.shift();
    let state: DoseState['state'];
    if (exempt(rule.vaccineId) || exempt(series.vaccineId)) state = 'exempt';
    else if (other && RECORD_STATE[other.status]) state = RECORD_STATE[other.status]!;
    else if (pastThrough(rule.through)) state = 'noLongerRecommended';
    else if (before(today, start)) state = 'upcoming';
    else if (before(today, overdue)) state = 'dueNow';
    else state = historyEntered || !before(start, trackedFrom) ? 'overdue' : 'notEntered';
    const plannedDate = other?.status === 'postponed' ? other.postponedUntil : other?.customTargetDate;
    out.push({
      ...base,
      ...window,
      record: other,
      link: other ? linkOf(other) : newLink,
      issues: [],
      state,
      ...(plannedDate ? { plannedDate } : {}),
      ...(state === 'noLongerRecommended' ? { ageLimit: 'remaining' as const } : {}),
    });
    // A dose that's due but still missing can't be given before today, so the next one is spaced from today at the
    // earliest: only the first missing dose is ever overdue.
    if (state === 'postponed' && plannedDate) anchor = plannedDate;
    else anchor = state === 'dueNow' || state === 'overdue' ? max(start, today) : start;
  }

  // The booster: the first Tdap at 10 or older (also a catch-up dose or not); a DTaP given by mistake then counts too.
  const boosterRule = series.doses[0];
  const booster = received.find((r) => r.vaccineId === series.vaccineId && givenFromAge(r.dateGiven!, dob, rule.boosterFromAge));
  const boosterByTarget = targetGiven.some((d) => givenFromAge(d, dob, rule.boosterFromAge));

  // Td or Tdap records that aren't a catch-up dose or the booster: shown as given; at 7–9 (or younger) they don't count.
  for (const r of received) {
    if (used.has(r) || r === booster) continue;
    const issues = checkDoseDate({ dateGiven: r.dateGiven!, dob, today, dose: boosterRule });
    if (!givenFromAge(r.dateGiven!, dob, rule.boosterFromAge) && !issues.includes('beforeMinimumAge')) issues.push('doesNotCount');
    out.push({
      vaccineId: series.vaccineId,
      doseNumber: out.length + 1,
      label: boosterRule.label,
      rule: boosterRule,
      record: r,
      link: linkOf(r),
      issues,
      state: 'received',
    });
  }

  const base = { vaccineId: series.vaccineId, doseNumber: out.length + 1, label: boosterRule.label, rule: boosterRule };
  const start = addAge(dob, boosterRule.window!.start);
  const overdue = addAge(dob, boosterRule.overdueFrom!);
  const window = { windowStart: start, windowEnd: addDays(overdue, -1), overdueDate: overdue, scheduledStart: start };
  if (booster) {
    out.push({
      ...base,
      ...window,
      record: booster,
      link: linkOf(booster),
      issues: checkDoseDate({ dateGiven: booster.dateGiven!, dob, today, dose: boosterRule }),
      state: 'received',
    });
  } else {
    const other = others.shift();
    let state: DoseState['state'];
    if (boosterByTarget) state = 'notNeeded';
    else if (exempt(series.vaccineId)) state = 'exempt';
    else if (other && RECORD_STATE[other.status]) state = RECORD_STATE[other.status]!;
    else if (series.catchUpThrough && pastThrough(series.catchUpThrough)) state = 'noLongerRecommended';
    else if (before(today, start)) state = 'upcoming';
    else if (before(today, overdue)) state = 'dueNow';
    else state = received.length > 0 || !before(start, trackedFrom) ? 'overdue' : 'notEntered';
    const plannedDate = other?.status === 'postponed' ? other.postponedUntil : other?.customTargetDate;
    out.push({
      ...base,
      ...window,
      record: other,
      link: other ? linkOf(other) : newLink,
      issues: [],
      state,
      ...(plannedDate ? { plannedDate } : {}),
      ...(state === 'noLongerRecommended' ? { ageLimit: received.length > 0 ? ('remaining' as const) : ('start' as const) } : {}),
    });
  }
  return { vaccineId: series.vaccineId, doses: out };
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
    const given = doses
      .filter((d) => d.vaccineId === a.vaccineId && d.status === 'received' && d.dateGiven)
      .map((d) => d.dateGiven!)
      .sort(compareISO);
    const thisSeason = given.filter((d) => !before(d, since));
    // twoDoses (flu, COVID-19): young children with too few earlier doses (none recorded counts as none) need 2.
    let needed = 1;
    if (a.twoDoses) {
      const cut = `${since.slice(0, 4)}-${String(a.twoDoses.priorBeforeMonth).padStart(2, '0')}-01`;
      const prior = given.filter((d) => before(d, cut)).length;
      if (before(thisSeason[0] ?? today, addAge(dob, a.twoDoses.underAge)) && prior < a.twoDoses.fewerThanPriorDoses) needed = 2;
    }
    const dose = needed > 1 && thisSeason.length < needed ? { dose: { number: thisSeason.length + 1, of: needed } } : {};
    if (thisSeason.length >= needed) {
      out.push({ vaccineId: a.vaccineId, kind: 'annual', state: 'received' });
    } else if (thisSeason.length === 0) {
      out.push({ vaccineId: a.vaccineId, kind: 'annual', state: inSeason(today, season) ? 'dueThisSeason' : 'outOfSeason', ...dose });
    } else {
      // Dose 2: due once the interval after dose 1 has passed (even if the season has ended by then).
      const next = addAge(thisSeason.at(-1)!, a.twoDoses!.interval);
      out.push(
        before(today, next)
          ? { vaccineId: a.vaccineId, kind: 'annual', state: 'upcoming', nextDoseFrom: next, ...dose }
          : { vaccineId: a.vaccineId, kind: 'annual', state: 'dueThisSeason', ...dose },
      );
    }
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
    let anchor: string | undefined;
    for (const d of s.doses) {
      const dose = d.rule;
      if (d.state === 'received' && d.record?.dateGiven) {
        anchor = d.record.dateGiven;
        continue;
      }
      if (d.state !== 'overdue') continue;
      if (d.olderCatchUp) {
        // Its own catch-up timing (already spaced from the previous dose).
        const earliest = max(input.today, d.windowStart!);
        items.push({ vaccineId: s.vaccineId, doseNumber: d.doseNumber, earliestDate: earliest, olderCatchUp: true, ...(d.link ? { link: d.link } : {}) });
        anchor = earliest;
        continue;
      }
      let earliest = input.today;
      if (dose.minimumAge) earliest = max(earliest, addAge(dob, dose.minimumAge));
      const afterPrevious = anchor && earliestAfter(dose, dob, anchor);
      if (afterPrevious) earliest = max(earliest, afterPrevious);
      items.push({ vaccineId: s.vaccineId, doseNumber: d.doseNumber, earliestDate: earliest });
      anchor = earliest; // the next missed dose follows this one
    }
  }
  return items.sort((a, b) => compareISO(a.earliestDate, b.earliestDate));
}

// ---------------------------------------------------------------- public

export function computeChildSchedule(input: ScheduleInput): ChildSchedule {
  // Td/Tdap (catchUpFor) after the vaccine it catches up (DTaP), whose doses it needs.
  const own = input.schedule.series.map((s) => (s.catchUpFor ? undefined : computeSeries(s, input)));
  const series = input.schedule.series.map(
    (s, i) =>
      own[i] ??
      computeTdFamily(
        s,
        input,
        own.find((x) => x?.vaccineId === s.catchUpFor!.vaccineId),
      ),
  );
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

/**
 * The record a dose opens in Dose Edit: its own vaccine and number, or (Tdap: catch-up and booster are matched to Td
 * and Tdap records by date) the record it was matched to, or the next new Tdap record.
 */
export function doseTarget(d: Pick<DoseState, 'vaccineId' | 'doseNumber' | 'link'>): { vaccineId: string; doseNumber: number } {
  return d.link ?? { vaccineId: d.vaccineId, doseNumber: d.doseNumber };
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
