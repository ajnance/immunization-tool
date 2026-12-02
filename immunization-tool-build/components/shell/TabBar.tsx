'use client';
// The app's tab bar (SPEC.md §3), wired to the routes and the selected child. Hidden on full-screen forms.
import { useTranslations } from 'next-intl';
import { TabBar as DsTabBar } from '@/components/design-system/organisms/TabBar';
import { tabs, type TabId } from '@/lib/routes';
import { CalendarIcon, ClipboardIcon, HomeIcon, SyringeIcon } from './icons';
import { useSelectedChild } from './SelectedChild';

const icons = {
  home: HomeIcon,
  schedule: CalendarIcon,
  visitPrep: ClipboardIcon,
  vaccines: SyringeIcon,
};

export function TabBar({ active }: { active: TabId | null }) {
  const t = useTranslations('tabs');
  const { selected } = useSelectedChild();
  const items = tabs.map(({ id, href }) => ({
    id,
    label: t(id),
    icon: icons[id],
    // Child context carries across links (SPEC.md §4). Schedule opens the selected child's page (screen 2).
    href:
      id === 'schedule'
        ? selected
          ? `${href}/${encodeURIComponent(selected.id)}`
          : '/'
        : id === 'visitPrep' && selected
          ? `${href}?child=${encodeURIComponent(selected.id)}`
          : href,
  }));
  return <DsTabBar label={t('label')} items={items} active={active} />;
}
