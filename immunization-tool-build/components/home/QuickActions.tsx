'use client';
// Home quick actions: Record, Appointment and Question, each opening a popup.
// Appointment adds a checkup or seasonal vaccination appointment (not a single "next appointment").
// Record picks the child, then goes to Add to record (4a) for that child.
// Appointment and Question are saved right in the popup (no redirect) to the
// child's account data, so they show on that child's schedule page (2) and in
// Visit Prep (5); a toast above the tab bar confirms it.
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useFormatter, useTranslations } from 'next-intl';
import { useId, useRef, useState } from 'react';
import { DateFields } from '@/components/design-system/molecules/DateFields';
import { useScheduleText } from '@/components/schedule/useScheduleText';
import { PlusIcon } from '@/components/shell/icons';
import { Dialog as Modal } from '@/components/design-system/organisms/Dialog';
import { Toast } from '@/components/design-system/molecules/Toast';
import { ApiError } from '@/lib/api/client';
import { useCreateQuestion, useUpdateChild } from '@/lib/api/hooks';
import type { Appointment, AppointmentType, SetUpChild } from '@/lib/api/schemas';
import { catalog } from '@/lib/data';
import { checkDateInput, compareISO, emptyDateInput, isoToDateInput, todayISO, type DateInput } from '@/lib/dates';
import s from './home.module.css';
import { Button } from '@/components/design-system/atoms/Button';
import { LinkButton } from '@/components/design-system/atoms/TextLink';
import { Select, TextArea } from '@/components/design-system/atoms/FormControl';
import { FieldMessage, FormError } from '@/components/design-system/atoms/FieldText';
import { FormField } from '@/components/design-system/molecules/FormField';
import { Choice, ChoiceGroup } from '@/components/design-system/molecules/Choice';

type Which = 'record' | 'appointment' | 'question';

export function QuickActions({ kids }: { kids: SetUpChild[] }) {
  const t = useTranslations('home.quick');
  const router = useRouter();
  const [open, setOpen] = useState<Which | null>(null);
  // child: the schedule link in the toast (only when the save was for one child).
  const [saved, setSaved] = useState<{ text: string; child?: SetUpChild; n: number } | null>(null);

  function start(which: Which) {
    setSaved(null);
    // One child: nothing to choose, go straight to their record page.
    if (which === 'record' && kids.length === 1) return router.push(`/child/${kids[0].id}/add?from=%2F`);
    setOpen(which);
  }

  return (
    <>
      <div className={s.quick} role="group" aria-label={t('label')}>
        {(['record', 'appointment', 'question'] as const).map((w) => (
          <Button key={w} className={s.quickBtn} icon={PlusIcon} aria-haspopup="dialog" onClick={() => start(w)}>
            {t(w)}
          </Button>
        ))}
      </div>
      {saved && (
        // Keyed per save, so a second save restarts the timer.
        <Toast key={saved.n} onDone={() => setSaved(null)}>
          {saved.text} {saved.child && <Link href={`/child/${saved.child.id}`}>{t('viewSchedule', { name: saved.child.name })}</Link>}
        </Toast>
      )}

      {open === 'record' && <RecordDialog kids={kids} onClose={() => setOpen(null)} />}
      {open === 'appointment' && (
        <AppointmentDialog
          kids={kids}
          onClose={() => setOpen(null)}
          onSaved={(child, text) => {
            setOpen(null);
            setSaved((p) => ({ child, text, n: (p?.n ?? 0) + 1 }));
          }}
        />
      )}
      {open === 'question' && (
        <QuestionDialog
          kids={kids}
          onClose={() => setOpen(null)}
          onSaved={(child, text) => {
            setOpen(null);
            setSaved((p) => ({ child, text, n: (p?.n ?? 0) + 1 }));
          }}
        />
      )}
    </>
  );
}

/** Record: choose the child, then go to their Add to record page (the editing banner shows the child). */
function RecordDialog({ kids, onClose }: { kids: SetUpChild[]; onClose(): void }) {
  const t = useTranslations('home.quick');
  const router = useRouter();
  const promptId = useId();
  return (
    <Modal title={t('recordTitle')} onClose={onClose} testId="record-dialog">
      <div role="group" aria-labelledby={promptId} className={s.pickList}>
        <p id={promptId} className={s.pickPrompt}>
          {t('recordPrompt')}
        </p>
        <ul>
          {kids.map((c) => (
            <li key={c.id}>
              <Button
                type="button"
                block
                onClick={() => {
                  onClose();
                  router.push(`/child/${c.id}/add?from=%2F`);
                }}
              >
                {c.name}
              </Button>
            </li>
          ))}
        </ul>
      </div>
    </Modal>
  );
}

/** Which children (Appointment): checkboxes, with "All children" first when there are 2+. */
function ChildrenChoice(props: {
  legend: string;
  kids: SetUpChild[];
  value: string[];
  onChange(ids: string[]): void;
  error?: string;
  firstRef?: React.Ref<HTMLInputElement>;
}) {
  const { legend, kids, value, onChange, error, firstRef } = props;
  const t = useTranslations('home.quick');
  const name = useId();
  const all = kids.length > 1 && kids.every((c) => value.includes(c.id));
  return (
    <ChoiceGroup legend={legend} layout="wrap" error={error} errorId={`${name}-err`} aria-describedby={error ? `${name}-err` : undefined}>
      {kids.length > 1 && (
        <Choice
          ref={firstRef}
          type="checkbox"
          shape="pill"
          label={t('allChildren')}
          checked={all}
          onChange={(e) => onChange(e.target.checked ? kids.map((c) => c.id) : [])}
        />
      )}
      {kids.map((c, i) => (
        <Choice
          key={c.id}
          ref={kids.length === 1 && i === 0 ? firstRef : undefined}
          type="checkbox"
          shape="pill"
          label={c.name}
          checked={value.includes(c.id)}
          onChange={(e) =>
            onChange(e.target.checked ? kids.filter((k) => k.id === c.id || value.includes(k.id)).map((k) => k.id) : value.filter((id) => id !== c.id))
          }
        />
      ))}
    </ChoiceGroup>
  );
}

/** Which child: radio cards; preselected when there's only one. */
function ChildChoice(props: {
  legend: string;
  kids: SetUpChild[];
  value: string;
  onChange(id: string): void;
  error?: string;
  firstRef?: React.Ref<HTMLInputElement>;
}) {
  const { legend, kids, value, onChange, error, firstRef } = props;
  const name = useId();
  return (
    <ChoiceGroup legend={legend} layout="wrap" error={error} errorId={`${name}-err`} aria-describedby={error ? `${name}-err` : undefined}>
      {kids.map((c, i) => (
        <Choice
          key={c.id}
          ref={i === 0 ? firstRef : undefined}
          type="radio"
          shape="pill"
          name={name}
          value={c.id}
          label={c.name}
          checked={value === c.id}
          onChange={() => onChange(c.id)}
        />
      ))}
    </ChoiceGroup>
  );
}

function Buttons({ busy, onCancel }: { busy: boolean; onCancel(): void }) {
  const t = useTranslations('home.quick');
  return (
    <>
      <Button type="button" onClick={onCancel}>
        {t('cancel')}
      </Button>
      <Button type="submit" variant="primary" disabled={busy}>
        {busy ? t('saving') : t('save')}
      </Button>
    </>
  );
}

/**
 * Appointment: one or more children (or all), the type (checkup or seasonal vaccination) and month / day / year;
 * added to each picked child's appointments in place. Also opened from Visit Prep (5) with just that child.
 * With `editing` (Visit Prep's Edit): the same form filled in for that appointment of the one child, saved in
 * place, plus "Delete appointment" (asks first).
 */
export function AppointmentDialog({
  kids,
  onClose,
  onSaved,
  editing,
}: {
  kids: SetUpChild[];
  onClose(): void;
  onSaved(child: SetUpChild | undefined, text: string): void;
  editing?: Appointment;
}) {
  const t = useTranslations('home.quick');
  const tAppt = useTranslations('appointments');
  const tVisit = useTranslations('visitPrep');
  const tErr = useTranslations('errors');
  const text = useScheduleText();
  const format = useFormatter();
  const update = useUpdateChild();
  const uid = useId();
  const [childIds, setChildIds] = useState<string[]>(kids.length === 1 ? [kids[0].id] : []);
  const chosen = kids.filter((c) => childIds.includes(c.id));
  const [type, setType] = useState<AppointmentType | ''>(editing?.type ?? '');
  const [date, setDate] = useState<DateInput>(editing ? isoToDateInput(editing.date) : emptyDateInput);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [errors, setErrors] = useState<{ child?: string; type?: string; date?: string }>({});
  const childRef = useRef<HTMLInputElement>(null);
  const typeRef = useRef<HTMLInputElement>(null);
  const dateRef = useRef<HTMLSelectElement | HTMLInputElement>(null);

  function submit() {
    const next: typeof errors = {};
    if (!chosen.length) next.child = t('errors.childrenRequired');
    if (!type) next.type = tAppt('errors.typeRequired');
    const c = checkDateInput(date);
    let iso: string | undefined;
    if (c.kind === 'empty' || c.kind === 'incomplete') next.date = tVisit('errors.dateRequired');
    else if (c.kind === 'invalid') next.date = tVisit('errors.dateInvalid');
    else if (compareISO(c.iso, todayISO()) < 0) next.date = tVisit('errors.inPast');
    else iso = c.iso;
    setErrors(next);
    if (!chosen.length || !type || !iso) {
      (next.child ? childRef : next.type ? typeRef : dateRef).current?.focus();
      return;
    }
    const when = iso;
    const kind = type;
    // One save per child (each has its own version); stops at the first failure.
    (async () => {
      try {
        for (const c of chosen) {
          const appointments = editing
            ? (c.appointments ?? []).map((a) => (a.id === editing.id ? { ...a, date: when, type: kind } : a))
            : [...(c.appointments ?? []), { id: crypto.randomUUID(), date: when, type: kind }];
          await update.mutateAsync({ id: c.id, patch: { appointments, updatedAt: c.updatedAt } });
        }
      } catch {
        return; // update.isError shows the message
      }
      const names = format.list(
        chosen.map((c) => c.name),
        { type: 'conjunction' },
      );
      onSaved(chosen.length === 1 ? chosen[0] : undefined, t('appointmentSaved', { type: tAppt(`type.${kind}`), name: names, date: text.date(when) }));
    })();
  }

  function remove() {
    if (!editing) return;
    const c = kids[0];
    update.mutate(
      { id: c.id, patch: { appointments: (c.appointments ?? []).filter((a) => a.id !== editing.id), updatedAt: c.updatedAt } },
      { onSuccess: () => onSaved(c, tAppt('deleted', { type: tAppt(`type.${editing.type}`), date: text.date(editing.date) })) },
    );
  }

  const conflict = update.error instanceof ApiError && update.error.isConflict;
  return (
    <Modal
      title={editing ? tAppt('editTitle') : t('appointmentTitle')}
      onClose={onClose}
      testId="appointment-dialog"
      onSubmit={(e) => {
        e.preventDefault();
        submit();
      }}
      footer={<Buttons busy={update.isPending} onCancel={onClose} />}
    >
      {!editing && (
        <ChildrenChoice
          legend={t('appointmentChildren')}
          kids={kids}
          value={childIds}
          onChange={(ids) => {
            setChildIds(ids);
            setErrors((e) => ({ ...e, child: undefined }));
          }}
          error={errors.child}
          firstRef={childRef}
        />
      )}
      <ChoiceGroup
        legend={tAppt('typeLegend')}
        layout="wrap"
        error={errors.type}
        errorId={`${uid}-type-err`}
        aria-describedby={errors.type ? `${uid}-type-err` : undefined}
      >
        {(['checkup', 'seasonal'] as const).map((k, i) => (
          <Choice
            key={k}
            ref={i === 0 ? typeRef : undefined}
            type="radio"
            shape="pill"
            name={`${uid}-type`}
            value={k}
            label={tAppt(`type.${k}`)}
            checked={type === k}
            onChange={() => {
              setType(k);
              setErrors((e) => ({ ...e, type: undefined }));
            }}
          />
        ))}
      </ChoiceGroup>
      <div>
        <DateFields
          legend={t('appointmentDate')}
          value={date}
          firstRef={dateRef}
          onChange={(v) => {
            setDate(v);
            setErrors((e) => ({ ...e, date: undefined }));
          }}
          invalid={!!errors.date}
          describedBy={errors.date ? `${uid}-date-err` : undefined}
        />
        {errors.date && <FieldMessage id={`${uid}-date-err`}>{errors.date}</FieldMessage>}
      </div>
      {editing &&
        (confirmDelete ? (
          <div className={s.confirmBox} role="group" aria-label={tAppt('deleteConfirm')}>
            <p>{tAppt('deleteConfirm')}</p>
            <div className={s.confirmButtons}>
              <Button type="button" onClick={() => setConfirmDelete(false)} disabled={update.isPending}>
                {tAppt('keep')}
              </Button>
              <Button type="button" variant="primary" onClick={remove} disabled={update.isPending}>
                {tAppt('deleteYes')}
              </Button>
            </div>
          </div>
        ) : (
          <div>
            <LinkButton type="button" onClick={() => setConfirmDelete(true)} disabled={update.isPending}>
              {tAppt('delete')}
            </LinkButton>
          </div>
        ))}
      {update.isError && <FormError>{conflict ? t('errors.conflict') : tErr('saveFailed')}</FormError>}
    </Modal>
  );
}

/**
 * Question: child, an optional vaccine, and the question; saved in place.
 * Also opened from a vaccine page (6a) with that page's child and vaccine preselected.
 */
export function QuestionDialog(props: {
  kids: SetUpChild[];
  onClose(): void;
  onSaved(child: SetUpChild, text: string): void;
  initialChildId?: string;
  initialVaccineId?: string;
  origin?: 'manual' | 'vaccineDetail';
}) {
  const { kids, onClose, onSaved, initialChildId, initialVaccineId, origin = 'manual' } = props;
  const t = useTranslations('home.quick');
  const tErr = useTranslations('errors');
  const text = useScheduleText();
  const uid = useId();
  const [childId, setChildId] = useState(initialChildId ?? (kids.length === 1 ? kids[0].id : ''));
  const child = kids.find((c) => c.id === childId);
  const create = useCreateQuestion(childId);
  const [vaccineId, setVaccineId] = useState(initialVaccineId ?? '');
  const [question, setQuestion] = useState('');
  const [errors, setErrors] = useState<{ child?: string; question?: string }>({});
  const childRef = useRef<HTMLInputElement>(null);
  const questionRef = useRef<HTMLTextAreaElement>(null);

  function submit() {
    const next: typeof errors = {};
    if (!child) next.child = t('errors.childRequired');
    if (!question.trim()) next.question = t('errors.questionRequired');
    setErrors(next);
    if (!child || next.question) {
      (next.child ? childRef : questionRef).current?.focus();
      return;
    }
    create.mutate(
      { text: question.trim(), vaccineId: vaccineId || undefined, origin },
      { onSuccess: () => onSaved(child, t('questionSaved', { name: child.name })) },
    );
  }

  return (
    <Modal
      title={t('questionTitle')}
      onClose={onClose}
      testId="question-dialog"
      onSubmit={(e) => {
        e.preventDefault();
        submit();
      }}
      footer={<Buttons busy={create.isPending} onCancel={onClose} />}
    >
      <ChildChoice
        legend={t('questionChild')}
        kids={kids}
        value={childId}
        onChange={(id) => {
          setChildId(id);
          setErrors((e) => ({ ...e, child: undefined }));
        }}
        error={errors.child}
        firstRef={childRef}
      />
      <FormField>
        <label htmlFor={`${uid}-vaccine`} className={s.fieldLabel}>
          {t('vaccine')}
        </label>
        <Select id={`${uid}-vaccine`} value={vaccineId} onChange={(e) => setVaccineId(e.target.value)}>
          <option value="">{t('vaccineNone')}</option>
          {catalog.vaccines.map((v) => (
            <option key={v.id} value={v.id}>
              {text.vaccineName(v.id)}
            </option>
          ))}
        </Select>
      </FormField>
      <FormField>
        <label htmlFor={`${uid}-question`} className={s.fieldLabel}>
          {t('questionLabel')}
        </label>
        <TextArea
          ref={questionRef}
          id={`${uid}-question`}

          value={question}
          onChange={(e) => {
            setQuestion(e.target.value);
            setErrors((x) => ({ ...x, question: undefined }));
          }}
          aria-invalid={!!errors.question || undefined}
          aria-describedby={errors.question ? `${uid}-question-err` : undefined}
        />
        {errors.question && <FieldMessage id={`${uid}-question-err`}>{errors.question}</FieldMessage>}
      </FormField>
      {create.isError && <FormError>{tErr('saveFailed')}</FormError>}
    </Modal>
  );
}
