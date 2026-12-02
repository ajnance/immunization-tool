'use client';
// Screen 6 · Vaccines & Guides (SPEC.md §6.6): two tabs. Vaccines (default):
// search and the A–Z list. Guides: the guide list. The tab is kept in the URL
// (?tab=guides) so it survives a trip to a guide and back. Custom vaccines
// aren't shown here. The tab bar still says "Vaccines".
import { usePathname, useRouter, useSearchParams } from 'next/navigation';
import { useLocale, useTranslations } from 'next-intl';
import { useId, useState } from 'react';

import { catalog } from '@/lib/data';
import { guideList } from '@/lib/guideList';
import { searchVaccines } from '@/lib/search/vaccines';
import s from './vaccines.module.css';
import { Input } from '@/components/design-system/atoms/FormControl';
import { FieldLabel } from '@/components/design-system/atoms/FieldText';
import { FormField } from '@/components/design-system/molecules/FormField';
import { Tabs } from '@/components/design-system/molecules/Tabs';
import { ListRowLink, ListRows } from '@/components/design-system/molecules/ListRow';
import { PageHeader, ScreenTemplate } from '@/components/design-system/templates/ScreenTemplate';

type Tab = 'vaccines' | 'guides';
const TABS: Tab[] = ['vaccines', 'guides'];

export function VaccinesIndexScreen() {
  const t = useTranslations('vaccines');
  const search = useSearchParams();
  const router = useRouter();
  const pathname = usePathname();
  const uid = useId();
  const tab: Tab = search.get('tab') === 'guides' ? 'guides' : 'vaccines';
  const ids = (v: Tab) => ({ tab: `${uid}-t-${v}`, panel: `${uid}-p-${v}` });

  function select(v: Tab) {
    router.replace(v === 'guides' ? `${pathname}?tab=guides` : pathname, { scroll: false });
  }
  return (
    <ScreenTemplate>
      <PageHeader title={t('title')}>
        <Tabs
          label={t('tabsLabel')}
          items={TABS.map((v) => ({ value: v, label: t(v === 'vaccines' ? 'vaccinesTab' : 'guidesTab'), id: ids(v).tab, panelId: ids(v).panel }))}
          selected={tab}
          onSelect={select}
        />
      </PageHeader>

      <div role="tabpanel" id={ids(tab).panel} aria-labelledby={ids(tab).tab} className={s.panel}>
        {tab === 'vaccines' ? <VaccineList /> : <GuideList />}
      </div>
    </ScreenTemplate>
  );
}

function VaccineList() {
  const t = useTranslations('vaccines');
  const locale = useLocale() as 'en' | 'es';
  const [query, setQuery] = useState('');
  const uid = useId();
  const collator = new Intl.Collator(locale);
  const list = query.trim() ? searchVaccines(query, catalog.vaccines) : [...catalog.vaccines].sort((a, b) => collator.compare(a.name[locale], b.name[locale]));

  return (
    <>
      <FormField>
        <FieldLabel htmlFor={`${uid}-q`}>{t('search')}</FieldLabel>
        <Input id={`${uid}-q`} type="search" value={query} onChange={(e) => setQuery(e.target.value)} />
      </FormField>

      <section aria-labelledby={`${uid}-list`}>
        <h2 id={`${uid}-list`} className={s.h2}>
          {query.trim() ? t('results') : t('az')}
        </h2>
        {list.length ? (
          <ListRows>
            {list.map((v) => (
              <li key={v.id}>
                <ListRowLink href={`/vaccines/${v.id}`} title={v.name[locale]} subtitle={v.abbreviation} />
              </li>
            ))}
          </ListRows>
        ) : (
          <p className={s.muted}>{t('noMatch', { query: query.trim() })}</p>
        )}
      </section>
    </>
  );
}

function GuideList() {
  const tGuides = useTranslations('guides');
  return (
    <ListRows>
      {guideList.map((slug) => (
        <li key={slug}>
          <ListRowLink href={`/vaccines/guides/${slug}`} title={tGuides(`titles.${slug}`)} />
        </li>
      ))}
    </ListRows>
  );
}
