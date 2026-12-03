'use client';
// Screen 2 · Single Child Page (SPEC.md §6.2). Everything is computed on the
// client from the child's record by the schedule engine. Print/download is
// part of milestone 8.
import { useGate } from '@/components/states/States';
import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import { useTranslations } from 'next-intl';
import { use, useId, useState } from 'react';
import { Chip, DoseChip } from '@/components/design-system/atoms/Chip';
import { ScheduleView } from '@/components/design-system/organisms/Schedule';
import { useScheduleText } from '@/components/schedule/useScheduleText';
import { ClipboardIcon, ClockIcon, PlusIcon } from '@/components/shell/icons';
import { useSelectedChild } from '@/components/shell/SelectedChild';
import { Toast } from '@/components/design-system/molecules/Toast';
import { useChildRecord, useUpdateChild } from '@/lib/api/hooks';
import type { CustomVaccineEntry, SetUpChild } from '@/lib/api/schemas';
import { ageBetween, todayISO } from '@/lib/dates';
import { formatMonthYear } from '@/lib/i18n';
import type { ChildSchedule, DoseState } from '@/lib/schedule';
import { useChildSchedule } from '@/lib/schedule/useChildSchedule';
import s from './child.module.css';
import { Button, ButtonLink } from '@/components/design-system/atoms/Button';
import { LinkButton, TextLink } from '@/components/design-system/atoms/TextLink';
import { AppointmentDialog } from '@/components/home/QuickActions';
import { upcomingAppointments } from '@/lib/appointments';
import { Tabs } from '@/components/design-system/molecules/Tabs';
import { CountTile, CountTiles } from '@/components/design-system/molecules/CountTile';
import { StartCard, GuideCard as DsGuideCard } from '@/components/design-system/molecules/PromptCard';
import { DoseCard, DoseCards } from '@/components/design-system/organisms/DoseCard';
import { PageHeader, ScreenTemplate, SectionHeader } from '@/components/design-system/templates/ScreenTemplate';

export function ChildScreen({ params }: { params: Promise<{ childId: string }> }) {
  // This route instance's own param (Next keeps earlier pages mounted, hidden).
  const { childId } = use(params);
  const { children } = useSelectedChild();
  const child = children.find((c) => c.id === childId);
  const sched = useChildSchedule(child);
  const recordQ = useChildRecord(child?.id);
  const gate = useGate([recordQ], !child || !sched);
  if (gate || !child || !sched) return gate; // (an unknown child shows the shell's not-found)
  return <ChildPage child={child} sched={sched} />;
}

function ChildPage({ child, sched }: { child: SetUpChild; sched: ChildSchedule }) {
  const t = useTranslations('child');
  const text = useScheduleText();
  const { data: record } = useChildRecord(child.id);

  const all = sched.series.flatMap((x) => x.doses);
  const dueNow = all.filter((d) => d.state === 'dueNow');
  const needsInfo = all.filter((d) => d.state === 'needsInfo');
  // Doses marked Delayed, plus doses a delay earlier in the series moved back.
  const delayedCount = all.filter((d) => d.state === 'postponed' || d.delayedByEarlier).length;
  const upcoming = all.filter((d) => d.state === 'upcoming' && d.windowStart).sort((a, b) => a.windowStart!.localeCompare(b.windowStart!));
  const comingNext = upcoming.filter((d) => d.windowStart === upcoming[0]?.windowStart);
  // "Add past vaccines" until the parent starts adding records for this child (a dose, a custom vaccine or an
  // exemption). Not while the record is still loading, so it doesn't flash.
  const noRecords = !!record && record.doses.length === 0 && record.customVaccines.length === 0 && record.exemptions.length === 0;
  const years = ageBetween(child.dateOfBirth, todayISO()).years;
  const isSchoolAge = years >= 4 && years <= 6;
  // Answered in Child Setup (1c) or Edit Child (3); only a "Yes" shows the guide.
  const delayedSchedule = child.alternateSchedule === 'yes';
  // Lived outside the US, or has records from another country (Edit Child).
  const livedAbroad = child.livedOutsideUs === 'yes' || child.recordsFromAbroad === true;
  const dismissed = new Set(child.dismissedGuides ?? []);
  const guides = (
    [
      delayedSchedule && { slug: 'postponed-doses', title: t('delayedTitle'), body: t('delayedBody', { name: child.name }) },
      livedAbroad && { slug: 'vaccines-outside-us', title: t('outsideUsTitle'), body: t('outsideUsBody', { name: child.name }) },
      // Never lists "required" vaccines.
      isSchoolAge && { slug: 'school-and-childcare', title: t('schoolTitle'), body: t('schoolBody', { name: child.name }) },
    ].filter(Boolean) as Array<{ slug: string; title: string; body: string }>
  ).filter((g) => !dismissed.has(g.slug));
  const base = `/child/${child.id}`;
  const search = useSearchParams();
  const router = useRouter();
  const view: View = search.get('tab') === 'schedule' ? 'schedule' : 'overview';
  const uid = useId();
  const tabIds = { overviewTab: `${uid}-t-o`, scheduleTab: `${uid}-t-s`, overviewPanel: `${uid}-p-o`, schedulePanel: `${uid}-p-s` };

  return (
    <ScreenTemplate as="div">
      <PageHeader
        title={child.name}
        actions={
          <>
            <ButtonLink href={`${base}/add?from=${encodeURIComponent(base)}`} variant="primary" icon={PlusIcon}>
              {t('recordVaccine')}
            </ButtonLink>
            <ButtonLink href={`${base}/record`}>{t('print')}</ButtonLink>
          </>
        }
      >
        <Tabs
          label={t('viewsLabel', { name: child.name })}
          items={[
            { value: 'overview', label: t('overviewTab'), id: tabIds.overviewTab, panelId: tabIds.overviewPanel },
            { value: 'schedule', label: t('scheduleTab'), id: tabIds.scheduleTab, panelId: tabIds.schedulePanel },
          ]}
          selected={view}
          onSelect={(v) => router.replace(v === 'schedule' ? `${base}?tab=schedule` : base, { scroll: false })}
        />
      </PageHeader>

      <ScanSummary base={base} />

      {view === 'overview' ? (
        <div role="tabpanel" id={tabIds.overviewPanel} aria-labelledby={tabIds.overviewTab} className={s.panel}>
          {/* Delayed schedule flag (said so in Child Setup / Edit Child, or any dose marked Delayed), with a link to
              the list of delayed vaccines (2b). Just above the counts. */}
          {(delayedSchedule || delayedCount > 0) && (
            <div className={s.delayedFlag} data-testid="delayed-flag">
              <Chip tone="emphasis" size="md" icon={ClockIcon}>
                {t('delayedFlag')}
              </Chip>
              <TextLink href={`${base}/delayed`} standalone className={s.delayedLink}>
                {t('delayedLink', { count: delayedCount })}
              </TextLink>
            </div>
          )}

          {/* Status summary */}
          <section aria-label={t('summaryLabel')}>
            <CountTiles>
              {(
                [
                  ['due', t('due')],
                  ['overdue', t('overdue')],
                  ['needsInfo', t('needsInfo')],
                ] as const
              ).map(([key, label]) => (
                <CountTile key={key} label={label} value={sched.counts[key]} alert={key === 'overdue' && sched.counts.overdue > 0} />
              ))}
            </CountTiles>
          </section>

          {/* Prompt cards: Add past vaccines (no dose records yet), then guide cards: the delayed-dose guide (on a
              delayed or alternate schedule), the outside-US guide (lived outside the US or has records from another
              country) and School and childcare (ages 4–6). A guide card the caregiver closed isn't shown again. */}
          {(noRecords || guides.length > 0) && (
            <div className={s.cards}>
              {noRecords && (
                // A getting-started card, set apart from the dashed guide cards: solid, filled, with an icon.
                <StartCard
                  href={`${base}/add?from=${encodeURIComponent(base)}`}
                  icon={ClipboardIcon}
                  title={t('addPastTitle')}
                  body={t('addPastBody')}
                  data-testid="add-past-card"
                />
              )}
              {guides.map((g) => (
                <GuideCard key={g.slug} child={child} slug={g.slug} title={g.title} body={g.body} />
              ))}
            </div>
          )}

          {/* Upcoming appointments (checkup or seasonal vaccination), with Add appointment +. */}
          <AppointmentsSection child={child} />

          {/* Catch-up path: only doses whose range has ended, from the first missed. */}
          {sched.catchUp.length > 0 && (
            <section className={s.section} aria-labelledby={`${child.id}-catchup`}>
              <h2 id={`${child.id}-catchup`}>{t('catchUpTitle')}</h2>
              <p className={s.muted}>{t('catchUpIntro', { name: child.name })}</p>
              <ol className={s.catchUp}>
                {sched.catchUp.map((c) => (
                  <li key={`${c.vaccineId}-${c.doseNumber}`}>
                    {/* To the vaccine's page, like Due now (Add Record + is there). */}
                    <Link href={`/vaccines/${c.vaccineId}`} className={s.row}>
                      <span className={s.rowMain}>
                        <span className={s.rowTitle}>
                          {text.vaccineName(c.vaccineId)} · {text.doseLabel(c.doseNumber)}
                        </span>
                        <span className={s.rowSub}>
                          {c.earliestDate <= sched.today
                            ? t('canGiveNow')
                            : t('canGiveFrom', {
                                date: text.monthYear(c.earliestDate),
                              })}
                        </span>
                      </span>
                      <DoseChip state="overdue" label={text.stateLabel({ state: 'overdue', olderCatchUp: c.olderCatchUp } as DoseState)} />
                    </Link>
                  </li>
                ))}
              </ol>
              <TextLink href="/vaccines/guides/catch-up" standalone strong>
                {t('catchUpGuide')}
              </TextLink>
            </section>
          )}

          {/* Due now */}
          <section className={s.section} aria-labelledby={`${child.id}-due`}>
            <h2 id={`${child.id}-due`}>{t('dueNowTitle')}</h2>
            {dueNow.length ? <DoseList doses={dueNow} base={base} childName={child.name} /> : <p className={s.muted}>{t('nothingDue')}</p>}
          </section>

          {/* Coming next */}
          {/* Needs info: doses marked "Not sure" (rule 6), each with a link to update it. Only when there are any. */}
          {needsInfo.length > 0 && (
            <section className={s.section} aria-labelledby={`${child.id}-needsinfo`}>
              <h2 id={`${child.id}-needsinfo`}>{t('needsInfoTitle')}</h2>
              <DoseList doses={needsInfo} base={base} childName={child.name} />
            </section>
          )}

          {comingNext.length > 0 && (
            <section className={s.section} aria-labelledby={`${child.id}-next`}>
              <h2 id={`${child.id}-next`}>{t('comingNextTitle')}</h2>
              <DoseList doses={comingNext} base={base} childName={child.name} />
            </section>
          )}

          {/* Seasonal and conditional vaccines: never due/overdue. */}
          {sched.seasonal.length > 0 && (
            <section className={s.section} aria-labelledby={`${child.id}-season`}>
              <h2 id={`${child.id}-season`}>{t('seasonTitle')}</h2>
              <ul className={s.plainList}>
                {sched.seasonal.map((x) => (
                  <li key={x.vaccineId} className={s.rowStatic}>
                    <TextLink href={`/vaccines/${x.vaccineId}`} standalone className={s.rowTitle}>
                      {text.vaccineName(x.vaccineId)}
                    </TextLink>
                    <DoseChip state={x.state} label={text.seasonalLabel(x.state)} />
                  </li>
                ))}
              </ul>
            </section>
          )}

          {/* Other vaccines: custom entries, listed apart from the AAP schedule (no confirmation step). */}
          {(record?.customVaccines.length ?? 0) > 0 && (
            <section className={s.section} aria-labelledby={`${child.id}-other`}>
              <h2 id={`${child.id}-other`}>{t('otherTitle')}</h2>
              <p className={s.muted}>{t('otherIntro')}</p>
              <ul className={s.plainList}>
                {record!.customVaccines.map((cv) => (
                  <li key={cv.id}>
                    <Link href={`${base}/add/custom/${cv.id}`} className={s.row}>
                      <span className={s.rowMain}>
                        <span className={s.rowTitle}>{cv.nameAsWritten}</span>
                        <span className={s.rowSub}>{customSubtitle(cv, text.locale, t)}</span>
                      </span>
                    </Link>
                  </li>
                ))}
              </ul>
            </section>
          )}
        </div>
      ) : (
        <div role="tabpanel" id={tabIds.schedulePanel} aria-labelledby={tabIds.scheduleTab} className={s.panel}>
          <ScheduleView schedule={sched} childId={child.id} childName={child.name} />
        </div>
      )}
    </ScreenTemplate>
  );
}

type View = 'overview' | 'schedule';

/** Upcoming appointments, soonest first, each labeled Checkup or Seasonal vaccination; add one (Home's popup, this child only) or remove one. */
function AppointmentsSection({ child }: { child: SetUpChild }) {
  const t = useTranslations('appointments');
  const text = useScheduleText();
  const update = useUpdateChild();
  const [adding, setAdding] = useState(false);
  const [saved, setSaved] = useState<{ text: string; n: number } | null>(null);
  const titleId = `${child.id}-appointments`;
  const list = upcomingAppointments(child);
  return (
    <section className={s.section} aria-labelledby={titleId}>
      <SectionHeader
        title={t('title')}
        titleId={titleId}
        actions={
          <Button
            icon={PlusIcon}
            aria-haspopup="dialog"
            onClick={() => {
              setSaved(null);
              setAdding(true);
            }}
          >
            {t('add')}
          </Button>
        }
      />
      {list.length ? (
        <ul className={s.plainList}>
          {list.map((a) => (
            <li key={a.id} className={s.rowStatic}>
              <span className={s.apptMain}>
                <span className={s.rowTitle}>{text.date(a.date)}</span>
                <Chip tone="neutral">{t(`type.${a.type}`)}</Chip>
              </span>
              <LinkButton
                type="button"
                disabled={update.isPending}
                aria-label={t('removeLabel', { type: t(`type.${a.type}`), date: text.date(a.date) })}
                onClick={() =>
                  update.mutate({
                    id: child.id,
                    patch: { appointments: (child.appointments ?? []).filter((x) => x.id !== a.id), updatedAt: child.updatedAt },
                  })
                }
              >
                {t('remove')}
              </LinkButton>
            </li>
          ))}
        </ul>
      ) : (
        <p className={s.muted}>{t('none')}</p>
      )}
      {adding && (
        <AppointmentDialog
          kids={[child]}
          onClose={() => setAdding(false)}
          onSaved={(_, msg) => {
            setAdding(false);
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
    </section>
  );
}

/** After Review Scan saves: a temporary toast, "3 doses added, 1 custom vaccine" (SPEC.md §6.4c). */
function ScanSummary({ base }: { base: string }) {
  const t = useTranslations('child');
  const search = useSearchParams();
  const router = useRouter();
  const doses = search.get('scanAdded');
  if (doses === null) return null;
  return (
    // Closing it (or its timer) drops the summary from the URL, keeping the tab.
    <Toast onDone={() => router.replace(search.get('tab') === 'schedule' ? `${base}?tab=schedule` : base, { scroll: false })}>
      {t('scanAdded', {
        doses: Number(doses),
        custom: Number(search.get('scanCustom') ?? 0),
      })}
    </Toast>
  );
}

/** A guide card on the Overview: title, description, "Go to Guide", and an X that closes it for good (saved on the child). */
function GuideCard({ child, slug, title, body }: { child: SetUpChild; slug: string; title: string; body: string }) {
  const t = useTranslations('child');
  const update = useUpdateChild();
  const [closed, setClosed] = useState(false);
  if (closed) return null;
  return (
    <DsGuideCard
      title={title}
      body={body}
      href={`/vaccines/guides/${slug}`}
      linkLabel={t('goToGuide')}
      closeLabel={t('closeGuide', { title })}
      onClose={() => {
        setClosed(true); // hide right away; the save makes it stick
        update.mutate(
          { id: child.id, patch: { dismissedGuides: [...(child.dismissedGuides ?? []), slug], updatedAt: child.updatedAt } },
          { onError: () => setClosed(false) }, // not saved: show it again
        );
      }}
      data-testid="guide-card"
    />
  );
}

/** Due now / Coming next rows: vaccine, dose, age window, one-line why. */
function DoseList({ doses, base, childName }: { doses: DoseState[]; base: string; childName: string }) {
  const t = useTranslations('child');
  const text = useScheduleText();
  return (
    <DoseCards>
      {doses.map((d) => (
        <li key={`${d.vaccineId}-${d.doseNumber}`}>
          <DoseCard
            vaccineName={text.vaccineName(d.vaccineId)}
            vaccineHref={`/vaccines/${d.vaccineId}`}
            chip={{ state: text.chipState(d), label: text.stateLabel(d, childName) }}
            detail={`${text.doseLabel(d.doseNumber)} · ${text.doseWindowLabel(d)}`}
            why={text.vaccineWhy(d.vaccineId)}
            // Coming next has no link (no "Customize timing"); due doses can be recorded, needs-info ones updated.
            action={
              d.state !== 'upcoming'
                ? { href: `${base}/dose/${d.vaccineId}/${d.doseNumber}`, label: d.state === 'needsInfo' ? t('updateDose') : t('recordDose') }
                : undefined
            }
          />
        </li>
      ))}
    </DoseCards>
  );
}

function customSubtitle(cv: CustomVaccineEntry, locale: 'en' | 'es', t: ReturnType<typeof useTranslations<'child'>>) {
  const { year, month } = cv.dateGiven;
  const when = formatMonthYear(`${year}-${String(month).padStart(2, '0')}-01`, locale); // month and year only
  return cv.country ? t('givenIn', { country: cv.country, date: when }) : when;
}
