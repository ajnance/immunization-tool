'use client';
// Screen 5 · Visit Prep (SPEC.md §6.5), one child at a time (the selector
// switches child; SPEC.md §13 default). A dropdown at the top picks one of the
// caregiver-entered appointments; the vaccines shown are those offered at that
// kind of appointment (checkup: schedule doses + any-time vaccines such as
// COVID-19; seasonal vaccination: flu, COVID-19…), open questions grouped by vaccine
// then general, doses marked not sure, About the child (delayed schedule, lived
// outside the US, medical conditions, past reactions; moved here from the child
// page), and the pediatrician's contact.
// Actions: add a question (Home's popup, this child picked), edit / resolve one,
// add an appointment, print.
import { useGate } from '@/components/states/States';
import Link from 'next/link';
import { useTranslations } from 'next-intl';
import { useId, useState } from 'react';
import { DoseChip } from '@/components/design-system/atoms/Chip';
import { useScheduleText } from '@/components/schedule/useScheduleText';
import { AppointmentDialog, QuestionDialog } from '@/components/home/QuickActions';
import { PlusIcon } from '@/components/shell/icons';
import { Toast } from '@/components/design-system/molecules/Toast';
import { useSelectedChild } from '@/components/shell/SelectedChild';
import { useChildRecord, useQuestions, useUpdateQuestion } from '@/lib/api/hooks';
import type { Appointment, ChildRecord, Question, SetUpChild } from '@/lib/api/schemas';
import { upcomingAppointments } from '@/lib/appointments';
import { schedule } from '@/lib/data';
import { todayISO } from '@/lib/dates';
import { doseTarget, vaccinesForAppointment } from '@/lib/schedule';
import { useChildSchedule } from '@/lib/schedule/useChildSchedule';
import s from './visitPrep.module.css';
import { Button, ButtonLink } from '@/components/design-system/atoms/Button';
import { Select, TextArea } from '@/components/design-system/atoms/FormControl';
import { FormField } from '@/components/design-system/molecules/FormField';
import { LinkButton, TextLink } from '@/components/design-system/atoms/TextLink';
import { PageHeader, ScreenTemplate, SectionHeader } from '@/components/design-system/templates/ScreenTemplate';

export function VisitPrepScreen() {
  const t = useTranslations('visitPrep');
  const { selected } = useSelectedChild();
  if (!selected) {
    return (
      <ScreenTemplate>
        <h1>{t('title')}</h1>
        <p className={s.muted}>{t('noChild')}</p>
        <ButtonLink href="/children/add?from=%2Fvisit-prep" variant="primary">
          {t('addChild')}
        </ButtonLink>
      </ScreenTemplate>
    );
  }
  // Remount per child so drafts don't carry across a switch.
  return <VisitPrep key={selected.id} child={selected} />;
}

function VisitPrep({ child }: { child: SetUpChild }) {
  const t = useTranslations('visitPrep');
  const tSetup = useTranslations('childSetup');
  const text = useScheduleText();
  const recordQ = useChildRecord(child.id);
  const questionsQ = useQuestions(child.id);
  const record = recordQ.data;
  const questions = questionsQ.data;
  const sched = useChildSchedule(child);
  const { children } = useSelectedChild();
  const [asking, setAsking] = useState(false);
  const [saved, setSaved] = useState<{ text: string; n: number } | null>(null);
  // The appointment form: 'new' (Add appointment +) or the appointment being edited.
  const [apptForm, setApptForm] = useState<'new' | Appointment | null>(null);
  const appointments = upcomingAppointments(child);
  const [apptId, setApptId] = useState<string | undefined>(appointments[0]?.id);
  const gate = useGate([recordQ, questionsQ], !record || !questions || !sched);
  if (gate || !record || !questions || !sched) return gate;

  // About the child (moved here from the child page): what the pediatrician may want to know.
  const answer = (v: string | undefined) => (v ? tSetup(v as 'yes' | 'no' | 'notSure') : undefined);
  const about = [
    [t('about.alternate'), answer(child.alternateSchedule)],
    [t('about.abroad'), answer(child.livedOutsideUs)],
    [t('about.conditions'), child.medicalConditions],
    [t('about.reactions'), child.priorReactions],
  ].filter(([, v]) => v?.trim()) as Array<[string, string]>;

  // The appointment picked at the top (soonest by default). With none, what's due today, checkup and seasonal alike.
  const appointment = appointments.find((a) => a.id === apptId) ?? appointments[0];
  const forVisit = vaccinesForAppointment(
    {
      child: { dateOfBirth: child.dateOfBirth, createdAt: child.createdAt },
      doses: record.doses,
      exemptions: record.exemptions,
      schedule,
    },
    appointment?.date ?? todayISO(),
    appointment?.type,
  );
  const likelyDue = forVisit.doses;
  const seasonalDue = forVisit.seasonal;
  const dueTitle = !appointment ? t('dueNow') : appointment.type === 'seasonal' ? t('dueAtSeasonal') : t('dueAtCheckup');
  const notSure = sched.series.flatMap((x) => x.doses).filter((d) => d.state === 'needsInfo');
  const open = questions.filter((q) => !q.resolved);
  const resolved = questions.filter((q) => q.resolved);

  return (
    <ScreenTemplate>
      <PageHeader
        title={t('title')}
        actions={
          <Button className="no-print" onClick={() => window.print()}>
            {t('print')}
          </Button>
        }
      />
      <p className={`${s.muted} print-only`}>{t('printHeading', { name: child.name })}</p>

      <AppointmentPicker
        appointments={appointments}
        value={appointment?.id}
        onChange={setApptId}
        onAdd={() => {
          setSaved(null);
          setApptForm('new');
        }}
        onEdit={(a) => {
          setSaved(null);
          setApptForm(a);
        }}
      />

      <section className={s.section} aria-labelledby="vp-due">
        <h2 id="vp-due">{dueTitle}</h2>
        {likelyDue.length || seasonalDue.length ? (
          <ul className={s.list}>
            {likelyDue.map((d) => (
              <li key={`${d.vaccineId}-${d.doseNumber}`} className={s.item}>
                <span>
                  <TextLink href={`/vaccines/${d.vaccineId}`} standalone className={s.strong}>
                    {text.vaccineName(d.vaccineId)}
                  </TextLink>{' '}
                  · {text.doseLabel(d.doseNumber)}
                </span>
                <DoseChip state={text.chipState(d)} label={text.stateLabel(d, child.name)} />
              </li>
            ))}
            {seasonalDue.map((x) => (
              <li key={x.vaccineId} className={s.item}>
                <TextLink href={`/vaccines/${x.vaccineId}`} standalone className={s.strong}>
                  {text.vaccineName(x.vaccineId)}
                </TextLink>
                <DoseChip state={x.state} label={text.seasonalLabel(x)} />
              </li>
            ))}
          </ul>
        ) : (
          <p className={s.muted}>{appointment?.type === 'seasonal' ? t('nothingSeasonal') : t('nothingDue')}</p>
        )}
      </section>

      <section className={s.section} aria-labelledby="vp-questions">
        {/* Title with "Add a question +" (under it on a phone); it opens Home's question popup with this child picked. */}
        <SectionHeader
          title={t('questionsTitle')}
          titleId="vp-questions"
          actions={
            <Button
              className="no-print"
              icon={PlusIcon}
              aria-haspopup="dialog"
              onClick={() => {
                setSaved(null);
                setAsking(true);
              }}
            >
              {t('addLabel')}
            </Button>
          }
        />
        <QuestionGroups child={child} record={record} questions={open} />
        {/* Resolved questions (with their answers) are on their own page. */}
        <TextLink href={`/visit-prep/past?child=${child.id}`} standalone className={`${s.pastLink} no-print`}>
          {t('pastLink', { count: resolved.length })}
        </TextLink>
      </section>

      {asking && (
        <QuestionDialog
          kids={children}
          initialChildId={child.id}
          onClose={() => setAsking(false)}
          onSaved={(_, msg) => {
            setAsking(false);
            setSaved((p) => ({ text: msg, n: (p?.n ?? 0) + 1 }));
          }}
        />
      )}
      {apptForm && (
        <AppointmentDialog
          kids={[child]}
          editing={apptForm === 'new' ? undefined : apptForm}
          onClose={() => setApptForm(null)}
          onSaved={(_, msg) => {
            setApptForm(null);
            setSaved((p) => ({ text: msg, n: (p?.n ?? 0) + 1 }));
          }}
        />
      )}
      {saved && (
        // Keyed per save, so a second save restarts the timer.
        <Toast key={saved.n} onDone={() => setSaved(null)}>
          {saved.text}
        </Toast>
      )}

      {notSure.length > 0 && (
        <section className={s.section} aria-labelledby="vp-notsure">
          <h2 id="vp-notsure">{t('notSureTitle')}</h2>
          <p className={s.muted}>{t('notSureIntro')}</p>
          <ul className={s.list}>
            {notSure.map((d) => (
              <li key={`${d.vaccineId}-${d.doseNumber}`}>
                <Link href={`/child/${child.id}/dose/${doseTarget(d).vaccineId}/${doseTarget(d).doseNumber}`} className={s.item}>
                  <span className={`${s.strong} target-link`}>
                    {text.vaccineName(d.vaccineId)} · {text.doseLabel(d.doseNumber)}
                  </span>
                  <DoseChip state="needsInfo" label={text.stateLabel(d)} />
                </Link>
              </li>
            ))}
          </ul>
        </section>
      )}

      {about.length > 0 && (
        <section className={s.section} aria-labelledby="vp-about">
          <h2 id="vp-about">{t('aboutTitle', { name: child.name })}</h2>
          <dl className={s.about}>
            {about.map(([k, v]) => (
              <div key={k}>
                <dt>{k}</dt>
                <dd>{v}</dd>
              </div>
            ))}
          </dl>
        </section>
      )}

      <section className={s.section} aria-labelledby="vp-ped">
        <h2 id="vp-ped">{t('pediatricianTitle')}</h2>
        {child.pediatrician?.name || child.pediatrician?.phone ? (
          <div className={s.contact}>
            {child.pediatrician.name && <p className={s.strong}>{child.pediatrician.name}</p>}
            {child.pediatrician.practice && <p className={s.muted}>{child.pediatrician.practice}</p>}
            {child.pediatrician.phone && (
              // The number itself is the call link (no separate Call button).
              <TextLink href={`tel:${child.pediatrician.phone.replace(/[^\d+]/g, '')}`} standalone className={s.phone}>
                {child.pediatrician.phone}
              </TextLink>
            )}
          </div>
        ) : (
          <p className={s.muted}>
            {t('noPediatrician')}{' '}
            <Link href={`/child/${child.id}/edit`} className="no-print">
              {t('addPediatrician')}
            </Link>
          </p>
        )}
      </section>
    </ScreenTemplate>
  );
}

/**
 * The appointment Visit Prep is for: a dropdown of upcoming appointments (date · Checkup / Seasonal vaccination),
 * soonest first, "Add appointment +" (Home's popup, this child only) and Edit (the same popup filled in for the
 * picked appointment, with Delete).
 */
function AppointmentPicker(props: { appointments: Appointment[]; value?: string; onChange(id: string): void; onAdd(): void; onEdit(a: Appointment): void }) {
  const { appointments, value, onChange, onAdd, onEdit } = props;
  const picked = appointments.find((a) => a.id === value);
  const t = useTranslations('visitPrep');
  const tAppt = useTranslations('appointments');
  const text = useScheduleText();
  const uid = useId();
  return (
    <section className={s.appointment} aria-labelledby={`${uid}-title`}>
      <SectionHeader
        title={t('appointmentTitle')}
        titleId={`${uid}-title`}
        actions={
          <Button type="button" className="no-print" icon={PlusIcon} aria-haspopup="dialog" onClick={onAdd}>
            {tAppt('add')}
          </Button>
        }
      />
      {appointments.length ? (
        <FormField>
          <label htmlFor={`${uid}-select`} className="visually-hidden">
            {tAppt('selectLabel')}
          </label>
          <div className={s.apptPick}>
            <Select id={`${uid}-select`} value={value} onChange={(e) => onChange(e.target.value)}>
              {appointments.map((a) => (
                <option key={a.id} value={a.id}>
                  {tAppt('option', { date: text.date(a.date), type: tAppt(`type.${a.type}`) })}
                </option>
              ))}
            </Select>
            {picked && (
              <Button
                type="button"
                className="no-print"
                aria-haspopup="dialog"
                aria-label={tAppt('editLabel', { type: tAppt(`type.${picked.type}`), date: text.date(picked.date) })}
                onClick={() => onEdit(picked)}
              >
                {tAppt('edit')}
              </Button>
            )}
          </div>
        </FormField>
      ) : (
        <p className={s.muted}>{t('noAppointment')}</p>
      )}
    </section>
  );
}

/** Questions grouped by vaccine (or custom vaccine), then general. */
export function QuestionGroups({ child, record, questions }: { child: SetUpChild; record: ChildRecord; questions: Question[] }) {
  const t = useTranslations('visitPrep');
  const text = useScheduleText();
  if (!questions.length) return <p className={s.muted}>{t('noQuestions')}</p>;

  const groups = new Map<string, { label: string; href?: string; items: Question[] }>();
  for (const q of questions) {
    const custom = q.customVaccineId ? record.customVaccines.find((c) => c.id === q.customVaccineId) : undefined;
    const key = q.vaccineId ? `v:${q.vaccineId}` : custom ? `c:${custom.id}` : 'general';
    if (!groups.has(key)) {
      groups.set(key, {
        label: q.vaccineId ? text.vaccineName(q.vaccineId) : custom ? custom.nameAsWritten : t('general'),
        href: q.vaccineId ? `/vaccines/${q.vaccineId}` : custom ? `/child/${child.id}/add/custom/${custom.id}` : undefined,
        items: [],
      });
    }
    groups.get(key)!.items.push(q);
  }
  // General last.
  const ordered = [...groups.entries()].sort(([a], [b]) => Number(a === 'general') - Number(b === 'general'));

  return (
    <div className={s.groups}>
      {ordered.map(([key, g]) => (
        <section key={key} className={s.group} aria-label={g.label}>
          <h3 className={s.groupTitle}>
            {g.href ? (
              <TextLink href={g.href} standalone>
                {g.label}
              </TextLink>
            ) : (
              g.label
            )}
          </h3>
          <ul className={s.questions}>
            {g.items.map((q) => (
              <QuestionRow key={q.id} child={child} question={q} />
            ))}
          </ul>
        </section>
      ))}
    </div>
  );
}

function QuestionRow({ child, question }: { child: SetUpChild; question: Question }) {
  const t = useTranslations('visitPrep');
  const update = useUpdateQuestion(child.id);
  // Editing the question, its answer, or neither.
  const [editing, setEditing] = useState<'question' | 'answer' | null>(null);
  const [draft, setDraft] = useState('');
  const uid = useId();
  const answer = question.answer?.trim();

  function start(what: 'question' | 'answer') {
    setDraft(what === 'question' ? question.text : (question.answer ?? ''));
    setEditing(what);
  }

  return (
    <li className={s.question}>
      <label className={`${s.resolve} no-print`}>
        <input
          type="checkbox"
          checked={question.resolved}
          onChange={(e) =>
            update.mutate({
              id: question.id,
              patch: {
                resolved: e.target.checked,
                updatedAt: question.updatedAt,
              },
            })
          }
          aria-label={question.resolved ? t('reopen', { text: question.text }) : t('resolve', { text: question.text })}
        />
      </label>
      {editing ? (
        <form
          className={s.editForm}
          onSubmit={(e) => {
            e.preventDefault();
            // The question needs text; an empty answer removes it.
            if (editing === 'question' && !draft.trim()) return;
            const patch = editing === 'question' ? { text: draft.trim() } : { answer: draft.trim() };
            update.mutate({ id: question.id, patch: { ...patch, updatedAt: question.updatedAt } }, { onSuccess: () => setEditing(null) });
          }}
        >
          {editing === 'answer' && <p className={s.qText}>{question.text}</p>}
          <label htmlFor={`${uid}-edit`} className={editing === 'answer' ? s.label : 'visually-hidden'}>
            {editing === 'question' ? t('editLabel') : t('answerLabel')}
          </label>
          <TextArea size="sm" id={`${uid}-edit`} value={draft} onChange={(e) => setDraft(e.target.value)} />
          <div className={s.buttons}>
            <Button type="button" onClick={() => setEditing(null)}>
              {t('cancel')}
            </Button>
            <Button type="submit" variant="primary" disabled={(editing === 'question' && !draft.trim()) || update.isPending}>
              {t('save')}
            </Button>
          </div>
        </form>
      ) : (
        <>
          <div className={s.qBody}>
            <p className={s.qText}>{question.text}</p>
            {answer && (
              <p className={s.qAnswer}>
                <span className={s.qAnswerLabel}>{t('answerTitle')}</span> {answer}
              </p>
            )}
            <LinkButton
              type="button"
              className={`${s.linkButton} ${s.answerButton} no-print`}
              onClick={() => start('answer')}
              aria-label={answer ? t('editAnswerFor', { text: question.text }) : t('addAnswerFor', { text: question.text })}
            >
              {answer ? t('editAnswer') : t('addAnswer')}
            </LinkButton>
          </div>
          <LinkButton
            type="button"
            className={`${s.linkButton} no-print`}
            onClick={() => start('question')}
            aria-label={t('editQuestion', { text: question.text })}
          >
            {t('edit')}
          </LinkButton>
        </>
      )}
    </li>
  );
}
