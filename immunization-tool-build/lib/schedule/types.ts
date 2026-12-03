// Output types for the schedule engine (SPEC.md §7). Pure data, no UI.
import type { DoseRecord } from '@/lib/api/schemas';
import type { ScheduleDose } from '@/lib/data/schemas';

export type DoseStateKind =
  | 'received'
  | 'dueNow' // window open: from its start through the day before overdueFrom
  | 'upcoming' // window opens in the future (or, for doses timed from a previous dose, not known yet)
  | 'overdue' // window fully ended, not received, and history exists or the window opened after tracking began
  | 'notEntered' // window ended before tracking began and there's no record; never counted as overdue
  | 'needsInfo' // caregiver isn't sure
  | 'postponed'
  | 'exempt'
  | 'notGiven'
  | 'declined' // the caregiver chose not to have this dose
  | 'notNeeded' // a catch-up rule makes it unnecessary (data/schedule `notNeeded`), or the caregiver recorded it so
  | 'noLongerRecommended'; // past the series' catch-up age (or rotavirus's maximum age)

/**
 * Problems with a recorded date (rule 3). Errors block saving; warnings ask the caregiver to check.
 * doesNotCount: given before the age the series counts from (MenACWY, Tdap: 10 years), so the series' doses follow it.
 */
export type DoseIssue = 'beforeBirth' | 'inFuture' | 'beforeMinimumAge' | 'intervalTooShort' | 'afterMaximumAge' | 'doesNotCount';
export const blockingIssues: ReadonlySet<DoseIssue> = new Set(['beforeBirth', 'inFuture']);

export interface DoseState {
  vaccineId: string;
  doseNumber: number;
  label: string;
  state: DoseStateKind;
  /**
   * The schedule data this dose follows, with any rule for this child applied (a late start's timing, a final dose's
   * spacing). Its `dose` is the data's dose number, which differs from doseNumber after doses that don't count.
   */
  rule: ScheduleDose;
  /** First day the dose is due (shifted later by a postponed or late previous dose). */
  windowStart?: string;
  /** Last day before it counts as overdue. */
  windowEnd?: string;
  /**
   * First day of its regular window from the schedule data, before any delay moved it: the age from the birth
   * date, or (for doses timed from the previous dose) from that dose's received date. Undefined when not known.
   */
  scheduledStart?: string;
  /** Day it becomes overdue. */
  overdueDate?: string;
  /** Caregiver's target: postponedUntil, or customTargetDate for an upcoming dose. */
  plannedDate?: string;
  /** Upcoming, but moved back by a delay earlier in the series (another dose marked Delayed): shown as Delayed. */
  delayedByEarlier?: boolean;
  record?: DoseRecord;
  /** Problems with the recorded date of a received dose. */
  issues: DoseIssue[];
  /**
   * A Td/Tdap catch-up dose for a child 7 or older behind on DTaP (Table 2's Td/Tdap row), on the Tdap series before
   * the booster. Its window is the catch-up timing.
   */
  olderCatchUp?: boolean;
  /**
   * For `noLongerRecommended`: past the age limit for starting the series, or for the doses left in it; `replaced`:
   * a DTaP dose missing at 7 or older, now given as Td or Tdap (the Tdap series' catch-up doses).
   */
  ageLimit?: 'start' | 'remaining' | 'replaced';
  /**
   * The record this dose opens in Dose Edit, when it isn't this vaccine and dose number: a Tdap series dose filled by a
   * Td record or another Tdap record (the app matches them by date), or the next new Tdap record for a missing one.
   */
  link?: { vaccineId: string; doseNumber: number };
}

export interface SeriesState {
  vaccineId: string;
  doses: DoseState[];
}

/** upcoming: dose 2 of 2 this season, before its interval after dose 1 has passed. */
export type SeasonalStateKind = 'dueThisSeason' | 'received' | 'outOfSeason' | 'notYetEligible' | 'askPediatrician' | 'upcoming';

/** Influenza, COVID-19 and conditional vaccines (RSV antibody, MenB…): never due or overdue in the AAP sense. */
export interface SeasonalState {
  vaccineId: string;
  kind: 'annual' | 'conditional';
  state: SeasonalStateKind;
  /** When the child needs 2 doses this season (twoDoses in the data): the dose that's next. */
  dose?: { number: number; of: number };
  /** For `upcoming`: the first day dose 2 can be given. */
  nextDoseFrom?: string;
}

export type ChildStatus = 'onTrack' | 'dueSoon' | 'overdue' | 'needsInfo';

export interface CatchUpItem {
  vaccineId: string;
  doseNumber: number;
  /** Earliest date it can be given: today, or later if a minimum age or interval requires. */
  earliestDate: string;
  /** A Td/Tdap catch-up dose (7 years or older). */
  olderCatchUp?: boolean;
  /** The record it opens in Dose Edit (DoseState.link). */
  link?: { vaccineId: string; doseNumber: number };
}

export interface ChildSchedule {
  today: string;
  series: SeriesState[];
  seasonal: SeasonalState[];
  status: ChildStatus;
  /** Status without Needs info (overdue > dueSoon > onTrack), for Home's card chip; needs info has its own chip there. */
  timingStatus: Exclude<ChildStatus, 'needsInfo'>;
  counts: { received: number; due: number; overdue: number; needsInfo: number };
  catchUp: CatchUpItem[];
  /** Received doses with a date problem (e.g. after a DOB change). */
  invalidDoses: DoseState[];
}
