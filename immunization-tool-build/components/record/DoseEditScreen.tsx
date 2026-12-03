'use client';
// Screen 4 · Dose Edit (SPEC.md §6.4). A chip with the child's name sits above
// the vaccine name (no editing banner, no switcher: the child is locked). Status: Received (date checked against DOB, minimum age and
// interval), Not sure (where to look + auto question), Postponed (target date;
// later doses shift), Not given, Exemption (optionally the rest of the series),
// and Planned (a date for an upcoming dose). Also reaction notes and a note for
// the doctor (a question). Save, Cancel, Delete entry.
import { NotFoundState, useGate } from '@/components/states/States';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import { useTranslations } from 'next-intl';
import { use, useId, useRef, useState } from 'react';
import { DateFields } from '@/components/design-system/molecules/DateFields';
import { Chip, DoseChip } from '@/components/design-system/atoms/Chip';
import { useScheduleText } from '@/components/schedule/useScheduleText';

import { useSelectedChild } from '@/components/shell/SelectedChild';
import { api, ApiError } from '@/lib/api';
import { queryKeys, useChildRecord, useQuestions } from '@/lib/api/hooks';
import type { ChildRecord, CustomVaccineEntry, DoseStatus, Question, SetUpChild } from '@/lib/api/schemas';
import { schedule } from '@/lib/data';
import { isoToDateInput, todayISO, type DateInput } from '@/lib/dates';
import { formatMonthYear } from '@/lib/i18n';
import { canBeNotNeeded, doseTarget, type DoseState } from '@/lib/schedule';
import { useChildSchedule } from '@/lib/schedule/useChildSchedule';
import { validateDoseForm, type DoseFormValues } from '@/lib/validation/dose';
import s from './record.module.css';
import { Button, ButtonLink } from '@/components/design-system/atoms/Button';
import { LinkButton } from '@/components/design-system/atoms/TextLink';
import { Select, TextArea } from '@/components/design-system/atoms/FormControl';
import { FieldHint, FieldLabel, FieldMessage, FormError } from '@/components/design-system/atoms/FieldText';
import { FormField } from '@/components/design-system/molecules/FormField';
import { Choice, ChoiceGroup } from '@/components/design-system/molecules/Choice';
import { ButtonGroup } from '@/components/design-system/molecules/ButtonGroup';
import { ActionBar } from '@/components/design-system/organisms/ActionBar';
import { FormTemplate } from '@/components/design-system/templates/FormTemplate';
import { PageHeader } from '@/components/design-system/templates/ScreenTemplate';

type Params = Promise<{
  childId: string;
  vaccineId: string;
  doseNumber: string;
}>;

export function DoseEditScreen({ params }: { params: Params }) {
  const { childId, vaccineId, doseNumber } = use(params);
  const n = Number(doseNumber);
  const { children } = useSelectedChild();
  const child = children.find((c) => c.id === childId);
  const sched = useChildSchedule(child);
  const recordQ = useChildRecord(child?.id);
  const questionsQ = useQuestions(child?.id);
  const record = recordQ.data;
  const questions = questionsQ.data;
  const t = useTranslations('states');
  const gate = useGate([recordQ, questionsQ], !child || !sched || !record || !questions);
  if (!Number.isInteger(n) || n < 1 || n > 20) {
    return <NotFoundState title={t('doseNotFound')} href={`/child/${childId}`} linkLabel={t('backToChild')} />;
  }
  if (gate || !child || !sched || !record || !questions) return gate;
  // The dose this record stands for: usually this vaccine's dose n; for Td and Tdap, the dose the app matched it to by date.
  const doseState = sched.series.flatMap((x) => x.doses).find((d) => doseTarget(d).vaccineId === vaccineId && doseTarget(d).doseNumber === n);
  // Remount when the saved record changes (e.g. after a reload on conflict).
  const rec = doseState?.record ?? record.doses.find((r) => r.vaccineId === vaccineId && r.doseNumber === n);
  return <DoseForm key={rec?.updatedAt ?? 'new'} child={child} record={record} questions={questions} vaccineId={vaccineId} n={n} doseState={doseState} />;
}

// The form's choices, in order ("Declined" just above "Not sure", which is last). "Delayed" (postponed) takes a new
// date and moves the doses that follow; there's no separate "plan a date". There's no "Not given" choice either.
// "Received as a custom vaccine" is its own choice right below Received: it's stored as status `received` with a
// `customVaccineId` (one of the child's custom vaccines already entered).
type Choice = Exclude<DoseStatus, 'planned' | 'notGiven'> | 'receivedCustom';
// "Not needed" (after Declined) is offered only for doses a catch-up rule could make unnecessary (`canBeNotNeeded`),
// or one already recorded or computed as not needed.
const CHOICES: Choice[] = ['received', 'receivedCustom', 'postponed', 'exemption', 'declined', 'notNeeded', 'notSure'];

function DoseForm(props: { child: SetUpChild; record: ChildRecord; questions: Question[]; vaccineId: string; n: number; doseState?: DoseState }) {
  const { child, record, questions, vaccineId, n, doseState } = props;
  const t = useTranslations('dose');
  const tErr = useTranslations('errors');
  const tAll = useTranslations();
  const text = useScheduleText();
  const router = useRouter();
  const search = useSearchParams();
  const qc = useQueryClient();
  const uid = useId();
  const base = `/child/${child.id}`;
  // Back to the tab the dose was opened from (the Schedule tab passes ?back=schedule).
  // This page's own address (without a just-added ?custom=), for "Add a custom vaccine" to come back to.
  const returnHere = (() => {
    const keep = new URLSearchParams(search);
    keep.delete('custom');
    const qs = keep.toString();
    return `${base}/dose/${vaccineId}/${n}${qs ? `?${qs}` : ''}`;
  })();
  const back = search.get('back') === 'schedule' ? `${base}?tab=schedule${search.get('view') === 'list' ? '&view=list' : ''}` : base;

  const rec = doseState?.record ?? record.doses.find((r) => r.vaccineId === vaccineId && r.doseNumber === n);
  const exemptionHere = record.exemptions.find((e) => e.vaccineId === vaccineId && e.fromDoseNumber === n);
  // The rule this dose follows for this child (a late start's timing, doses after ones that don't count), else the data's.
  const seriesData = schedule.series.find((x) => x.vaccineId === vaccineId);
  const scheduleDose = doseState?.rule ?? seriesData?.doses.find((d) => d.dose === n);
  // Previous received dose of this vaccine (for the minimum interval).
  const previousDate = record.doses
    .filter((r) => r.vaccineId === vaccineId && r.doseNumber < n && r.status === 'received' && r.dateGiven)
    .sort((a, b) => b.doseNumber - a.doseNumber)[0]?.dateGiven;
  // An older "planned" entry (a date with no effect on spacing) opens as Delayed with that date.
  const legacyPlanned = rec?.status === 'planned';
  // Declined can apply to the rest of the series: each later dose gets its own Declined entry.
  const laterDoseNumbers = (schedule.series.find((x) => x.vaccineId === vaccineId)?.doses ?? []).map((d) => d.dose).filter((d) => d > n);
  const laterDeclined = record.doses.filter((r) => r.vaccineId === vaccineId && r.doseNumber > n && r.status === 'declined');
  const isDeclined = rec?.status === 'declined' || rec?.status === 'notGiven';
  // Applied before = every later dose is Declined (so unchecking, or a new status, clears them again).
  const restDeclined = isDeclined && laterDoseNumbers.length > 0 && laterDoseNumbers.every((d) => laterDeclined.some((r) => r.doseNumber === d));

  // Back from "Add a custom vaccine" (?custom=<new id>): that entry is picked, as "Received as a custom vaccine".
  const justAdded = record.customVaccines.find((c) => c.id === search.get('custom'));

  const [values, setValues] = useState<DoseFormValues>(() => ({
    // An older "Not given" entry opens as Declined (the closest remaining choice).
    status: justAdded ? 'received' : legacyPlanned ? 'postponed' : rec?.status === 'notGiven' ? 'declined' : (rec?.status ?? 'received'),
    // Month and year only.
    dateGiven: justAdded ? customDateInput(justAdded) : { ...isoToDateInput(rec?.dateGiven), day: '' },
    // A Delayed dose opens with its date as shown (moved later if an earlier dose's delay pushed it back).
    // Month and year only.
    postponedUntil: (() => {
      const d = isoToDateInput(legacyPlanned ? rec?.customTargetDate : doseState?.state === 'postponed' ? doseState.plannedDate : rec?.postponedUntil);
      return { ...d, day: '' };
    })(),
    applyToRest: rec?.status === 'exemption' ? !!exemptionHere : isDeclined ? restDeclined : true,
    reactionNotes: rec?.reactionNotes ?? '',
    doctorNote: '',
  }));
  const [submitted, setSubmitted] = useState(false);
  // Received as one of the child's custom vaccines (e.g. from a record from another country).
  const customs = record.customVaccines;
  const [customId, setCustomId] = useState(
    () => justAdded?.id ?? (rec?.customVaccineId && customs.some((c) => c.id === rec.customVaccineId) ? rec.customVaccineId : ''),
  );
  // Opens as "Received as a custom vaccine" when the saved dose names one (or one was just added).
  const [asCustom, setAsCustom] = useState(() => !!justAdded || (rec?.status === 'received' && !!customId));
  // Next keeps this page mounted while 4d is open, so the initial state above may not run again on return:
  // apply a newly added entry when it shows up (adjusting state during render, not in an effect).
  const [appliedPick, setAppliedPick] = useState(justAdded?.id);
  if (justAdded && appliedPick !== justAdded.id) {
    setAppliedPick(justAdded.id);
    setCustomId(justAdded.id);
    setAsCustom(true);
    setValues((v) => ({ ...v, status: 'received', dateGiven: customDateInput(justAdded) }));
  }
  const choice: Choice = values.status === 'received' && asCustom ? 'receivedCustom' : (values.status as Choice);
  const customMissing = asCustom && values.status === 'received' && !customId;
  const customRef = useRef<HTMLSelectElement>(null);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const firstDateRef = useRef<HTMLSelectElement | HTMLInputElement>(null);

  const result = validateDoseForm(values, {
    dob: child.dateOfBirth,
    today: todayISO(),
    dose: scheduleDose,
    previousDate,
    countsFromAge: seriesData?.countsFromAge,
  });
  const errors = submitted ? result.errors : {};
  const set = <K extends keyof DoseFormValues>(k: K, v: DoseFormValues[K]) => setValues((x) => ({ ...x, [k]: v }));
  const refresh = () =>
    Promise.all([qc.invalidateQueries({ queryKey: queryKeys.record(child.id) }), qc.invalidateQueries({ queryKey: queryKeys.questions(child.id) })]);

  const save = useMutation({
    mutationFn: async () => {
      const { status } = values;
      const fields = {
        status,
        source: rec?.source ?? ('manual' as const),
        ...(status === 'received'
          ? {
              dateGiven: result.dates.dateGiven,
              reactionNotes: values.reactionNotes.trim() || undefined,
              customVaccineId: asCustom ? customId || undefined : undefined,
            }
          : {}),
        ...(status === 'postponed' ? { postponedUntil: result.dates.postponedUntil } : {}),
      };
      // Same status: update in place. A different status: replace the entry, so
      // fields from the old status don't linger.
      let saved;
      if (rec && rec.status === status) {
        saved = await api.doses.patch(child.id, rec.id, {
          ...fields,
          reactionNotes: status === 'received' ? values.reactionNotes.trim() : undefined,
          updatedAt: rec.updatedAt,
        });
      } else {
        if (rec) await api.doses.remove(child.id, rec.id);
        saved = await api.doses.create(child.id, {
          vaccineId,
          doseNumber: n,
          ...fields,
        });
      }

      // Exemption from this dose onward (rule 5).
      if (status === 'exemption' && values.applyToRest && !exemptionHere) {
        await api.exemptions.create(child.id, { vaccineId, fromDoseNumber: n });
      } else if ((status !== 'exemption' || !values.applyToRest) && exemptionHere) {
        await api.exemptions.remove(child.id, exemptionHere.id);
      }

      // Declined for the rest of the series: a Declined entry for each later dose not recorded yet.
      if (status === 'declined' && values.applyToRest) {
        const recorded = new Set(record.doses.filter((r) => r.vaccineId === vaccineId).map((r) => r.doseNumber));
        for (const d of laterDoseNumbers) {
          if (!recorded.has(d)) await api.doses.create(child.id, { vaccineId, doseNumber: d, status: 'declined', source: 'manual' });
        }
      } else if (restDeclined) {
        // It had been applied to the rest: take those later Declined entries back off.
        for (const r of laterDeclined) await api.doses.remove(child.id, r.id);
      }

      // Not sure → a question for the pediatrician (once per dose).
      if (
        status === 'notSure' &&
        !questions.some(
          (q) =>
            q.origin === 'notSure' &&
            !q.resolved &&
            q.vaccineId === vaccineId &&
            (q.doseRecordId === rec?.id || q.doseRecordId === saved.id || !q.doseRecordId),
        )
      ) {
        await api.questions.create(child.id, {
          text: t('notSureQuestion', {
            vaccine: text.vaccineName(vaccineId),
            n,
            name: child.name,
          }),
          vaccineId,
          doseRecordId: saved.id,
          origin: 'notSure',
        });
      }
      // Note for the doctor → a question.
      if (values.doctorNote.trim()) {
        await api.questions.create(child.id, {
          text: values.doctorNote.trim(),
          vaccineId,
          doseRecordId: saved.id,
          origin: 'doseNote',
        });
      }
    },
    onSettled: refresh,
    onSuccess: () => router.push(back),
  });

  const remove = useMutation({
    mutationFn: async () => {
      if (rec) await api.doses.remove(child.id, rec.id);
      if (exemptionHere) await api.exemptions.remove(child.id, exemptionHere.id);
    },
    onSettled: refresh,
    onSuccess: () => router.push(back),
  });

  const conflict = save.error instanceof ApiError && save.error.isConflict;
  const busy = save.isPending || remove.isPending;

  function onSave() {
    setSubmitted(true);
    if (customMissing) {
      customRef.current?.focus();
      return;
    }
    if (!result.valid) {
      firstDateRef.current?.focus();
      return;
    }
    save.mutate();
  }

  const dateError = (code?: string) => code && <FieldMessage id={`${uid}-date-error`}>{t(`errors.${code as 'dateRequired'}`)}</FieldMessage>;

  return (
    <FormTemplate
      as="form"
      noValidate
      onSubmit={(e) => {
        e.preventDefault();
        onSave();
      }}
    >
      <PageHeader
        eyebrow={
          <Chip as="p" tone="emphasis" size="md" data-testid="child-chip">
            {child.name}
          </Chip>
        }
        title={`${text.vaccineName(vaccineId)} · ${text.doseLabel(n)}`}
      >
        <div className={s.headRow}>
          {scheduleDose && <p className={s.sub}>{doseState ? text.doseWindowLabel(doseState) : text.windowLabel(vaccineId, n)}</p>}
          {doseState && <DoseChip state={text.chipState(doseState)} label={text.stateLabel(doseState, child.name)} />}
        </div>
        {/* 7 and older, DTaP catch-up is given as Tdap or Td (Table 2). */}
        {doseState?.olderCatchUp && <FieldHint>{tAll('schedule.olderCatchUpNote', { name: child.name })}</FieldHint>}
      </PageHeader>

      <ChoiceGroup legend={t('statusLegend')} disabled={busy}>
        {CHOICES.filter(
          (st) =>
            st !== 'notNeeded' ||
            (canBeNotNeeded(schedule, vaccineId, n) && !doseState?.olderCatchUp) ||
            rec?.status === 'notNeeded' ||
            doseState?.state === 'notNeeded',
        ).map((st) => (
          <Choice
            key={st}
            type="radio"
            name={`${uid}-status`}
            value={st}
            label={t(`status.${st}`)}
            checked={choice === st}
            onChange={() => {
              setAsCustom(st === 'receivedCustom');
              set('status', st === 'receivedCustom' ? 'received' : st);
            }}
          />
        ))}
      </ChoiceGroup>

      {values.status === 'received' && (
        <div className={s.panel}>
          {/* Received as a custom vaccine: pick one of the child's custom vaccines already entered (e.g. BCG from a
              record abroad); required. With none entered yet it's disabled and says so. Plain Received has no picker. */}
          {asCustom && (
            <FormField>
              <FieldLabel htmlFor={`${uid}-custom`}>{t('customLabel')}</FieldLabel>
              <Select
                ref={customRef}
                id={`${uid}-custom`}
                value={customId}
                disabled={customs.length === 0}
                aria-invalid={submitted && customMissing}
                aria-describedby={
                  [`${uid}-custom-hint`, customId && `${uid}-custom-note`, submitted && customMissing && `${uid}-custom-error`].filter(Boolean).join(' ') ||
                  undefined
                }
                onChange={(e) => {
                  const id = e.target.value;
                  setCustomId(id);
                  // Use that entry's date (its day may be unknown: then fill month and year).
                  const cv = customs.find((c) => c.id === id);
                  if (cv) set('dateGiven', customDateInput(cv));
                }}
              >
                <option value="">{customs.length === 0 ? t('customNoneYet') : t('customChoose')}</option>
                {customs.map((cv) => (
                  <option key={cv.id} value={cv.id}>
                    {customOption(cv, text.locale)}
                  </option>
                ))}
              </Select>
              {/* Always described, ending with a link to add one; saving it comes back here with it picked. */}
              <FieldHint id={`${uid}-custom-hint`}>
                {t('customEmpty', { name: child.name })} <Link href={`${base}/add/custom?return=${encodeURIComponent(returnHere)}`}>{t('customAdd')}</Link>
              </FieldHint>
              {submitted && customMissing && (
                <FieldMessage id={`${uid}-custom-error`}>
                  {customs.length === 0 ? t('errors.customNoneYet', { name: child.name }) : t('errors.customRequired')}
                </FieldMessage>
              )}
              {customId && (
                <FieldMessage id={`${uid}-custom-note`} tone="warning">
                  {t('customNote')}
                </FieldMessage>
              )}
            </FormField>
          )}
          <DateFields
            legend={t('dateGiven')}
            monthYearOnly
            firstRef={firstDateRef}
            value={values.dateGiven}
            onChange={(v) => set('dateGiven', v)}
            invalid={!!errors.dateGiven}
            describedBy={errors.dateGiven ? `${uid}-date-error` : undefined}
          />
          {dateError(errors.dateGiven)}
          {result.warnings.map((w) => (
            <FieldMessage key={w} tone="warning">
              {t(`warnings.${w as 'beforeMinimumAge'}`)}
            </FieldMessage>
          ))}
          <FormField>
            <FieldLabel htmlFor={`${uid}-reaction`}>{t('reactionNotes')}</FieldLabel>
            <TextArea id={`${uid}-reaction`} value={values.reactionNotes} onChange={(e) => set('reactionNotes', e.target.value)} />
          </FormField>
        </div>
      )}

      {values.status === 'notSure' && (
        <div className={s.panel}>
          <p className={s.label}>{t('whereToLook')}</p>
          <ul>
            {(['pediatrician', 'registry', 'healthDept', 'schools', 'babyBook'] as const).map((k) => (
              <li key={k}>{t(`places.${k}`)}</li>
            ))}
          </ul>
          <p>{t('notSureQuestionNote')}</p>
        </div>
      )}

      {values.status === 'postponed' && (
        <div className={s.panel}>
          <p>{t('postponedHelp')}</p>
          <DateFields
            legend={t('postponedUntil')}
            monthYearOnly
            firstRef={firstDateRef}
            value={values.postponedUntil}
            onChange={(v) => set('postponedUntil', v)}
            invalid={!!errors.postponedUntil}
            describedBy={errors.postponedUntil ? `${uid}-date-error` : undefined}
          />
          {dateError(errors.postponedUntil)}
        </div>
      )}

      {(values.status === 'exemption' || (values.status === 'declined' && laterDoseNumbers.length > 0)) && (
        <div className={s.panel}>
          <Choice type="checkbox" shape="plain" label={t('applyToRest')} checked={values.applyToRest} onChange={(e) => set('applyToRest', e.target.checked)} />
        </div>
      )}

      <FormField>
        <FieldLabel htmlFor={`${uid}-note`}>{t('doctorNote')}</FieldLabel>
        <TextArea id={`${uid}-note`} value={values.doctorNote} onChange={(e) => set('doctorNote', e.target.value)} />
        <FieldHint>{t('doctorNoteHint')}</FieldHint>
      </FormField>

      <p className={s.helper}>
        {t('comboHelper')} <Link href="/vaccines/guides/combination-vaccines">{t('comboLink')}</Link>
      </p>

      {conflict && <FormError>{t('conflict')}</FormError>}
      {(save.isError && !conflict) || remove.isError ? <FormError>{tErr('saveFailed')}</FormError> : null}

      {rec && (
        <div>
          {confirmDelete ? (
            <div className={s.confirmBox} role="group" aria-label={t('deleteConfirm')}>
              <p>{t('deleteConfirm')}</p>
              <ButtonGroup>
                <Button type="button" onClick={() => setConfirmDelete(false)} disabled={busy}>
                  {t('keep')}
                </Button>
                <Button type="button" variant="primary" onClick={() => remove.mutate()} disabled={busy}>
                  {t('deleteYes')}
                </Button>
              </ButtonGroup>
            </div>
          ) : (
            <LinkButton type="button" onClick={() => setConfirmDelete(true)} disabled={busy}>
              {t('delete')}
            </LinkButton>
          )}
        </div>
      )}

      <ActionBar>
        <ButtonGroup>
          <ButtonLink href={back}>{t('cancel')}</ButtonLink>
          <Button type="submit" variant="primary" disabled={busy}>
            {save.isPending ? t('saving') : t('save')}
          </Button>
        </ButtonGroup>
      </ActionBar>
    </FormTemplate>
  );
}

/** A custom vaccine's date as Dose Edit's date fields: month and year only. */
function customDateInput(cv: CustomVaccineEntry): DateInput {
  const { year, month } = cv.dateGiven;
  return { year: String(year), month: String(month), day: '' };
}

/** "BCG · September 2014 · Mexico": month and year only. */
function customOption(cv: CustomVaccineEntry, locale: 'en' | 'es') {
  const { year, month } = cv.dateGiven;
  const iso = `${year}-${String(month).padStart(2, '0')}-01`;
  return [cv.nameAsWritten, formatMonthYear(iso, locale), cv.country].filter(Boolean).join(' · ');
}
