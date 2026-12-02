'use client';
// Dev-only banner while any SAMPLE seed data is loaded (CLAUDE.md, SPEC.md §5b).
import { useQueryClient } from '@tanstack/react-query';
import { useRouter } from 'next/navigation';
import { useTranslations } from 'next-intl';
import { apiRequest } from '@/lib/api/client';
import { apiMockingEnabled, entryPath, isDev } from '@/lib/config';
import { sampleDataLoaded } from '@/lib/data';
import { Banner } from '@/components/design-system/molecules/Banner';
import { LinkButton } from '@/components/design-system/atoms/TextLink';

export function SampleDataBanner() {
  const t = useTranslations('sampleBanner');
  const qc = useQueryClient();
  const router = useRouter();
  if (!isDev || !sampleDataLoaded) return null;
  return (
    <Banner
      tone="sample"
      action={
        apiMockingEnabled && (
          <LinkButton
            strong={false}
            onClick={async () => {
              await apiRequest('/api/__dev/reset', { method: 'POST' });
              qc.clear();
              router.replace(entryPath);
            }}
          >
            {t('reset')}
          </LinkButton>
        )
      }
    >
      {t('text')}
    </Banner>
  );
}
