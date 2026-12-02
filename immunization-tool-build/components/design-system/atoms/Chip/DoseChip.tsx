'use client';
// Atom · Dose chip: a dose's (or a seasonal vaccine's) state as a Chip. The state fixes the tone and icon,
// so the same state always looks the same (rule: one pattern, one meaning). The label text comes from the caller
// (useScheduleText), because it can include a date or the child's name.
import { AlertIcon, CalendarIcon, CheckIcon, ClockIcon, DashIcon, PauseIcon, QuestionIcon, ShieldIcon, XIcon } from '@/components/shell/icons';
import type { DoseStateKind, SeasonalStateKind } from '@/lib/schedule';
import { Chip, type ChipIcon, type ChipTone } from './Chip';

export type DoseChipState = DoseStateKind | SeasonalStateKind;

/** Each state's tone and icon. The Rules page is generated from this table. */
export const doseChipSpec: Record<DoseChipState, { tone: ChipTone; icon: ChipIcon; wrap?: boolean }> = {
  received: { tone: 'complete', icon: CheckIcon },
  dueNow: { tone: 'due', icon: ClockIcon },
  upcoming: { tone: 'neutral', icon: CalendarIcon },
  overdue: { tone: 'overdue', icon: AlertIcon },
  notEntered: { tone: 'inactive', icon: DashIcon },
  needsInfo: { tone: 'needsInfo', icon: QuestionIcon },
  postponed: { tone: 'neutral', icon: PauseIcon },
  exempt: { tone: 'inactive', icon: ShieldIcon },
  notGiven: { tone: 'inactive', icon: XIcon },
  declined: { tone: 'inactive', icon: XIcon },
  notNeeded: { tone: 'inactive', icon: DashIcon },
  noLongerRecommended: { tone: 'inactive', icon: DashIcon, wrap: true },
  dueThisSeason: { tone: 'due', icon: ClockIcon },
  outOfSeason: { tone: 'neutral', icon: CalendarIcon },
  notYetEligible: { tone: 'neutral', icon: CalendarIcon },
  askPediatrician: { tone: 'needsInfo', icon: QuestionIcon },
};

export function DoseChip({ state, label }: { state: DoseChipState; label: string }) {
  const { tone, icon, wrap } = doseChipSpec[state];
  return (
    <Chip tone={tone} icon={icon} wrap={wrap} data-state={state}>
      {label}
    </Chip>
  );
}
