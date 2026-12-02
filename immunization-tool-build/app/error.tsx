'use client';
// Something on a screen crashed: say so plainly, offer a retry and a way Home.
import { useTranslations } from 'next-intl';
import { AlertIcon } from '@/components/shell/icons';
import s from '@/components/states/states.module.css';
import { Button, ButtonLink } from '@/components/design-system/atoms/Button';
import { ButtonGroup } from '@/components/design-system/molecules/ButtonGroup';

export default function ErrorScreen({ reset }: { error: Error & { digest?: string }; reset: () => void }) {
  const t = useTranslations('states');
  return (
    <section className={s.notFound}>
      <h1>
        <AlertIcon className={s.icon} /> {t('crashTitle')}
      </h1>
      <p>{t('crashBody')}</p>
      <ButtonGroup layout="wrap">
        <Button type="button" variant="primary" onClick={reset}>
          {t('retry')}
        </Button>
        <ButtonLink href="/">{t('home')}</ButtonLink>
      </ButtonGroup>
    </section>
  );
}
