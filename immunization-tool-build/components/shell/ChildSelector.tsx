'use client';
// The header's child switcher (SPEC.md §3), wired to the selected child. Forms don't show it.
import { useTranslations } from 'next-intl';
import { ChildSwitcher } from '@/components/design-system/organisms/ChildSwitcher';
import { useSelectedChild } from './SelectedChild';

export function ChildSelector() {
  const t = useTranslations('childSelector');
  const { children, selected, select } = useSelectedChild();
  return <ChildSwitcher kids={children} selectedId={selected?.id ?? null} onSelect={select} label={t('label')} noneText={t('none')} />;
}
