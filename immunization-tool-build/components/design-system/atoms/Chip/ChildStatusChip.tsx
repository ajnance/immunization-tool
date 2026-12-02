'use client';
// Atom · Child status chip: a child's overall status (SPEC.md §7, §9) as a Chip, with its own text.
import { useTranslations } from 'next-intl';
import { AlertIcon, CheckIcon, ClockIcon, QuestionIcon } from '@/components/shell/icons';
import type { ChildStatus } from '@/lib/schedule/types';
import { Chip, type ChipIcon, type ChipTone } from './Chip';

export type { ChildStatus };

export const childStatusSpec: Record<ChildStatus, { tone: ChipTone; icon: ChipIcon }> = {
  onTrack: { tone: 'neutral', icon: CheckIcon },
  dueSoon: { tone: 'due', icon: ClockIcon },
  overdue: { tone: 'overdue', icon: AlertIcon },
  needsInfo: { tone: 'needsInfo', icon: QuestionIcon },
};

export function ChildStatusChip({ status }: { status: ChildStatus }) {
  const t = useTranslations('status');
  const { tone, icon } = childStatusSpec[status];
  return (
    <Chip tone={tone} icon={icon} data-state={status}>
      {t(status)}
    </Chip>
  );
}
