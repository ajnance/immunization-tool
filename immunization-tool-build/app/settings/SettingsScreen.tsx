'use client';
// Screen 8 · Settings. One card, in this order: Add a child (→ 1b) and
// Notification settings (→ 8a, reminders per child), Add app to device and
// Using this app / FAQ (placeholders: no destination yet), Language, Manage profiles
// (a pill per child → Edit Child 3, where a child can also be removed), then
// Log out, then a "Delete all app data" link that asks first in a popup.
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useTranslations } from 'next-intl';
import { useId, useState } from 'react';
import { useLocaleSetting } from '@/components/providers/LocaleProvider';
import {
  ArrowUpRightIcon,
  BellIcon,
  ChevronDownIcon,
  DeviceIcon,
  GlobeIcon,
  LogOutIcon,
  PencilIcon,
  PlusIcon,
  QuestionIcon,
  UserPlusIcon,
  UsersIcon,
} from '@/components/shell/icons';
import { useSelectedChild } from '@/components/shell/SelectedChild';
import { useDeleteAllData, useLogout } from '@/lib/api/hooks';
import { entryPath } from '@/lib/config';
import type { Locale } from '@/lib/api/schemas';
import { locales } from '@/lib/i18n';
import s from './settings.module.css';
import { Button } from '@/components/design-system/atoms/Button';
import { LinkButton } from '@/components/design-system/atoms/TextLink';
import { FormError } from '@/components/design-system/atoms/FieldText';
import { ButtonGroup } from '@/components/design-system/molecules/ButtonGroup';
import { Dialog } from '@/components/design-system/organisms/Dialog';
import { Select } from '@/components/design-system/atoms/FormControl';
import { FieldLabel } from '@/components/design-system/atoms/FieldText';
import { ListRowButton, ListRowLink, ListRows } from '@/components/design-system/molecules/ListRow';
import { ScreenTemplate } from '@/components/design-system/templates/ScreenTemplate';

const SHADES = [s.shade0, s.shade1, s.shade2, s.shade3];

export function SettingsScreen() {
  const t = useTranslations('settings');
  const router = useRouter();
  const logout = useLogout();
  const { children } = useSelectedChild();
  const uid = useId();
  const [confirmDelete, setConfirmDelete] = useState(false);

  return (
    <ScreenTemplate as="div">
      <h1>{t('title')}</h1>

      <div className={s.card}>
        <ListRows variant="boxed">
          <li>
            <ListRowLink variant="boxed" href="/children/add?from=%2Fsettings" icon={UserPlusIcon} endIcon={PlusIcon} title={t('addChild')} />
          </li>
          <li>
            <ListRowLink variant="boxed" href="/settings/notifications" icon={BellIcon} title={t('notifications')} />
          </li>
          {/* Placeholders: these don't go anywhere yet. */}
          <li>
            <ListRowButton variant="boxed" icon={DeviceIcon} endIcon={PlusIcon} title={t('addToDevice')} />
          </li>
          <li>
            <ListRowButton variant="boxed" icon={QuestionIcon} endIcon={ArrowUpRightIcon} title={t('faq')} />
          </li>
        </ListRows>

        <LanguageSelect id={`${uid}-language`} />

        <section className={s.group} aria-labelledby={`${uid}-profiles`}>
          <h2 id={`${uid}-profiles`} className={s.groupTitle}>
            <UsersIcon className={s.groupIcon} aria-hidden />
            {t('manageProfiles')}
          </h2>
          {children.length === 0 ? (
            <p className={s.muted}>{t('noChildren')}</p>
          ) : (
            <ul className={s.profiles}>
              {children.map((c, i) => (
                <li key={c.id}>
                  <Link href={`/child/${c.id}/edit`} className={`${s.profile} ${SHADES[i % SHADES.length]}`} aria-label={t('editChild', { name: c.name })}>
                    <span>{c.name}</span>
                    <PencilIcon className={s.profileIcon} aria-hidden />
                  </Link>
                </li>
              ))}
            </ul>
          )}
        </section>

        <Button
          variant="primary"
          shape="pill"
          block
          icon={LogOutIcon}
          iconPosition="start"
          disabled={logout.isPending}
          onClick={() =>
            logout.mutate(undefined, {
              onSettled: () => router.replace(entryPath),
            })
          }
        >
          {t('logout')}
        </Button>
        <LinkButton className={s.deleteAll} strong={false} onClick={() => setConfirmDelete(true)}>
          {t('deleteAll')}
        </LinkButton>
      </div>
      {confirmDelete && <DeleteAllDialog onClose={() => setConfirmDelete(false)} />}
    </ScreenTemplate>
  );
}

/** Asks before deleting everything: it can't be undone. Afterwards the user is signed out and back at the start. */
function DeleteAllDialog({ onClose }: { onClose(): void }) {
  const t = useTranslations('settings');
  const tErr = useTranslations('errors');
  const router = useRouter();
  const remove = useDeleteAllData();
  return (
    <Dialog
      title={t('deleteAllTitle')}
      onClose={onClose}
      footer={
        <ButtonGroup>
          <Button type="button" onClick={onClose} disabled={remove.isPending}>
            {t('deleteAllCancel')}
          </Button>
          <Button
            type="button"
            variant="primary"
            disabled={remove.isPending}
            onClick={() => remove.mutate(undefined, { onSuccess: () => router.replace(entryPath) })}
          >
            {t('deleteAllYes')}
          </Button>
        </ButtonGroup>
      }
    >
      <p className={s.dialogText}>{t('deleteAllBody')}</p>
      {remove.isError && <FormError>{tErr('saveFailed')}</FormError>}
    </Dialog>
  );
}

/** Language as a pill dropdown. Saves to the account. Each language name is shown in its own language. */
function LanguageSelect({ id }: { id: string }) {
  const t = useTranslations('settings');
  const tLang = useTranslations('language');
  const { locale, setLocale, saving } = useLocaleSetting();
  return (
    <div className={s.group}>
      <FieldLabel htmlFor={id}>{t('language')}</FieldLabel>
      <div className={s.selectWrap}>
        <GlobeIcon className={s.selectIcon} aria-hidden />
        <Select appearance="pill" id={id} value={locale} disabled={saving} onChange={(e) => setLocale(e.target.value as Locale)}>
          {locales.map((l) => (
            <option key={l} value={l} lang={l}>
              {tLang(l)}
            </option>
          ))}
        </Select>
        <ChevronDownIcon className={s.selectChevron} aria-hidden />
      </div>
    </div>
  );
}
