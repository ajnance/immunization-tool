'use client';
// Screen 4d · Custom Vaccine (SPEC.md §6.4d): a vaccine not in the US catalog
// (e.g. BCG given abroad). Date given by month name + year only (no day), so
// day-first and month-first dates can't be confused. No pediatrician
// confirmation step: no "confirmed" checkbox and no automatic "confirm how it
// fits" question (an optional note for the doctor still adds a question).
// Shown under "Other vaccines" on the child page, apart from the AAP schedule
// (it never changes AAP statuses).
import { NotFoundState, useGate } from '@/components/states/States';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { useRouter, useSearchParams } from 'next/navigation';
import { useTranslations } from 'next-intl';
import { use, useEffect, useId, useRef, useState } from 'react';
import { DateFields } from '@/components/design-system/molecules/DateFields';

import { useSelectedChild } from '@/components/shell/SelectedChild';
import { api, ApiError } from '@/lib/api';
import { queryKeys, useChildRecord } from '@/lib/api/hooks';
import type { CustomVaccineEntry, SetUpChild } from '@/lib/api/schemas';
import { emptyDateInput, todayISO, type DateInput } from '@/lib/dates';
import { safeNext } from '@/lib/guards';
import { isPreviousInAppPage } from '@/components/shell/inAppHistory';
import { validateCustomVaccine } from '@/lib/validation/dose';
import s from './record.module.css';
import { Button, ButtonLink } from '@/components/design-system/atoms/Button';
import { LinkButton } from '@/components/design-system/atoms/TextLink';
import { Input, TextArea } from '@/components/design-system/atoms/FormControl';
import { FieldHint, FieldLabel, FieldMessage, FormError } from '@/components/design-system/atoms/FieldText';
import { FormField } from '@/components/design-system/molecules/FormField';
import { ButtonGroup } from '@/components/design-system/molecules/ButtonGroup';
import { ActionBar } from '@/components/design-system/organisms/ActionBar';
import { FormTemplate } from '@/components/design-system/templates/FormTemplate';
import { PageHeader } from '@/components/design-system/templates/ScreenTemplate';

type Params = Promise<{ childId: string; entryId?: string }>;

export function CustomVaccineScreen({ params }: { params: Params }) {
  const { childId, entryId } = use(params);
  const { children } = useSelectedChild();
  const child = children.find((c) => c.id === childId);
  const recordQ = useChildRecord(child?.id);
  const record = recordQ.data;
  const t = useTranslations('states');
  const search = useSearchParams();
  // Next keeps this page mounted (hidden) after leaving it, so a new visit would show the last visit's typing.
  // Effects are cleaned up when the page is hidden: start a fresh form then, ready for the next visit.
  const [visit, setVisit] = useState(0);
  useEffect(() => () => setVisit((v) => v + 1), []);
  const gate = useGate([recordQ], !child || !record);
  if (gate || !child || !record) return gate;
  const entry = entryId ? record.customVaccines.find((c) => c.id === entryId) : undefined;
  if (entryId && !entry) {
    return <NotFoundState title={t('entryNotFound')} href={`/child/${childId}`} linkLabel={t('backToChild')} />;
  }
  return <CustomForm key={`${entry?.updatedAt ?? 'new'}:${visit}:${search.toString()}`} child={child} entry={entry} />;
}

function CustomForm({ child, entry }: { child: SetUpChild; entry?: CustomVaccineEntry }) {
  const t = useTranslations('custom');
  const tErr = useTranslations('errors');
  const router = useRouter();
  const search = useSearchParams();
  const qc = useQueryClient();
  const uid = useId();
  const base = `/child/${child.id}`;
  // Opened from Dose Edit's "Add a custom vaccine": go back there (with the new entry picked) on save or cancel.
  const returnTo = safeNext(search.get('return'));
  const cancelTo = returnTo ?? (entry ? base : `${base}/add`);
  const withPicked = (href: string, id: string) => `${href}${href.includes('?') ? '&' : '?'}custom=${encodeURIComponent(id)}`;

  const [nameAsWritten, setName] = useState(entry?.nameAsWritten ?? search.get('name') ?? '');
  const [country, setCountry] = useState(entry?.country ?? '');
  const [dateGiven, setDate] = useState<DateInput>(() =>
    entry
      ? {
          year: String(entry.dateGiven.year),
          month: String(entry.dateGiven.month),
          day: '', // month and year only
        }
      : emptyDateInput,
  );
  const [doseNotes, setDoseNotes] = useState(entry?.doseNotes ?? '');
  const [doctorNote, setDoctorNote] = useState('');
  const [submitted, setSubmitted] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const nameRef = useRef<HTMLInputElement>(null);
  const dateRef = useRef<HTMLSelectElement | HTMLInputElement>(null);

  const result = validateCustomVaccine({ nameAsWritten, dateGiven }, { dob: child.dateOfBirth, today: todayISO() });
  const errors = submitted ? result.errors : {};
  const refresh = () =>
    Promise.all([qc.invalidateQueries({ queryKey: queryKeys.record(child.id) }), qc.invalidateQueries({ queryKey: queryKeys.questions(child.id) })]);

  const save = useMutation({
    mutationFn: async () => {
      const fields = {
        nameAsWritten: nameAsWritten.trim(),
        country: country.trim() || undefined,
        dateGiven: result.parts!,
        doseNotes: doseNotes.trim() || undefined,
        source: entry?.source ?? ('manual' as const),
      };
      const saved = entry
        ? await api.customVaccines.patch(child.id, entry.id, {
            ...fields,
            updatedAt: entry.updatedAt,
          })
        : await api.customVaccines.create(child.id, fields);
      if (doctorNote.trim()) {
        await api.questions.create(child.id, {
          text: doctorNote.trim(),
          customVaccineId: saved.id,
          origin: 'customVaccine',
        });
      }
      return saved;
    },
    onSettled: refresh,
    // Back to the dose it was opened from (?return=), with the new entry picked; otherwise the child page.
    onSuccess: (saved) => router.push(returnTo ? withPicked(returnTo, saved.id) : base),
  });

  const remove = useMutation({
    mutationFn: () => api.customVaccines.remove(child.id, entry!.id),
    onSettled: refresh,
    onSuccess: () => router.push(base),
  });

  const conflict = save.error instanceof ApiError && save.error.isConflict;
  const busy = save.isPending || remove.isPending;

  function onSave() {
    setSubmitted(true);
    if (!result.valid) {
      (result.errors.nameAsWritten ? nameRef : dateRef).current?.focus();
      return;
    }
    save.mutate();
  }

  return (
    <FormTemplate
      as="form"
      noValidate
      onSubmit={(e) => {
        e.preventDefault();
        onSave();
      }}
    >
      <PageHeader title={entry ? t('titleEdit') : t('title')} intro={t('intro')} />

      <fieldset
        className={s.statusGroup}
        disabled={busy}
        style={{
          display: 'flex',
          flexDirection: 'column',
          gap: 'var(--space-4)',
        }}
      >
        <FormField>
          <FieldLabel htmlFor={`${uid}-name`}>{t('nameAsWritten')}</FieldLabel>
          <Input
            ref={nameRef}
            id={`${uid}-name`}

            autoComplete="off"
            value={nameAsWritten}
            onChange={(e) => setName(e.target.value)}
            aria-invalid={!!errors.nameAsWritten}
            aria-describedby={`${uid}-name-hint${errors.nameAsWritten ? ` ${uid}-name-error` : ''}`}
          />
          <FieldHint id={`${uid}-name-hint`}>{t('nameHint')}</FieldHint>
          {errors.nameAsWritten && <FieldMessage id={`${uid}-name-error`}>{t(`errors.${errors.nameAsWritten}`)}</FieldMessage>}
        </FormField>

        <FormField>
          <FieldLabel htmlFor={`${uid}-country`}>{t('country')}</FieldLabel>
          <Input id={`${uid}-country`} autoComplete="country-name" value={country} onChange={(e) => setCountry(e.target.value)} />
        </FormField>

        <FormField>
          <DateFields
            legend={t('dateGiven')}
            monthYearOnly
            firstRef={dateRef}
            value={dateGiven}
            onChange={setDate}
            invalid={!!errors.dateGiven}
            describedBy={errors.dateGiven ? `${uid}-date-error` : undefined}
          />
          {errors.dateGiven && <FieldMessage id={`${uid}-date-error`}>{t(`errors.${errors.dateGiven}`)}</FieldMessage>}
        </FormField>

        <FormField>
          <FieldLabel htmlFor={`${uid}-notes`}>{t('doseNotes')}</FieldLabel>
          <TextArea
            id={`${uid}-notes`}

            value={doseNotes}
            onChange={(e) => setDoseNotes(e.target.value)}
            aria-describedby={`${uid}-notes-hint`}
          />
          <FieldHint id={`${uid}-notes-hint`}>{t('doseNotesHint')}</FieldHint>
        </FormField>

        <FormField>
          <FieldLabel htmlFor={`${uid}-doctor`}>{t('doctorNote')}</FieldLabel>
          <TextArea id={`${uid}-doctor`} value={doctorNote} onChange={(e) => setDoctorNote(e.target.value)} />
          <FieldHint>{t('doctorNoteHint')}</FieldHint>
        </FormField>
      </fieldset>

      {conflict && <FormError>{t('conflict')}</FormError>}
      {(save.isError && !conflict) || remove.isError ? <FormError>{tErr('saveFailed')}</FormError> : null}

      {entry &&
        (confirmDelete ? (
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
        ))}

      <ActionBar>
        <ButtonGroup>
          {/* Back where it was opened from: go back when that's the page just before, so that page's own Cancel still works. */}
          <ButtonLink
            href={cancelTo}
            onClick={(e) => {
              if (!isPreviousInAppPage(cancelTo)) return;
              e.preventDefault();
              router.back();
            }}
          >
            {t('cancel')}
          </ButtonLink>
          <Button type="submit" variant="primary" disabled={busy}>
            {save.isPending ? t('saving') : t('save')}
          </Button>
        </ButtonGroup>
      </ActionBar>
    </FormTemplate>
  );
}
