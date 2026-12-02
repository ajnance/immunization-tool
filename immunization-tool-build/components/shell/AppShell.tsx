'use client';
// Frame for every screen: sample-data banner, child selector or editing
// banner, content, and the bottom tab bar, all decided by lib/routes.ts.
import { usePathname, useRouter, useSearchParams } from 'next/navigation';
import { useTranslations } from 'next-intl';
import { useEffect, type ReactNode } from 'react';
import { LoadError, Loading } from '@/components/states/States';
import { OfflineBanner } from '@/components/states/OfflineBanner';
import { ApiError } from '@/lib/api/client';
import { useAccount, useChildren } from '@/lib/api/hooks';
import { entryPath } from '@/lib/config';
import { guard } from '@/lib/guards';
import { routeMeta } from '@/lib/routes';
import { ChildSelector } from './ChildSelector';
import { SampleDataBanner } from './SampleDataBanner';
import { SelectedChildProvider, useSelectedChild } from './SelectedChild';
import { BrandFooter } from '@/components/design-system/organisms/BrandFooter';
import { AppHeader } from '@/components/design-system/organisms/AppHeader';
import { useTrackInAppHistory } from './inAppHistory';
import { TabBar } from './TabBar';
import { ButtonLink } from '@/components/design-system/atoms/Button';
import { AppFrame } from '@/components/design-system/templates/AppFrame';

export function AppShell({ children }: { children: ReactNode }) {
  const pathname = usePathname();
  const search = useSearchParams();
  const router = useRouter();
  const t = useTranslations('app');
  const tBrand = useTranslations('brand');
  const tTabs = useTranslations('tabs');
  const meta = routeMeta(pathname);
  useTrackInAppHistory();
  const accountQ = useAccount();
  const account = accountQ.data;
  const signedIn = !!account;
  const childrenQ = useChildren(signedIn);
  const accountChildren = childrenQ.data;
  // The account or child list couldn't load: the guards can't decide, so say so and offer a retry.
  const failed = accountQ.isError ? accountQ : signedIn && childrenQ.isError ? childrenQ : null;

  // Route guards (SPEC.md §3): login, agreement, onboarding/resume.
  const qs = search.toString();
  const decision = guard({
    pathname,
    search: qs ? `?${qs}` : '',
    account,
    children: accountChildren,
    entry: entryPath,
  });
  const redirectTo = decision.kind === 'redirect' ? decision.to : null;
  useEffect(() => {
    if (redirectTo) router.replace(redirectTo);
  }, [redirectTo, router]);

  const ready = !failed && decision.kind === 'render';
  const showTabs = ready && signedIn && meta?.kind === 'page' && meta.tab !== null && !meta.actionBar;

  return (
    <SelectedChildProvider enabled={signedIn}>
      <AppFrame
        skipLabel={t('skipToContent')}
        screen={meta?.screen}
        header={
          <AppHeader
            banners={
              <>
                {/* No dev/sample banner on the reminders screens (1d, 8a). */}
                {meta?.screen !== '1d' && meta?.screen !== '8a' && <SampleDataBanner />}
                <OfflineBanner />
              </>
            }
            productName={t('name')}
            logoAlt={tBrand('healthyChildren')}
            // Signed-in pages: the child switcher (where the route has one) and Settings.
            switcher={ready && signedIn && meta?.kind === 'page' && meta.selector ? <ChildSelector /> : undefined}
            settings={ready && signedIn && meta?.kind === 'page' ? { label: tTabs('settings'), active: meta.tab === 'settings' } : undefined}
          />
        }
        footer={<BrandFooter hcAlt={tBrand('healthyChildren')} aapAlt={tBrand('aap')} clearance={showTabs ? 'tabBar' : 'none'} />}
        tabBar={showTabs ? <TabBar active={meta!.tab} /> : undefined}
      >
        {failed ? (
          <LoadError onRetry={() => failed.refetch()} offline={failed.error instanceof ApiError && failed.error.kind === 'network'} />
        ) : ready ? (
          <ChildGate>{children}</ChildGate>
        ) : (
          <Loading />
        )}
      </AppFrame>
    </SelectedChildProvider>
  );
}

/** Child not on this account → not-found with a way Home (SPEC.md §3). */
function ChildGate({ children }: { children: ReactNode }) {
  const t = useTranslations('notFound');
  const { urlChildMissing } = useSelectedChild();
  if (!urlChildMissing) return children;
  return (
    <section>
      <h1>{t('childTitle')}</h1>
      <ButtonLink href="/" variant="primary">
        {t('home')}
      </ButtonLink>
    </section>
  );
}
