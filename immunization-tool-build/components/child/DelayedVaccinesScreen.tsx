'use client';
// Screen 2b · Delayed vaccines (not in SPEC.md): from the delayed-schedule flag on the child's Overview. Lists the
// vaccines with a dose marked Delayed, in the Vaccines library's row layout; each row opens that vaccine's page (6a).
// Under each name, per delayed dose: "Dose 3 · Delayed 6 months from March 2026 to September 2026", where "from" is when
// the AAP schedule recommends it (from the birth date: month and year only; or from the previous dose's given date
// for doses timed after the previous one).
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useTranslations } from 'next-intl';
import { use } from 'react';
import { useScheduleText } from '@/components/schedule/useScheduleText';
import { canGoBackInApp } from '@/components/shell/inAppHistory';
import { ChevronRightIcon } from '@/components/shell/icons';
import { useSelectedChild } from '@/components/shell/SelectedChild';
import { useGate } from '@/components/states/States';
import v from '@/components/vaccines/vaccines.module.css';
import { useChildRecord } from '@/lib/api/hooks';
import type { SetUpChild } from '@/lib/api/schemas';
import { delayLength, recommendedDate } from '@/lib/delayed';
import type { ChildSchedule, DoseState } from '@/lib/schedule';
import { useChildSchedule } from '@/lib/schedule/useChildSchedule';
import s from './child.module.css';
import { TextLink } from '@/components/design-system/atoms/TextLink';

/** Delayed doses grouped by vaccine, in schedule order. */
export function delayedByVaccine(sched: ChildSchedule): Array<{ vaccineId: string; doses: DoseState[] }> {
  // Doses marked Delayed, and doses a delay earlier in the series moved back.
  return sched.series
    .map((x) => ({ vaccineId: x.vaccineId, doses: x.doses.filter((d) => d.state === 'postponed' || d.delayedByEarlier) }))
    .filter((x) => x.doses.length > 0);
}

export function DelayedVaccinesScreen({ params }: { params: Promise<{ childId: string }> }) {
  const { childId } = use(params);
  const { children } = useSelectedChild();
  const child = children.find((c) => c.id === childId);
  const sched = useChildSchedule(child);
  const recordQ = useChildRecord(child?.id);
  const gate = useGate([recordQ], !child || !sched);
  if (gate || !child || !sched) return gate;
  return <DelayedList child={child} sched={sched} />;
}

function DelayedList({ child, sched }: { child: SetUpChild; sched: ChildSchedule }) {
  const t = useTranslations('delayed');
  const text = useScheduleText();
  const router = useRouter();
  const base = `/child/${child.id}`;
  const groups = delayedByVaccine(sched);
  const { data: record } = useChildRecord(child.id);

  /** "Dose 3 · Delayed 6 months from March 2026 to September 2026" (or "Dose 3 · Delayed to …" when the original date isn't known). */
  function doseLine(d: DoseState): string {
    const dose = text.doseLabel(d.doseNumber);
    // Moved back by an earlier delay: its new earliest date, month and year (there may be no appointment yet).
    const moved = d.state !== 'postponed' && d.delayedByEarlier ? d.windowStart : undefined;
    const to = moved ?? d.plannedDate;
    // Delayed dates are month and year only, like the moved ones.
    const toText = (iso: string) => text.monthYear(iso);
    if (!to) return `${dose} · ${text.stateLabel(d, child.name)}`;
    const orig = recommendedDate(d.vaccineId, d.doseNumber, child.dateOfBirth, record?.doses ?? []);
    if (!orig) return t('lineTo', { dose, to: toText(to) });
    const from = text.monthYear(orig.iso); // month and year only, like every date here
    const len = delayLength(orig.iso, to);
    if (!len) return t('lineEarly', { dose, to: toText(to), from });
    return t('line', { dose, length: t(`length.${len.unit}`, { count: len.count }), from, to: toText(to) });
  }

  return (
    <section className={s.delayedScreen} aria-labelledby="delayed-title">
      <TextLink
        href={base}
        standalone strong className={s.backLink}
        onClick={(e) => {
          if (!canGoBackInApp()) return;
          e.preventDefault();
          router.back();
        }}
      >
        ← {t('back')}
      </TextLink>
      <h1 id="delayed-title">{t('title', { name: child.name })}</h1>
      <p className={s.muted}>{t('intro', { name: child.name })}</p>
      {groups.length ? (
        <ul className={v.list}>
          {groups.map((g) => (
            <li key={g.vaccineId}>
              <Link href={`/vaccines/${g.vaccineId}`} className={v.row}>
                <span className={v.rowText}>
                  <span className={v.rowTitle}>{text.vaccineName(g.vaccineId)}</span>
                  {g.doses.map((d) => (
                    <span key={d.doseNumber} className={v.rowSub}>
                      {doseLine(d)}
                    </span>
                  ))}
                </span>
                <ChevronRightIcon className={v.chevron} />
              </Link>
            </li>
          ))}
        </ul>
      ) : (
        <p>{t('none', { name: child.name })}</p>
      )}
      <p className={s.muted}>
        {t('guideLead')} <Link href="/vaccines/guides/postponed-doses">{t('guideLink')}</Link>
      </p>
    </section>
  );
}
