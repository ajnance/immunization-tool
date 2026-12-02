// Organism · Dose card (Overview's Due now, Needs info and Coming next): one dose of one vaccine, its status,
// its age window, why it matters, and what to do next.
import type { ReactNode } from 'react';
import { DoseChip, type DoseChipState } from '@/components/design-system/atoms/Chip';
import { TextLink } from '@/components/design-system/atoms/TextLink';
import s from './DoseCard.module.css';

export interface DoseCardProps {
  /** The vaccine's full name; links to its page. */
  vaccineName: string;
  vaccineHref: string;
  chip: { state: DoseChipState; label: string };
  /** "Dose 3 · 6–18 months" */
  detail: string;
  /** One line on what the vaccine protects against. */
  why: string;
  /** What to do: "Record this dose" (due, overdue), "Update this dose" (needs info). None for Coming next. */
  action?: { href: string; label: ReactNode };
}

export function DoseCard({ vaccineName, vaccineHref, chip, detail, why, action }: DoseCardProps) {
  return (
    <div className={s.card}>
      <div className={s.head}>
        <TextLink href={vaccineHref} standalone className={s.name}>
          {vaccineName}
        </TextLink>
        <DoseChip state={chip.state} label={chip.label} />
      </div>
      <p className={s.detail}>{detail}</p>
      <p className={s.why}>{why}</p>
      {action && (
        <TextLink href={action.href} standalone strong>
          {action.label}
        </TextLink>
      )}
    </div>
  );
}

/** A list of dose cards (a ul; each card in an li). */
export function DoseCards({ children }: { children: ReactNode }) {
  return <ul className={s.list}>{children}</ul>;
}
