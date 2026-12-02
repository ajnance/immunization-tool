'use client';
// Screen 1d · Reminders (onboarding, not in SPEC.md): the last onboarding step,
// after every child is set up in 1c and before Home. The caregiver picks which
// children to get reminders for; with any picked, they agree to reminder emails.
// Reminders go one week before a set appointment or a due date, to the email on
// their HealthyChildren.org account (no address is asked for here). Everything here can be changed later in
// Settings. No dev/sample banner on this screen (AppShell hides it).
// The same form is Settings' Notification settings page (8a, mode 'settings'):
// Save in place instead of Back / Finish.
import { useRouter } from 'next/navigation';
import { useTranslations } from 'next-intl';
import { useId, useRef, useState } from 'react';
import { useGate } from '@/components/states/States';

import { useChildren, useCompleteOnboarding, useReminders, useSaveReminders } from '@/lib/api/hooks';
import type { ReminderPrefs, SetUpChild } from '@/lib/api/schemas';
import { isSetUp } from '@/lib/api/schemas';
import { setupHref } from './AddChildrenScreen';
import s from './onboarding.module.css';
import { Button } from '@/components/design-system/atoms/Button';
import { FieldHint, FieldMessage, FormError } from '@/components/design-system/atoms/FieldText';
import { TextLink } from '@/components/design-system/atoms/TextLink';
import { FormField } from '@/components/design-system/molecules/FormField';
import { Choice } from '@/components/design-system/molecules/Choice';
import { ButtonGroup } from '@/components/design-system/molecules/ButtonGroup';
import { ActionBar } from '@/components/design-system/organisms/ActionBar';
import { FormTemplate } from '@/components/design-system/templates/FormTemplate';

/** Reminders set up here go one week ahead (Settings offers other lead times). */
const ONBOARDING_LEAD_DAYS = 7;

export function ReminderSetupScreen({ mode = 'onboarding' }: { mode?: 'onboarding' | 'settings' }) {
  const childrenQ = useChildren();
  const remindersQ = useReminders();
  const gate = useGate([childrenQ, remindersQ], !childrenQ.data || !remindersQ.data);
  if (gate || !childrenQ.data || !remindersQ.data) return gate;
  const children = [...childrenQ.data].filter(isSetUp).sort((a, b) => a.setupOrder - b.setupOrder);
  // Onboarding remounts on a newer version; Settings mustn't (a save would hide "Saved").
  return <ReminderForm key={mode === 'onboarding' ? remindersQ.data.updatedAt : 'settings'} mode={mode} kids={children} prefs={remindersQ.data} />;
}

function ReminderForm({ mode, kids: children, prefs }: { mode: 'onboarding' | 'settings'; kids: SetUpChild[]; prefs: ReminderPrefs }) {
  const t = useTranslations('reminderSetup');
  const tErr = useTranslations('errors');
  const router = useRouter();
  const save = useSaveReminders();
  const onboarding = useCompleteOnboarding();

  const [perChild, setPerChild] = useState<Record<string, boolean>>(() => Object.fromEntries(children.map((c) => [c.id, !!prefs.perChild[c.id]])));
  const [consent, setConsent] = useState(!!prefs.email.consentedAt);
  const [submitted, setSubmitted] = useState(false);
  const [saveError, setSaveError] = useState(false);
  const [saved, setSaved] = useState(false);
  const consentRef = useRef<HTMLInputElement>(null);
  const uid = useId();
  const ids = {
    children: `${uid}-children`,
    consent: `${uid}-consent`,
    consentErr: `${uid}-consent-error`,
  };

  const anyOn = children.some((c) => perChild[c.id]);
  const allOn = children.length > 1 && children.every((c) => perChild[c.id]);
  const consentError = anyOn && !consent;
  const showConsentError = submitted && consentError;
  const saving = save.isPending || onboarding.isPending;
  const last = children.at(-1);

  function toggle(id: string, on: boolean) {
    setPerChild((p) => ({ ...p, [id]: on }));
    setSaveError(false);
    setSaved(false);
  }

  async function finish() {
    setSubmitted(true);
    if (consentError) return consentRef.current?.focus();
    try {
      await save.mutateAsync({
        ...prefs,
        email: anyOn
          ? // Sent to the account's HealthyChildren.org email, so no address is stored here.
            { enabled: true, consentedAt: prefs.email.consentedAt ?? new Date().toISOString() }
          : { enabled: false, consentedAt: prefs.email.consentedAt },
        leadTimeDays: ONBOARDING_LEAD_DAYS,
        perChild: { ...prefs.perChild, ...perChild },
      });
      if (mode === 'settings') return setSaved(true);
      await onboarding.complete();
      router.replace('/');
    } catch {
      setSaveError(true);
    }
  }

  return (
    <FormTemplate
      as="form"
      noValidate
      onSubmit={(e) => {
        e.preventDefault();
        finish();
      }}
    >
      {mode === 'settings' && (
        <TextLink href="/settings" standalone strong className={s.backLink}>
          {t('backToSettings')}
        </TextLink>
      )}
      <header className={s.titleBlock}>
        <h1>{mode === 'settings' ? t('settingsTitle') : t('title')}</h1>
        <p className={s.subtitle}>{t('intro')}</p>
      </header>

      <section className={s.section} aria-labelledby={`${uid}-about`}>
        <h2 id={`${uid}-about`}>{t('aboutTitle')}</h2>
        <ul className={s.bullets}>
          <li>{t('includesUpcoming')}</li>
          <li>{t('includesBehind')}</li>
        </ul>
        <p>{t('timing')}</p>
        <p>{t('accountEmail')}</p>
      </section>

      <fieldset className={s.fields} disabled={saving}>
        <fieldset className={s.question}>
          <legend className={`${s.label} ${s.groupTitle}`}>{t('childrenLegend')}</legend>
          <FieldHint>{t('childrenHint')}</FieldHint>
          <ul className={s.list} id={ids.children}>
            {children.length > 1 && (
              <li>
                <Choice
                  type="checkbox"
                  label={t('allChildren')}
                  checked={allOn}
                  onChange={(e) => {
                    setPerChild(Object.fromEntries(children.map((c) => [c.id, e.target.checked])));
                    setSaveError(false);
                    setSaved(false);
                  }}
                />
              </li>
            )}
            {children.map((c) => (
              <li key={c.id}>
                <Choice type="checkbox" label={c.name} checked={!!perChild[c.id]} onChange={(e) => toggle(c.id, e.target.checked)} />
              </li>
            ))}
          </ul>
        </fieldset>

        {anyOn && (
          <>
            {/* Required: set apart from the child choices (darker fill, more space above). */}
            <FormField className={`${s.consentField}`}>
              <span className={s.required}>{t('required')}</span>
              <Choice
                ref={consentRef}
                id={ids.consent}
                type="checkbox"
                emphasis
                required
                aria-required="true"
                label={
                  <>
                    {t('consentLabel')}
                    <span className={s.asterisk} aria-hidden="true">
                      {'\u00a0*'}
                    </span>
                  </>
                }
                description={t('consentHint')}
                checked={consent}
                onChange={(e) => {
                  setConsent(e.target.checked);
                  setSaved(false);
                }}
                aria-invalid={!!showConsentError}
                aria-describedby={showConsentError ? ids.consentErr : undefined}
              />
              {showConsentError && <FieldMessage id={ids.consentErr}>{t('errors.consentRequired')}</FieldMessage>}
            </FormField>
          </>
        )}

        {mode === 'onboarding' && <p className={s.lede}>{t('changeLater')}</p>}
      </fieldset>

      {saveError && <FormError>{tErr('saveFailed')}</FormError>}

      {mode === 'settings' ? (
        <div className={s.inlineActions}>
          {saved && (
            <p role="status" className={s.saved}>
              {t('saved')}
            </p>
          )}
          <Button type="submit" variant="primary" block disabled={saving}>
            {saving ? t('saving') : t('save')}
          </Button>
        </div>
      ) : (
        <ActionBar>
          <ButtonGroup>
            {last && (
              <Button type="button" onClick={() => router.push(setupHref('onboarding', last.id))} disabled={saving}>
                {t('back')}
              </Button>
            )}
            <Button type="submit" variant="primary" disabled={saving}>
              {saving ? t('saving') : t('finish')}
            </Button>
          </ButtonGroup>
        </ActionBar>
      )}
    </FormTemplate>
  );
}
