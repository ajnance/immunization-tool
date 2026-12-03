'use client';
// Screen 4a · Add to Record (SPEC.md §6.4a): search the catalog (both
// languages, typo-tolerant), quick picks (due next), pick a
// vaccine then a dose (default: the next unrecorded one) → Dose Edit (4).
// With only one dose to offer (e.g. COVID-19 or flu with none recorded) the
// dose step is skipped and it goes straight to Dose Edit.
// Below the results: Scan a record (4b) and Add a custom vaccine (4d).
// Opened for one vaccine (?vaccine=, from its page): no search, scan or custom
// vaccine, just that vaccine's dose picker.
import { useGate } from '@/components/states/States';
import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import { safeNext } from '@/lib/guards';
import { useTranslations } from 'next-intl';
import { use, useEffect, useId, useState } from 'react';
import { DoseChip } from '@/components/design-system/atoms/Chip';
import { useScheduleText } from '@/components/schedule/useScheduleText';
import { ChevronRightIcon } from '@/components/shell/icons';
import { isPreviousInAppPage } from '@/components/shell/inAppHistory';
import { useSelectedChild } from '@/components/shell/SelectedChild';
import { useChildRecord } from '@/lib/api/hooks';
import type { DoseRecord } from '@/lib/api/schemas';
import { catalog, getVaccine } from '@/lib/data';
import { doseTarget, type ChildSchedule, type DoseState } from '@/lib/schedule';
import { useChildSchedule } from '@/lib/schedule/useChildSchedule';
import { searchVaccines } from '@/lib/search/vaccines';
import s from './record.module.css';
import { Button, ButtonLink } from '@/components/design-system/atoms/Button';
import { Input } from '@/components/design-system/atoms/FormControl';
import { FieldHint, FieldLabel } from '@/components/design-system/atoms/FieldText';
import { FormField } from '@/components/design-system/molecules/FormField';
import { Choice, ChoiceGroup } from '@/components/design-system/molecules/Choice';
import { ButtonGroup } from '@/components/design-system/molecules/ButtonGroup';
import { ActionBar } from '@/components/design-system/organisms/ActionBar';
import { ScreenTemplate, PageHeader } from '@/components/design-system/templates/ScreenTemplate';

const QUICK = 4;

type DoseOption = { n: number; state?: DoseState; to: { vaccineId: string; doseNumber: number } };

/**
 * Doses to offer for a vaccine: its series, or (flu, COVID, Td…) recorded doses plus the next one. Each opens its own
 * record (`to`): for Tdap, the Td or Tdap record the app matched to it, or a new Tdap record.
 */
function dosesFor(vaccineId: string, sched: ChildSchedule, records: DoseRecord[]): DoseOption[] {
  const series = sched.series.find((x) => x.vaccineId === vaccineId);
  if (series) return series.doses.map((d) => ({ n: d.doseNumber, state: d, to: doseTarget(d) }));
  const recorded = [...new Set(records.filter((r) => r.vaccineId === vaccineId).map((r) => r.doseNumber))].sort((a, b) => a - b);
  return [...recorded, (recorded.at(-1) ?? 0) + 1].map((n) => ({ n, to: { vaccineId, doseNumber: n } }));
}

/** Default dose: the first one with nothing recorded. */
function nextUnrecorded(doses: DoseOption[], records: DoseRecord[]): number {
  const has = (d: DoseOption) => records.some((r) => r.vaccineId === d.to.vaccineId && r.doseNumber === d.to.doseNumber);
  return (doses.find((d) => !has(d)) ?? doses.at(-1))!.n;
}

export function AddToRecordScreen({ params }: { params: Promise<{ childId: string }> }) {
  const { childId } = use(params);
  const { children } = useSelectedChild();
  const child = children.find((c) => c.id === childId);
  const sched = useChildSchedule(child);
  const recordQ = useChildRecord(child?.id);
  const record = recordQ.data;
  // Next keeps this page mounted after leaving it, so its state would outlive the visit:
  // start over whenever it's opened with different parameters (?vaccine= from a vaccine page, ?from=).
  const search = useSearchParams();
  const gate = useGate([recordQ], !child || !sched || !record);
  if (gate || !child || !sched || !record) return gate;
  return <AddToRecord key={search.toString()} childId={child.id} childName={child.name} sched={sched} records={record.doses} />;
}

function AddToRecord({ childId, childName, sched, records }: { childId: string; childName: string; sched: ChildSchedule; records: DoseRecord[] }) {
  const t = useTranslations('addRecord');
  const text = useScheduleText();
  const router = useRouter();
  const search = useSearchParams();
  const prefill = search.get('vaccine');
  const from = safeNext(search.get('from'));
  const [query, setQuery] = useState(() => (prefill ? text.vaccineShort(prefill) : ''));
  const [picked, setPicked] = useState<string | null>(prefill);
  const [doseN, setDoseN] = useState<number | null>(null);
  const uid = useId();
  const base = `/child/${childId}`;

  const results = query.trim() ? searchVaccines(query, catalog.vaccines) : [];
  const all = sched.series.flatMap((x) => x.doses);
  const dueNext = all.filter((d) => d.state === 'overdue' || d.state === 'dueNow').slice(0, QUICK);
  const customHref = `${base}/add/custom${query.trim() ? `?name=${encodeURIComponent(query.trim())}` : ''}`;

  const pickedDoses = picked ? dosesFor(picked, sched, records) : [];
  const selectedDose = doseN ?? (picked ? nextUnrecorded(pickedDoses, records) : null);
  const doseHref = (to: { vaccineId: string; doseNumber: number }) => `${base}/dose/${to.vaccineId}/${to.doseNumber}`;
  /** The one dose to offer, when there's nothing to choose between. */
  const onlyDose = (vaccineId: string) => {
    const doses = dosesFor(vaccineId, sched, records);
    return doses.length === 1 ? doses[0].to : null;
  };

  // Opened for a vaccine (?vaccine=, e.g. from its page) with a single dose: skip
  // this page. Replace, so Back doesn't land here and bounce forward again.
  const prefillOnly = prefill ? onlyDose(prefill) : null;
  useEffect(() => {
    if (prefill && prefillOnly !== null) router.replace(doseHref(prefillOnly));
    // eslint-disable-next-line react-hooks/exhaustive-deps -- once per visit (the page is keyed by its URL)
  }, [prefill, prefillOnly]);
  if (prefillOnly !== null) return null; // on the way to Dose Edit

  // Opened for one vaccine (from its page): no search, scan or custom vaccine, just that vaccine's doses.
  // Otherwise the bottom bar has Cancel only; Add a Custom Vaccine is below the search.
  const forVaccine = prefill ? getVaccine(prefill) : undefined;

  const actionBar = (
    <>
      {/* Fixed above the tab bar, over the page content. */}
      <ActionBar data-testid="add-bar">
        <ButtonGroup>
          {/* Back to where Add to record was opened from (Home, a vaccine page…), else the child's schedule. */}
          {/* Going back in history when it's the page just before, so that page's own Back still works. */}
          <ButtonLink
            href={from ?? base}

            onClick={(e) => {
              if (!isPreviousInAppPage(from ?? base)) return;
              e.preventDefault();
              router.back();
            }}
          >
            {t('cancel')}
          </ButtonLink>
        </ButtonGroup>
      </ActionBar>
    </>
  );

  const dosePicker = (vaccineId: string) => (
    <div className={s.dosePicker}>
      <ChoiceGroup legend={t('whichDose')}>
        {pickedDoses.map((d) => (
          <Choice
            key={d.n}
            type="radio"
            shape="plain"
            name={`${uid}-dose-${vaccineId}`}
            value={d.n}
            label={text.doseLabel(d.n)}
            checked={selectedDose === d.n}
            onChange={() => setDoseN(d.n)}
            end={d.state && <DoseChip state={text.chipState(d.state)} label={text.stateLabel(d.state, childName)} />}
          />
        ))}
      </ChoiceGroup>
      <Button type="button" variant="primary" block onClick={() => router.push(doseHref(pickedDoses.find((d) => d.n === selectedDose)!.to))}>
        {t('continue')}
      </Button>
    </div>
  );

  if (forVaccine) {
    return (
      <ScreenTemplate>
        <h1>{t('title', { name: childName })}</h1>
        <div className={s.pickedCard}>
          <div className={`${s.row} ${s.staticRow}`}>
            <span className={s.rowText}>
              <span className={s.rowTitle}>{text.vaccineName(forVaccine.id)}</span>
              <span className={s.rowSub}>{forVaccine.abbreviation}</span>
            </span>
          </div>
          {dosePicker(forVaccine.id)}
        </div>
        {actionBar}
      </ScreenTemplate>
    );
  }

  return (
    <ScreenTemplate>
      <PageHeader title={t('title', { name: childName })} actions={<ButtonLink href={`${base}/add/scan`}>{t('scan')}</ButtonLink>} />

      <FormField>
        <FieldLabel htmlFor={`${uid}-q`}>{t('searchLabel')}</FieldLabel>
        <Input
          id={`${uid}-q`}
          type="search"

          autoComplete="off"
          value={query}
          onChange={(e) => {
            setQuery(e.target.value);
            setPicked(null);
            setDoseN(null);
          }}
        />
        <FieldHint>{t('searchHint')}</FieldHint>
      </FormField>

      {/* Not in the catalog (e.g. given outside the US): a light link row, not a button. */}
      <section aria-labelledby={`${uid}-custom`} className={s.customPrompt}>
        <h2 id={`${uid}-custom`} className={s.h2}>
          {t('customTitle')}
        </h2>
        <FieldHint>{t('customIntro')}</FieldHint>
        <Link href={customHref} className={s.linkRow}>
          <span>{t('addCustom')}</span>
          <ChevronRightIcon className={s.linkRowChevron} aria-hidden />
        </Link>
      </section>

      {!query.trim() && (
        <>
          {dueNext.length > 0 && (
            <section aria-labelledby={`${uid}-due`}>
              <h2 id={`${uid}-due`} className={s.h2}>
                {t('dueNext', { name: childName })}
              </h2>
              <ul className={s.list}>
                {dueNext.map((d) => (
                  <li key={`${d.vaccineId}-${d.doseNumber}`}>
                    <Link href={doseHref(doseTarget(d))} className={s.row}>
                      <span className={s.rowText}>
                        <span className={s.rowTitle}>{text.vaccineName(d.vaccineId)}</span>
                        <span className={s.rowSub}>{text.doseLabel(d.doseNumber)}</span>
                      </span>
                      <DoseChip state={text.chipState(d)} label={text.stateLabel(d, childName)} />
                    </Link>
                  </li>
                ))}
              </ul>
            </section>
          )}
        </>
      )}

      {query.trim() && (
        <section aria-labelledby={`${uid}-results`} aria-live="polite">
          <h2 id={`${uid}-results`} className={s.h2}>
            {t('results')}
          </h2>
          {results.length === 0 ? (
            <div className={s.empty}>
              <p>{t('noMatch', { query: query.trim() })}</p>
            </div>
          ) : (
            <ul className={s.list}>
              {results.map((v) => (
                <li key={v.id} className={picked === v.id ? s.pickedCard : undefined}>
                  <button
                    type="button"
                    className={s.row}
                    aria-expanded={onlyDose(v.id) === null ? picked === v.id : undefined}
                    onClick={() => {
                      const only = onlyDose(v.id);
                      if (only !== null) return router.push(doseHref(only));
                      setPicked(picked === v.id ? null : v.id);
                      setDoseN(null);
                    }}
                  >
                    <span className={s.rowText}>
                      <span className={s.rowTitle}>{text.vaccineName(v.id)}</span>
                      <span className={s.rowSub}>{v.abbreviation}</span>
                    </span>
                    <ChevronRightIcon className={`${s.chevron} ${picked === v.id ? s.chevronOpen : ''}`} />
                  </button>
                  {picked === v.id && dosePicker(v.id)}
                </li>
              ))}
            </ul>
          )}
        </section>
      )}

      {actionBar}
    </ScreenTemplate>
  );
}
