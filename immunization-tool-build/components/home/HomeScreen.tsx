'use client';
// Screen 1 · Home (SPEC.md §6.1). No child selector. Closable notices (schedule
// changes, flu season), the Record / Appointment / Question buttons, then Child
// Status: one card per child with status and what's next. Below that, Open Questions
// listed by child.
// (Add a child lives in Settings and in the empty state.)
import Link from 'next/link';
import { useTranslations } from 'next-intl';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useId, useState, type ReactNode } from 'react';

import { useScheduleText } from '@/components/schedule/useScheduleText';

import { useSelectedChild } from '@/components/shell/SelectedChild';
import { useChildRecords, useQuestionsFor, useUpdateQuestion } from '@/lib/api/hooks';
import { useGate } from '@/components/states/States';
import type { Question, SetUpChild } from '@/lib/api/schemas';
import { schedule as scheduleData } from '@/lib/data';
import type { ChildSchedule, DoseState } from '@/lib/schedule';
import { useChildSchedules } from '@/lib/schedule/useChildSchedule';
import { QuestionEditForm } from '@/components/questions/QuestionEditForm';
import { QuickActions } from './QuickActions';
import s from './home.module.css';
import { Button, ButtonLink } from '@/components/design-system/atoms/Button';
import { TextArea } from '@/components/design-system/atoms/FormControl';
import { LinkButton, TextLink } from '@/components/design-system/atoms/TextLink';
import { Notice as DsNotice } from '@/components/design-system/molecules/Notice';
import { ChildStatusCard } from '@/components/design-system/organisms/ChildStatusCard';
import { ScreenTemplate } from '@/components/design-system/templates/ScreenTemplate';

const MAX_LISTED = 3;

/** What a card says is next: overdue, then due now, then the next upcoming group. */
function nextUp(sched: ChildSchedule): { kind: 'overdue' | 'dueNow' | 'next'; doses: DoseState[] } | null {
  const all = sched.series.flatMap((x) => x.doses);
  const overdue = all.filter((d) => d.state === 'overdue');
  if (overdue.length) return { kind: 'overdue', doses: overdue };
  const due = all.filter((d) => d.state === 'dueNow');
  if (due.length) return { kind: 'dueNow', doses: due };
  const upcoming = all.filter((d) => d.state === 'upcoming' && d.windowStart).sort((a, b) => a.windowStart!.localeCompare(b.windowStart!));
  if (!upcoming.length) return null;
  return {
    kind: 'next',
    doses: upcoming.filter((d) => d.windowStart === upcoming[0].windowStart),
  };
}

const STATUS_RANK: Record<ChildSchedule['timingStatus'], number> = { overdue: 0, dueSoon: 1, onTrack: 2 };

/** Child cards in status order: overdue, then due now, then up to date (still loading last). Ties keep the children's order. */
function byStatus(kids: SetUpChild[], schedules: Array<ChildSchedule | undefined>) {
  const rank = (sc: ChildSchedule | undefined) => (sc ? STATUS_RANK[sc.timingStatus] : 3);
  return kids.map((child, i) => ({ child, schedule: schedules[i] })).sort((a, b) => rank(a.schedule) - rank(b.schedule));
}

export function HomeScreen() {
  const t = useTranslations('home');
  const { children } = useSelectedChild();
  const schedules = useChildSchedules(children);
  const questions = useQuestionsFor(children.map((c) => c.id));
  const records = useChildRecords(children.map((c) => c.id));
  const text = useScheduleText();
  // Cards show their own placeholders while loading; a failed record gets the error + retry.
  const loadError = useGate(records.filter((q) => q.isError));

  const fluSeason = schedules.some((sc) => sc?.seasonal.some((x) => x.vaccineId === 'influenza' && x.state === 'dueThisSeason'));

  if (children.length === 0) {
    return (
      <ScreenTemplate>
        <h1>{t('title')}</h1>
        <div className={s.empty}>
          <h2>{t('emptyTitle')}</h2>
          <p>{t('emptyBody')}</p>
          <ButtonLink href="/children/add?from=%2F" variant="primary">
            {t('addChild')}
          </ButtonLink>
        </div>
      </ScreenTemplate>
    );
  }

  return (
    <ScreenTemplate as="div">
      {/* Schedule updates (→ 7 schedule changes) and seasonal vaccines, each closable. */}
      <div className={s.notices}>
        <Notice id="schedule">
          {t('alertSchedule', { date: text.date(scheduleData.effectiveDate) })} <Link href="/vaccines/guides/schedule-changes">{t('alertLink')}</Link>
        </Notice>
        {fluSeason && <Notice id="flu">{t('alertFlu')}</Notice>}
      </div>

      <QuickActions kids={children} />

      {/* Child Status: the title and the cards are one section. */}
      <section className={s.group} aria-labelledby="home-child-status">
        <h1 id="home-child-status">{t('title')}</h1>
        {loadError}
        <ul className={s.cards}>
          {byStatus(children, schedules).map(({ child, schedule }) => (
            <li key={child.id}>
              <ChildCard child={child} schedule={schedule} />
            </li>
          ))}
        </ul>
      </section>

      <OpenQuestions kids={children} questions={children.map((_, i) => questions[i]?.data)} />
    </ScreenTemplate>
  );
}

// Closed notices are remembered for this session in the in-memory query cache (never browser storage).
const dismissedKey = ['ui', 'homeNoticesClosed'] as const;

function Notice({ id, children }: { id: string; children: ReactNode }) {
  const t = useTranslations('home');
  const qc = useQueryClient();
  const { data: closed } = useQuery({
    queryKey: dismissedKey,
    queryFn: () => [] as string[],
    initialData: [] as string[],
    staleTime: Infinity,
    gcTime: Infinity,
  });
  if (closed.includes(id)) return null;
  return (
    <DsNotice data-testid={`notice-${id}`} closeLabel={t('closeNotice')} onClose={() => qc.setQueryData<string[]>(dismissedKey, (c = []) => [...c, id])}>
      {children}
    </DsNotice>
  );
}

/**
 * Open questions for the pediatrician, grouped by child (→ 5 Visit Prep).
 * Only children with an open question are listed; one checked off here stays
 * (crossed out, so it can be unchecked) until Home is left.
 */
function OpenQuestions({ kids, questions }: { kids: SetUpChild[]; questions: Array<Question[] | undefined> }) {
  const t = useTranslations('home');
  // Checked state set here, shown at once; the save happens in the background.
  const [checked, setChecked] = useState<Record<string, boolean>>({});
  const groups = kids
    .map((child, i) => ({ child, shown: (questions[i] ?? []).filter((q) => !q.resolved || q.id in checked) }))
    .filter((g) => g.shown.length > 0);
  const loaded = questions.every((q) => q !== undefined);

  return (
    <section className={s.openQuestions} aria-labelledby="home-open-questions">
      <h2 id="home-open-questions">{t('openQuestionsTitle')}</h2>
      {groups.map(({ child, shown }) => (
        <ChildQuestions key={child.id} child={child} shown={shown} checked={checked} onCheck={(id, on) => setChecked((c) => ({ ...c, [id]: on }))} />
      ))}
      {loaded && groups.length === 0 && <p className={s.qNone}>{t('noQuestions')}</p>}
    </section>
  );
}

function ChildQuestions(props: { child: SetUpChild; shown: Question[]; checked: Record<string, boolean>; onCheck(id: string, on: boolean): void }) {
  const { child, shown, checked, onCheck } = props;
  const t = useTranslations('home');
  const tErr = useTranslations('errors');
  const text = useScheduleText();
  const tPrep = useTranslations('visitPrep');
  const update = useUpdateQuestion(child.id);
  // The question whose text is being edited (Edit), if any.
  const [editingId, setEditingId] = useState<string | null>(null);

  function toggle(q: Question, resolved: boolean) {
    onCheck(q.id, resolved);
    update.mutate({ id: q.id, patch: { resolved, updatedAt: q.updatedAt } }, { onError: () => onCheck(q.id, q.resolved) });
  }

  return (
    <section className={s.qGroup} aria-labelledby={`home-q-${child.id}`}>
      <h3 id={`home-q-${child.id}`} className={s.qChild}>
        {child.name}
      </h3>
      <ul className={s.qList}>
        {shown.map((q) => {
          const on = checked[q.id] ?? q.resolved;
          return (
            <li key={q.id} className={`${s.question} ${on ? s.qResolved : ''}`}>
              {editingId === q.id ? (
                <QuestionEditForm childId={child.id} question={q} onDone={() => setEditingId(null)} />
              ) : (
                <>
                  <div className={s.qTop}>
                    <label className={s.qLabel}>
                      <input type="checkbox" checked={on} onChange={(e) => toggle(q, e.target.checked)} />
                      <span className={s.qBody}>
                        {q.vaccineId && <span className={s.qVaccine}>{text.vaccineName(q.vaccineId)}</span>}
                        <span className={s.qText}>{q.text}</span>
                      </span>
                    </label>
                    <LinkButton className={s.qEdit} onClick={() => setEditingId(q.id)} aria-label={tPrep('editQuestion', { text: q.text })}>
                      {tPrep('edit')}
                    </LinkButton>
                  </div>
                  <QuestionAnswer child={child} question={q} />
                </>
              )}
            </li>
          );
        })}
      </ul>
      {update.isError && (
        <p role="alert" className={s.qError}>
          {tErr('saveFailed')}
        </p>
      )}
      <TextLink href={`/visit-prep?child=${child.id}`} standalone className={s.qLink}>
        {t('prepLink', { name: child.name })}
      </TextLink>
    </section>
  );
}

/** Under a Home question: its answer (if any) and "Add answer" / "Edit answer", as on Visit Prep. */
function QuestionAnswer({ child, question }: { child: SetUpChild; question: Question }) {
  const t = useTranslations('visitPrep');
  const update = useUpdateQuestion(child.id);
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState('');
  const uid = useId();
  const answer = question.answer?.trim();

  if (editing) {
    return (
      <form
        className={s.qAnswerForm}
        onSubmit={(e) => {
          e.preventDefault();
          // An empty answer removes it.
          update.mutate({ id: question.id, patch: { answer: draft.trim(), updatedAt: question.updatedAt } }, { onSuccess: () => setEditing(false) });
        }}
      >
        <label htmlFor={`${uid}-answer`} className={s.fieldLabel}>
          {t('answerLabel')}
        </label>
        <TextArea id={`${uid}-answer`} value={draft} onChange={(e) => setDraft(e.target.value)} />
        <div className={s.qAnswerButtons}>
          <Button type="button" onClick={() => setEditing(false)}>
            {t('cancel')}
          </Button>
          <Button type="submit" variant="primary" disabled={update.isPending}>
            {t('save')}
          </Button>
        </div>
      </form>
    );
  }
  return (
    <div className={s.qAnswerArea}>
      {answer && (
        <p className={s.qAnswer}>
          <span className={s.qAnswerLabel}>{t('answerTitle')}</span> {answer}
        </p>
      )}
      <LinkButton
        className={s.qAnswerButton}
        onClick={() => {
          setDraft(question.answer ?? '');
          setEditing(true);
        }}
        aria-label={answer ? t('editAnswerFor', { text: question.text }) : t('addAnswerFor', { text: question.text })}
      >
        {answer ? t('editAnswer') : t('addAnswer')}
      </LinkButton>
    </div>
  );
}

function ChildCard({ child, schedule }: { child: SetUpChild; schedule: ChildSchedule | undefined }) {
  const t = useTranslations('home');
  const text = useScheduleText();
  const next = schedule ? nextUp(schedule) : null;
  const listed = next?.doses.slice(0, MAX_LISTED) ?? [];
  const more = (next?.doses.length ?? 0) - listed.length;
  // An older child's catch-up dose is Tdap or Td. A vaccine with several doses on the list gets dose numbers.
  const vaccineLine = (d: DoseState) => {
    const name = d.olderCatchUp ? t('tdapOrTd') : text.vaccineShort(d.vaccineId);
    const repeated = (next?.doses.filter((x) => x.vaccineId === d.vaccineId).length ?? 0) > 1;
    return repeated ? `${name} · ${text.doseLabel(d.doseNumber)}` : name;
  };
  return (
    <ChildStatusCard
      name={child.name}
      href={`/child/${child.id}`}
      status={schedule?.timingStatus}
      next={listed.map((d) => ({ key: `${d.vaccineId}-${d.doseNumber}`, vaccine: vaccineLine(d), window: d.olderCatchUp ? t('olderCatchUp') : text.doseWindowLabel(d) }))}
      moreLabel={more > 0 ? t('more', { count: more }) : undefined}
      nothingDueLabel={t('nothingDue')}
      needsInfoLabel={schedule && schedule.counts.needsInfo > 0 ? t('needsInfo', { count: schedule.counts.needsInfo }) : undefined}
      data-testid="child-card"
    />
  );
}
