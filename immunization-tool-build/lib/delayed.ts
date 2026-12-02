// Delayed vaccines (2b): when the AAP schedule recommends a dose, and how long a delay is. Pure, unit-tested.
import type { DoseRecord } from '@/lib/api/schemas';
import { schedule } from '@/lib/data';
import { addAge, ageBetween, compareISO } from '@/lib/dates';

/**
 * When the AAP schedule recommends this dose: from the birth date; or, for doses timed from the previous dose,
 * from that dose's given date, else from when the schedule recommends that previous dose.
 */
export function recommendedDate(vaccineId: string, n: number, dob: string, doses: DoseRecord[]): { iso: string; fromBirth: boolean } | undefined {
  const sd = schedule.series.find((x) => x.vaccineId === vaccineId)?.doses.find((d) => d.dose === n);
  if (!sd) return undefined;
  if (sd.window) return { iso: addAge(dob, sd.window.start), fromBirth: true };
  if (!sd.windowRelativeToPrevious || n < 2) return undefined;
  const prev = doses.find((r) => r.vaccineId === vaccineId && r.doseNumber === n - 1 && r.status === 'received' && r.dateGiven);
  if (prev?.dateGiven) return { iso: addAge(prev.dateGiven, sd.windowRelativeToPrevious.start), fromBirth: false };
  const prevRecommended = recommendedDate(vaccineId, n - 1, dob, doses);
  return prevRecommended && { iso: addAge(prevRecommended.iso, sd.windowRelativeToPrevious.start), fromBirth: prevRecommended.fromBirth };
}

/** How long a delay is, in the largest whole unit: months, else weeks, else days. */
export function delayLength(from: string, to: string): { unit: 'months' | 'weeks' | 'days'; count: number } | undefined {
  if (compareISO(to, from) <= 0) return undefined;
  const { months, days } = ageBetween(from, to);
  if (months > 0) return { unit: 'months', count: months };
  return days >= 7 ? { unit: 'weeks', count: Math.floor(days / 7) } : { unit: 'days', count: days };
}
