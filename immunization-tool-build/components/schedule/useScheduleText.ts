'use client';
// Words for schedule data: vaccine names, age windows ("6–18 months"), and
// dose/seasonal state labels. All copy comes from messages/*.json and the
// catalog (SPEC.md §8); thresholds come from data/schedule.
import { useLocale, useTranslations } from 'next-intl';
import type { Locale } from '@/lib/api/schemas';
import { getVaccine, schedule } from '@/lib/data';
import type { Age } from '@/lib/dates';
import { formatDate, formatMonthYear } from '@/lib/i18n';
import type { DoseState, SeasonalStateKind } from '@/lib/schedule';

function doseData(vaccineId: string, doseNumber: number) {
  return schedule.series.find((s) => s.vaccineId === vaccineId)?.doses.find((d) => d.dose === doseNumber);
}

export function useScheduleText() {
  const t = useTranslations();
  const locale = useLocale() as Locale;

  const age = (a: Age) => (a.value === 0 ? t('ages.birth') : t(`age.${a.unit}`, { count: a.value }));
  const range = (s: Age, e: Age) => {
    if (s.value === e.value && s.unit === e.unit) return age(s);
    if (s.unit === e.unit && s.value > 0) return t('ages.range', { start: s.value, end: t(`age.${e.unit}`, { count: e.value }) });
    return t('ages.rangeMixed', { start: age(s), end: age(e) });
  };

  /**
   * Short label for a dose's state, with its date where it has one. Past the
   * age limit, it names the child when `childName` is given.
   */
  const stateText = (d: DoseState, childName?: string): string => {
    switch (d.state) {
      case 'noLongerRecommended':
        if (!childName) return t('doseState.noLongerRecommended');
        return d.ageLimit === 'remaining' ? t('doseState.pastAgeLimitRemaining', { name: childName }) : t('doseState.pastAgeLimitStart', { name: childName });
      case 'received':
        // Given dates are month and year only.
        return d.record?.dateGiven ? t('doseState.receivedOn', { date: formatMonthYear(d.record.dateGiven, locale) }) : t('doseState.received');
      case 'upcoming':
        if (d.plannedDate) return t('doseState.plannedFor', { date: formatDate(d.plannedDate, locale) });
        // Moved back by an earlier dose's delay: same wording as a Delayed dose, "Delayed to March 2027"
        // (month and year: there may be no appointment yet).
        if (d.delayedByEarlier && d.windowStart) return t('doseState.postponedTo', { date: formatMonthYear(d.windowStart, locale) });
        // Computed from the birth date: month and year only, so the birth day isn't revealed.
        return d.windowStart ? t('doseState.upcomingFrom', { date: formatMonthYear(d.windowStart, locale) }) : t('doseState.upcoming');
      case 'postponed':
        // Delayed dates are month and year only (that's all the form asks for).
        return d.plannedDate ? t('doseState.postponedTo', { date: formatMonthYear(d.plannedDate, locale) }) : t('doseState.postponed');
      default:
        return t(`doseState.${d.state}`);
    }
  };

  /** "6–18 months", "2 months", "Birth", "6–12 months after dose 1". */
  const windowLabel = (vaccineId: string, doseNumber: number) => {
    const d = doseData(vaccineId, doseNumber);
    if (!d) return '';
    if (d.window) return range(d.window.start, d.window.end);
    if (d.windowRelativeToPrevious) {
      return t('ages.afterDose', { range: range(d.windowRelativeToPrevious.start, d.windowRelativeToPrevious.end), dose: doseNumber - 1 });
    }
    return '';
  };

  return {
    locale,
    vaccineName: (id: string) => getVaccine(id)?.name[locale] ?? id,
    vaccineShort: (id: string) => getVaccine(id)?.abbreviation ?? id,
    /** One-line "why": what the vaccine protects against. */
    vaccineWhy: (id: string) => getVaccine(id)?.protectsAgainst[locale] ?? '',
    windowLabel,
    /** For a dose timed from the previous dose: how long after it the window opens (from data/schedule). */
    relativeStart: (vaccineId: string, doseNumber: number): Age | undefined => doseData(vaccineId, doseNumber)?.windowRelativeToPrevious?.start,
    /** A dose's age window; an older child's catch-up dose (DTaP → Tdap or Td) says so instead of its regular age. */
    doseWindowLabel: (d: DoseState) => (d.olderCatchUp ? t('schedule.olderCatchUpWindow') : windowLabel(d.vaccineId, d.doseNumber)),
    doseLabel: (doseNumber: number) => t('schedule.dose', { n: doseNumber }),
    /** Short label for a dose's state (see stateText). */
    stateLabel: (d: DoseState, childName?: string): string => {
      // An older child's catch-up dose is given as another product: "Overdue · Tdap or Td".
      if (d.olderCatchUp) return t('doseState.asTdapTd', { state: stateText(d, childName) });
      return stateText(d, childName);
    },
    /** When a delayed dose (marked Delayed, or moved back by an earlier delay) will now be given; else undefined. */
    delayedDate: (d: DoseState) => (d.state === 'postponed' ? d.plannedDate : d.delayedByEarlier && d.state === 'upcoming' ? d.windowStart : undefined),
    /** The chip style for a dose: one moved back by an earlier delay looks Delayed. */
    chipState: (d: DoseState) => (d.delayedByEarlier && d.state === 'upcoming' ? ('postponed' as const) : d.state),
    seasonalLabel: (state: SeasonalStateKind) => t(`seasonal.${state}`),
    /** A full date (appointments and other dates with a day). Given and Delayed dates use monthYear. */
    date: (iso: string) => formatDate(iso, locale),
    /** A date computed from the birth date: month and year only. */
    monthYear: (iso: string) => formatMonthYear(iso, locale),
  };
}
