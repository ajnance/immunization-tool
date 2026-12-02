'use client';
// Screen 1c · Child Setup, cycled (SPEC.md §6.1c, extended): the child's first
// name as the title, then first name, month + year of birth (no day), whether
// they're on a delayed or alternate schedule, whether they've lived outside the
// US. Reminders are their own step after the last child (1d). Each child saves on Next; leaving and
// logging in again resumes at the first unfinished child (the route guard).
// Back keeps unsaved values in the in-memory query cache only (never browser
// storage, SPEC.md §5a).
import { useGate } from '@/components/states/States';
import { useQueryClient } from '@tanstack/react-query';
import { useRouter, useSearchParams } from 'next/navigation';
import { useTranslations } from 'next-intl';
import { use, useId, useRef, useState } from 'react';
import { DateFields } from '@/components/design-system/molecules/DateFields';

import { ApiError } from '@/lib/api/client';
import { useChildren, useUpdateChild } from '@/lib/api/hooks';
import type { Child } from '@/lib/api/schemas';
import { isoToDateInput, todayISO, type DateInput } from '@/lib/dates';
import { safeNext } from '@/lib/guards';
import { validateChildBasics } from '@/lib/validation/child';
import { setupHref } from './AddChildrenScreen';
import s from './onboarding.module.css';
import { Button } from '@/components/design-system/atoms/Button';
import { Input } from '@/components/design-system/atoms/FormControl';
import { FieldLabel, FieldMessage, FormError } from '@/components/design-system/atoms/FieldText';
import { FormField } from '@/components/design-system/molecules/FormField';
import { Choice, ChoiceGroup } from '@/components/design-system/molecules/Choice';
import { ButtonGroup } from '@/components/design-system/molecules/ButtonGroup';
import { ActionBar } from '@/components/design-system/organisms/ActionBar';
import { FormTemplate } from '@/components/design-system/templates/FormTemplate';

const draftKey = (id: string) => ['setupDraft', id] as const;

interface SetupValues {
  name: string;
  birth: DateInput; // month + year
  alternateSchedule: '' | 'yes' | 'no' | 'notSure';
  livedOutsideUs: '' | 'yes' | 'no';
}

export function ChildSetupScreen({ mode, params }: { mode: 'onboarding' | 'later'; params: Promise<{ childId: string }> }) {
  const t = useTranslations('childSetup');
  // This route instance's own params. useParams() follows the current URL, and
  // Next keeps the previous step mounted (hidden), so it would re-render as the
  // visible child and churn per-child form state.
  const { childId } = use(params);
  const search = useSearchParams();
  const childrenQ = useChildren();
  const children = childrenQ.data;
  const [conflict, setConflict] = useState(false);
  const gate = useGate([childrenQ], !children);

  if (gate || !children) return gate;
  const start = mode === 'later' ? Number(search.get('start') ?? 0) : 0;
  const from = safeNext(search.get('from')) ?? '/';
  const cycle = [...children].filter((c) => c.setupOrder >= start).sort((a, b) => a.setupOrder - b.setupOrder);
  const index = cycle.findIndex((c) => c.id === childId);
  if (index < 0) return null; // the shell shows not-found for unknown ids

  const child = cycle[index];
  const nav = { start, from };
  return (
    // Remount on a new child, or when a reload after 409 brings a newer record.
    <SetupForm
      key={`${child.id}:${child.updatedAt}`}
      progress={t('progress', { current: index + 1, total: cycle.length })}
      conflict={conflict}
      child={child}
      mode={mode}
      prevHref={index > 0 ? setupHref(mode, cycle[index - 1].id, nav) : null}
      nextHref={index < cycle.length - 1 ? setupHref(mode, cycle[index + 1].id, nav) : null}
      // Onboarding goes on to Reminders (1d), which finishes onboarding.
      finishHref={mode === 'onboarding' ? '/onboarding/reminders' : from}
      onConflict={() => setConflict(true)}
    />
  );
}

function SetupForm(props: {
  progress: string;
  conflict: boolean;
  child: Child;
  mode: 'onboarding' | 'later';
  prevHref: string | null;
  nextHref: string | null;
  finishHref: string;
  onConflict(): void;
}) {
  const { progress, conflict, child, mode, prevHref, nextHref, finishHref, onConflict } = props;
  const t = useTranslations('childSetup');
  const tErr = useTranslations('errors');
  const router = useRouter();
  const qc = useQueryClient();
  const update = useUpdateChild();

  const [values, setValues] = useState<SetupValues>(
    () =>
      qc.getQueryData<SetupValues>(draftKey(child.id)) ?? {
        name: child.name,
        birth: { ...isoToDateInput(child.dateOfBirth), day: '' },
        alternateSchedule: child.alternateSchedule ?? '',
        livedOutsideUs: child.livedOutsideUs ?? '',
      },
  );
  const [submitted, setSubmitted] = useState(false);
  const [saveError, setSaveError] = useState(false);
  const nameRef = useRef<HTMLInputElement>(null);
  const birthRef = useRef<HTMLSelectElement | HTMLInputElement>(null);
  // Unique ids: Next keeps the previous step mounted (hidden), so fixed ids would collide.
  const uid = useId();
  const ids = {
    name: `${uid}-name`,
    nameErr: `${uid}-name-error`,
    birthErr: `${uid}-birth-error`,
    birthWarn: `${uid}-birth-warning`,
  };

  const { errors, warnings, valid, dobISO } = validateChildBasics({ name: values.name, birth: values.birth }, todayISO());
  const showErrors = submitted ? errors : {};
  const isLast = nextHref === null;
  const saving = update.isPending;
  // First name as the page title; falls back to the saved name while the field is empty.
  const displayName = values.name.trim() || child.name;

  function set<K extends keyof SetupValues>(key: K, value: SetupValues[K]) {
    setValues((v) => ({ ...v, [key]: value }));
    setSaveError(false);
  }

  function back() {
    if (!prevHref) return;
    qc.setQueryData(draftKey(child.id), values); // values kept for when they return
    router.push(prevHref);
  }

  async function next() {
    setSubmitted(true);
    if (!valid || !dobISO) {
      // Focus the first field with an error (SPEC.md §9).
      (errors.name ? nameRef : birthRef).current?.focus();
      return;
    }
    // Keep a full date already on file (e.g. from My Account) if the month and year didn't change.
    const sameMonth = child.dateOfBirth?.slice(0, 7) === dobISO.slice(0, 7);
    try {
      await update.mutateAsync({
        id: child.id,
        patch: {
          name: values.name.trim(),
          dateOfBirth: sameMonth ? child.dateOfBirth : dobISO,
          dateOfBirthPrecision: sameMonth ? child.dateOfBirthPrecision : 'month',
          alternateSchedule: values.alternateSchedule || undefined,
          livedOutsideUs: values.livedOutsideUs || undefined,
          setupComplete: true,
          updatedAt: child.updatedAt,
        },
      });
      qc.removeQueries({ queryKey: draftKey(child.id) });
      if (!isLast) {
        router.push(nextHref);
        return;
      }
      if (mode === 'onboarding') router.push(finishHref);
      else router.replace(finishHref);
    } catch (e) {
      if (e instanceof ApiError && e.isConflict) {
        qc.removeQueries({ queryKey: draftKey(child.id) });
        onConflict();
      } else {
        setSaveError(true);
      }
    }
  }

  return (
    <FormTemplate
      as="form"
      noValidate
      onSubmit={(e) => {
        e.preventDefault();
        next();
      }}
    >
      <p className={s.progress}>{progress}</p>
      {conflict && (
        <p role="alert" className={s.notice}>
          {t('conflict')}
        </p>
      )}
      <header className={s.titleBlock}>
        <h1>{displayName}</h1>
        <p className={s.subtitle}>{t('subtitle')}</p>
      </header>

      <fieldset className={s.fields} disabled={saving}>
        <FormField>
          <FieldLabel htmlFor={ids.name}>{t('name')}</FieldLabel>
          <Input
            ref={nameRef}
            id={ids.name}

            autoComplete="off"
            value={values.name}
            onChange={(e) => set('name', e.target.value)}
            aria-invalid={!!showErrors.name}
            aria-describedby={showErrors.name ? ids.nameErr : undefined}
          />
          {showErrors.name && <FieldMessage id={ids.nameErr}>{t(showErrors.name)}</FieldMessage>}
        </FormField>

        <FormField>
          <DateFields
            legend={t('birth')}
            monthYearOnly
            firstRef={birthRef}
            value={values.birth}
            onChange={(v) => set('birth', v)}
            invalid={!!showErrors.birth}
            describedBy={showErrors.birth ? ids.birthErr : warnings.birth ? ids.birthWarn : undefined}
          />
          {showErrors.birth && <FieldMessage id={ids.birthErr}>{t(showErrors.birth)}</FieldMessage>}
          {!showErrors.birth && warnings.birth && (
            <FieldMessage id={ids.birthWarn} tone="warning">
              {t(warnings.birth)}
            </FieldMessage>
          )}
        </FormField>

        <RadioQuestion
          legend={t('scheduleQuestion', { name: displayName })}
          hint={t('scheduleHint')}
          value={values.alternateSchedule}
          options={[
            ['yes', t('yes')],
            ['no', t('no')],
            ['notSure', t('notSure')],
          ]}
          onChange={(v) => set('alternateSchedule', v as SetupValues['alternateSchedule'])}
        />

        <RadioQuestion
          legend={t('abroadQuestion', { name: displayName })}
          value={values.livedOutsideUs}
          options={[
            ['yes', t('yes')],
            ['no', t('no')],
          ]}
          onChange={(v) => set('livedOutsideUs', v as SetupValues['livedOutsideUs'])}
        />
      </fieldset>

      {saveError && <FormError>{tErr('saveFailed')}</FormError>}

      <ActionBar>
        <ButtonGroup>
          {prevHref && (
            <Button type="button" onClick={back} disabled={saving}>
              {t('back')}
            </Button>
          )}
          <Button type="submit" variant="primary" disabled={saving}>
            {saving ? t('saving') : !isLast ? t('next') : mode === 'onboarding' ? t('continue') : t('finish')}
          </Button>
        </ButtonGroup>
      </ActionBar>
    </FormTemplate>
  );
}

/** A labeled set of radio options in a row (Yes / No / Not sure). Optional to answer. */
function RadioQuestion(props: { legend: string; hint?: string; value: string; options: Array<[value: string, label: string]>; onChange(value: string): void }) {
  const { legend, hint, value, options, onChange } = props;
  const name = useId(); // unique: hidden copies of this page stay mounted
  return (
    <ChoiceGroup legend={legend} layout="wrap" hint={hint} hintId={`${name}-hint`} aria-describedby={hint ? `${name}-hint` : undefined}>
      {options.map(([v, label]) => (
        <Choice key={v} type="radio" shape="pill" name={name} value={v} label={label} checked={value === v} onChange={() => onChange(v)} />
      ))}
    </ChoiceGroup>
  );
}
