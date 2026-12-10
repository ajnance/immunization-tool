'use client';
// Screen 6a · Vaccine Detail (SPEC.md §6.6, changed by AAP feedback): the content follows AAP's
// "Immunization Facts for Families" fact sheet for the vaccine (its headings, in its order; HealthyChildren.org
// where there's no sheet yet), with the schedule's dose table after "Who should receive…", then brand names,
// links, and a module for the selected child (their doses → Dose Edit; Add to record prefiltered; Add a question).
import { useGate } from '@/components/states/States';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { canGoBackInApp } from '@/components/shell/inAppHistory';
import { useLocale, useTranslations } from 'next-intl';
import { use, useId, useState } from 'react';
import { DoseChip } from '@/components/design-system/atoms/Chip';
import { useScheduleText } from '@/components/schedule/useScheduleText';
import { QuestionDialog } from '@/components/home/QuickActions';
import { PlusIcon } from '@/components/shell/icons';
import { Toast } from '@/components/design-system/molecules/Toast';
import { useSelectedChild } from '@/components/shell/SelectedChild';
import { useChildRecord } from '@/lib/api/hooks';
import type { SetUpChild } from '@/lib/api/schemas';
import { getVaccine, schedule } from '@/lib/data';
import type { FactSheetText } from '@/lib/data/schemas';
import type { Age } from '@/lib/dates';
import { doseTarget } from '@/lib/schedule';
import { useChildSchedule } from '@/lib/schedule/useChildSchedule';
import s from './vaccines.module.css';
import { Button, ButtonLink } from '@/components/design-system/atoms/Button';
import { ScreenTemplate } from '@/components/design-system/templates/ScreenTemplate';

export function VaccineDetailScreen({ params }: { params: Promise<{ vaccineId: string }> }) {
  const { vaccineId } = use(params);
  const t = useTranslations('vaccines');
  const tAge = useTranslations('age');
  const locale = useLocale() as 'en' | 'es';
  const text = useScheduleText();
  const { selected } = useSelectedChild();
  const router = useRouter();
  const vaccine = getVaccine(vaccineId);
  const series = schedule.series.find((x) => x.vaccineId === vaccineId);

  if (!vaccine) {
    return (
      <ScreenTemplate>
        <h1>{t('notFound')}</h1>
        <ButtonLink href="/vaccines" variant="primary">
          {t('allVaccines')}
        </ButtonLink>
      </ScreenTemplate>
    );
  }

  const age = (a: Age) => tAge(a.unit, { count: a.value });
  const sheet = vaccine.factSheet[locale];
  const source = vaccine.factSheet.source;
  const sourceUrl = source.url[locale] ?? source.url.en;
  const healthyChildrenUrl = vaccine.links.healthyChildren ?? (source.kind === 'healthyChildren' ? sourceUrl : null);
  const factSheetUrl = source.kind === 'aapFactSheet' ? sourceUrl : null;

  // The schedule's routine doses; doses only some children need (HPV 3, IPV 5) are in the child's own schedule.
  const doseTable = series && (
    <ol className={s.doseTable} aria-label={t('doseTiming')}>
      {series.doses.slice(0, series.routineDoses ?? series.doses.length).map((d) => (
        <li key={d.dose}>
          <span className={s.rowTitle}>{text.doseLabel(d.dose)}</span>
          <span>{text.windowLabel(vaccineId, d.dose)}</span>
          {d.minimumIntervalFromPrevious && (
            <span className={s.rowSub}>
              {t('minInterval', {
                interval: age(d.minimumIntervalFromPrevious),
                dose: d.dose - 1,
              })}
            </span>
          )}
        </li>
      ))}
    </ol>
  );

  return (
    <ScreenTemplate as="article">
      <header>
        {/* Back to the page (and tab) they came from; opened directly, to All vaccines. */}
        <Link
          href="/vaccines"
          className={s.back}
          onClick={(e) => {
            if (!canGoBackInApp()) return;
            e.preventDefault();
            router.back();
          }}
        >
          ← {t('back')}
        </Link>
        <h1>{vaccine.name[locale]}</h1>
        <p className={s.lede}>{sheet.intro}</p>
      </header>

      {selected && <ChildModule child={selected} vaccineId={vaccineId} />}

      {sheet.sections.map((sec, i) => (
        <section key={i} className={s.section} aria-labelledby={`fact-${i}`}>
          <h2 id={`fact-${i}`} className={s.h2}>
            {sec.heading}
          </h2>
          <FactBody body={sec.body} />
          {sec.kind === 'who' && doseTable}
          {/* The sheet's statistic callout sits after its first section. */}
          {i === 0 && sheet.keyFact && (
            <p className={s.keyFact}>
              <strong className={s.keyFigure}>{sheet.keyFact.figure}</strong> <span>{sheet.keyFact.text}</span>
            </p>
          )}
        </section>
      ))}

      {vaccine.productNames.length > 0 && (
        <section className={s.section} aria-labelledby="fact-brands">
          <h2 id="fact-brands" className={s.h2}>
            {t('brands')}
          </h2>
          <p>{vaccine.productNames.join(', ')}</p>
        </section>
      )}

      <section className={s.section} aria-labelledby="fact-learn-more">
        <h2 id="fact-learn-more" className={s.h2}>
          {t('learnMore')}
        </h2>
        <ul className={s.links}>
          {factSheetUrl && (
            <li>
              <a href={factSheetUrl} target="_blank" rel="noopener noreferrer">
                {t('factSheet')}
                <span className="visually-hidden"> ({t('newTab')})</span>
              </a>
            </li>
          )}
          {healthyChildrenUrl && (
            <li>
              <a href={healthyChildrenUrl} target="_blank" rel="noopener noreferrer">
                {t('healthyChildren')}
                <span className="visually-hidden"> ({t('newTab')})</span>
              </a>
            </li>
          )}
        </ul>
        <p className={s.muted}>
          {source.kind === 'aapFactSheet'
            ? source.updated
              ? t('sourceFactSheetUpdated', { date: text.date(source.updated) })
              : t('sourceFactSheet')
            : t('sourceHealthyChildren')}{' '}
          {t('askPediatrician')}
        </p>
      </section>
    </ScreenTemplate>
  );
}

/** A fact-sheet section's body: paragraphs and bullet lists, in order. */
function FactBody({ body }: { body: FactSheetText['sections'][number]['body'] }) {
  return (
    <div className={s.factBody}>
      {body.map((block, i) =>
        typeof block === 'string' ? (
          <p key={i}>{block}</p>
        ) : (
          <ul key={i} className={s.factList}>
            {block.map((item, j) => (
              <li key={j}>{item}</li>
            ))}
          </ul>
        ),
      )}
    </div>
  );
}

/** The selected child's doses of this vaccine, plus Add Record + and Add a question (Home's question popup). */
function ChildModule({ child, vaccineId }: { child: SetUpChild; vaccineId: string }) {
  const t = useTranslations('vaccines');
  const text = useScheduleText();
  const sched = useChildSchedule(child);
  const recordQ = useChildRecord(child.id);
  const record = recordQ.data;
  const tQuick = useTranslations('home.quick');
  const { children } = useSelectedChild();
  const [asking, setAsking] = useState(false);
  const [saved, setSaved] = useState<{ text: string; child: SetUpChild; n: number } | null>(null);
  const uid = useId();
  const gate = useGate([recordQ], !sched || !record);
  if (gate || !sched || !record) return gate;

  const doses = sched.series.find((x) => x.vaccineId === vaccineId)?.doses;
  const seasonal = sched.seasonal.find((x) => x.vaccineId === vaccineId);
  const recorded = record.doses.filter((d) => d.vaccineId === vaccineId).sort((a, b) => a.doseNumber - b.doseNumber);
  const base = `/child/${child.id}`;

  return (
    <section className={s.childModule} aria-labelledby={`${uid}-title`}>
      <h2 id={`${uid}-title`} className={s.h2}>
        {t('childDoses', { name: child.name })}
      </h2>
      {doses ? (
        <ul className={s.childDoses}>
          {doses.map((d) => (
            <li key={d.doseNumber}>
              <Link href={`${base}/dose/${doseTarget(d).vaccineId}/${doseTarget(d).doseNumber}`} className={s.doseRow}>
                <span>{text.doseLabel(d.doseNumber)}</span>
                <DoseChip state={text.chipState(d)} label={text.stateLabel(d, child.name)} />
              </Link>
            </li>
          ))}
        </ul>
      ) : (
        <>
          {seasonal && <DoseChip state={seasonal.state} label={text.seasonalLabel(seasonal)} />}
          {recorded.length > 0 && (
            <ul className={s.childDoses}>
              {recorded.map((r) => (
                <li key={r.id}>
                  <Link href={`${base}/dose/${vaccineId}/${r.doseNumber}`} className={s.doseRow}>
                    <span>{text.doseLabel(r.doseNumber)}</span>
                    {r.dateGiven && <DoseChip state="received" label={text.monthYear(r.dateGiven)} />}
                  </Link>
                </li>
              ))}
            </ul>
          )}
        </>
      )}

      <div className={s.moduleActions}>
        <ButtonLink href={`${base}/add?vaccine=${vaccineId}&from=${encodeURIComponent(`/vaccines/${vaccineId}`)}`} icon={PlusIcon}>
          {t('recordVaccine')}
        </ButtonLink>
        <Button
          compact
          aria-haspopup="dialog"
          onClick={() => {
            setSaved(null);
            setAsking(true);
          }}
        >
          {t('addQuestion')}
        </Button>
      </div>

      {/* The same popup as Home's "Question +", with this page's child and vaccine preselected. */}
      {asking && (
        <QuestionDialog
          kids={children}
          initialChildId={child.id}
          initialVaccineId={vaccineId}
          origin="vaccineDetail"
          onClose={() => setAsking(false)}
          onSaved={(c, msg) => {
            setAsking(false);
            setSaved((p) => ({ child: c, text: msg, n: (p?.n ?? 0) + 1 }));
          }}
        />
      )}
      {saved && (
        // Keyed per save, so a second save restarts the timer.
        <Toast key={saved.n} onDone={() => setSaved(null)}>
          {saved.text} <Link href={`/child/${saved.child.id}`}>{tQuick('viewSchedule', { name: saved.child.name })}</Link>
        </Toast>
      )}
    </section>
  );
}
