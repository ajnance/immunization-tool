'use client';
import { useTranslations } from 'next-intl';
import { ButtonLink } from '@/components/design-system/atoms/Button';

export default function NotFound() {
  const t = useTranslations('notFound');
  return (
    <section>
      <h1>{t('title')}</h1>
      <ButtonLink href="/" variant="primary">
        {t('home')}
      </ButtonLink>
    </section>
  );
}
