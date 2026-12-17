'use client';
// Organism · Schedule. ScheduleView: the child's schedule with a Timeline / List toggle (SPEC.md §6.2, §9).
// Timeline is the default: doses grouped by recommended age, marking where the
// child is now. A delayed dose (marked Delayed, or moved back by an earlier delay) stays in its original place on
// the schedule (its regular age group), with two chips: "Delayed" and its regular status at the new date
// ("Due now" / "From March 2027"). List has one row per vaccine (alphabetical) with each dose's state. Every dose links to Dose Edit (screen 4).
import Link from 'next/link';
import { usePathname, useRouter, useSearchParams } from 'next/navigation';
import { useTranslations } from 'next-intl';
import { addAge } from '@/lib/dates';
import { doseTarget, type ChildSchedule, type DoseState } from '@/lib/schedule';
import { ListIcon, TimelineIcon } from '@/components/shell/icons';
import { Chip, DoseChip } from '@/components/design-system/atoms/Chip';
import { useScheduleText } from '@/components/schedule/useScheduleText';
import s from './Schedule.module.css';
import { ViewSwitch } from '@/components/design-system/molecules/ViewSwitch';

type View = 'list' | 'timeline';

export function ScheduleView({
  schedule,
  childId,
  childName,
  view: controlledView,
  onViewChange,
}: {
  schedule: ChildSchedule;
  childId: string;
  childName: string;
  /** Control the view from outside (Storybook). By default it's kept in the URL. */
  view?: View;
  onViewChange?: (v: View) => void;
}) {
  const t = useTranslations('child');
  // Timeline by default; List is kept in the URL (?view=list) so it survives a trip to Dose Edit.
  const search = useSearchParams();
  const router = useRouter();
  const pathname = usePathname();
  const view: View = controlledView ?? (search.get('view') === 'list' ? 'list' : 'timeline');
  function setView(v: View) {
    if (onViewChange) return onViewChange(v);
    const next = new URLSearchParams(search);
    if (v === 'list') next.set('view', 'list');
    else next.delete('view');
    router.replace(`${pathname}?${next}`, { scroll: false });
  }

  return (
    <div>
      {/* A small view switch, left-aligned, with icons so it doesn't read as another set of tabs. */}
      <div className={s.toggleRow}>
        <ViewSwitch
          label={t('viewLabel')}
          value={view}
          onChange={setView}
          options={[
            { value: 'timeline', label: t('viewTimeline'), icon: TimelineIcon },
            { value: 'list', label: t('viewList'), icon: ListIcon },
          ]}
        />
      </div>
      {view === 'list' ? (
        <ScheduleList schedule={schedule} childId={childId} childName={childName} />
      ) : (
        <ScheduleTimeline schedule={schedule} childId={childId} childName={childName} />
      )}
    </div>
  );
}

function DoseLink({
  dose,
  childId,
  childName,
  today,
  showVaccine,
}: {
  dose: DoseState;
  childId: string;
  childName: string;
  today: string;
  showVaccine?: boolean;
}) {
  const t = useTranslations();
  const text = useScheduleText();
  const label = text.stateLabel(dose, childName);
  const delayedTo = text.delayedDate(dose);
  // A dose timed from the previous one has no date until that one is given: say what it waits for.
  const timing = showVaccine && dose.state === 'upcoming' && !dose.windowStart && text.relativeStart(dose) ? text.doseWindowLabel(dose) : undefined;
  return (
    // Accessible name = the visible text, with the vaccine name hidden in front
    // where it isn't shown (WCAG 2.5.3): "Hepatitis B Dose 1 Given Mar 20, 2025".
    <Link
      href={`/child/${childId}/dose/${doseTarget(dose).vaccineId}/${doseTarget(dose).doseNumber}?back=schedule${showVaccine ? '' : '&view=list'}`}
      className={s.dose}
    >
      <span className={s.doseName}>
        {showVaccine ? `${text.vaccineShort(dose.vaccineId)} · ` : <span className="visually-hidden">{text.vaccineName(dose.vaccineId)} </span>}
        {text.doseLabel(dose.doseNumber)}
        {timing && <span className={s.timing}> {timing}</span>}
      </span>
      {delayedTo ? (
        // Two chips: that it's delayed, and its regular status at the new date.
        <span className={s.chips}>
          <DoseChip state="postponed" label={t('doseState.postponed')} />
          {delayedTo <= today ? (
            <DoseChip state="dueNow" label={t('doseState.dueNow')} />
          ) : (
            <DoseChip state="upcoming" label={t('doseState.upcomingFrom', { date: text.monthYear(delayedTo) })} />
          )}
        </span>
      ) : (
        <DoseChip state={text.chipState(dose)} label={label} />
      )}
    </Link>
  );
}

/** Schedule › List: one row per vaccine, alphabetical in the current language, with each dose's chip. */
export function ScheduleList({ schedule, childId, childName }: { schedule: ChildSchedule; childId: string; childName: string }) {
  const text = useScheduleText();
  return (
    <ul className={s.rows}>
      {/* Alphabetical by the vaccine's name in the current language. */}
      {[...schedule.series]
        .sort((a, b) => text.vaccineName(a.vaccineId).localeCompare(text.vaccineName(b.vaccineId), text.locale, { sensitivity: 'base' }))
        .map((series) => (
          <li key={series.vaccineId} className={s.vaccineRow}>
            <Link href={`/vaccines/${series.vaccineId}`} className={s.vaccineName}>
              {text.vaccineName(series.vaccineId)}
            </Link>
            <ul className={s.doses}>
              {series.doses.map((d) => (
                <li key={d.doseNumber}>
                  <DoseLink dose={d} childId={childId} childName={childName} today={schedule.today} />
                </li>
              ))}
            </ul>
          </li>
        ))}
    </ul>
  );
}

/** Schedule › Timeline: doses grouped by recommended age, with a "Now" marker. */
export function ScheduleTimeline({ schedule, childId, childName }: { schedule: ChildSchedule; childId: string; childName: string }) {
  const t = useTranslations('child');
  const text = useScheduleText();

  // Group by recommended age window, in date order. A delayed dose stays in its original place: its regular age
  // group, placed by where it sat before the delay moved it (`scheduledStart`). A dose timed from the previous dose
  // (e.g. HPV 2: 6–12 months after dose 1) goes in that dose's age group, after it. Its place there comes from the
  // recommended gap, taking the previous dose as given when it was given, when it's Delayed to, or else when it's
  // recommended. Only a dose with no date at all goes last.
  const doses = schedule.series.flatMap((x) => x.doses);
  const placed = new Map<DoseState, string>();
  const groupOf = new Map<DoseState, string>();
  for (const series of schedule.series) {
    let previous: string | undefined; // when the previous dose was (or is expected to be) given
    let previousGroup: string | undefined;
    for (const d of series.doses) {
      const gap = text.relativeStart(d);
      const at = (text.delayedDate(d) ? d.scheduledStart : d.windowStart) ?? (gap && previous ? addAge(previous, gap) : undefined);
      if (at) placed.set(d, at);
      previousGroup = (gap && previousGroup) || text.doseWindowLabel(d);
      groupOf.set(d, previousGroup);
      previous = d.record?.dateGiven ?? text.delayedDate(d) ?? d.windowStart ?? at;
    }
  }
  const when = (d: DoseState) => placed.get(d);
  const dated = doses.filter((d) => when(d)).sort((a, b) => when(a)!.localeCompare(when(b)!));
  const groups: Array<{ key: string; label: string; start: string; doses: DoseState[] }> = [];
  for (const d of dated) {
    const key = groupOf.get(d)!;
    const g = groups.find((x) => x.key === key);
    if (g) g.doses.push(d);
    else groups.push({ key, label: key, start: when(d)!, doses: [d] });
  }
  groups.sort((a, b) => a.start.localeCompare(b.start));
  const undated = doses.filter((d) => !when(d));
  const nowIndex = groups.findIndex((g) => g.start > schedule.today);

  return (
    <ol className={s.timeline}>
      {groups.map((g, i) => (
        <li key={g.key} className={s.stage}>
          {i === nowIndex && (
            <Chip as="p" tone="marker" className={s.now} aria-label={t('nowLabel')}>
              {t('now')}
            </Chip>
          )}
          <h3 className={s.stageLabel}>{g.label}</h3>
          <ul className={s.doses}>
            {g.doses.map((d) => (
              <li key={`${d.vaccineId}-${d.doseNumber}`}>
                <DoseLink dose={d} childId={childId} childName={childName} today={schedule.today} showVaccine />
              </li>
            ))}
          </ul>
        </li>
      ))}
      {nowIndex === -1 && (
        <li className={s.stage}>
          <Chip as="p" tone="marker" className={s.now}>
            {t('now')}
          </Chip>
        </li>
      )}
      {undated.length > 0 && (
        <li className={s.stage}>
          <h3 className={s.stageLabel}>{t('relativeGroup')}</h3>
          <ul className={s.doses}>
            {undated.map((d) => (
              <li key={`${d.vaccineId}-${d.doseNumber}`}>
                <DoseLink dose={d} childId={childId} childName={childName} today={schedule.today} showVaccine />
              </li>
            ))}
          </ul>
        </li>
      )}
    </ol>
  );
}
