// Atom · Chip: a short status or label in a pill. Meaning comes from its tone (border pattern + fill),
// its icon and its text together — never from color alone. See Chip.mdx for when to use each tone.
import type { ComponentType, ReactNode, SVGProps } from 'react';
import s from './Chip.module.css';

export type ChipTone = 'complete' | 'due' | 'overdue' | 'needsInfo' | 'neutral' | 'inactive' | 'outline' | 'emphasis' | 'marker';
export const chipTones: readonly ChipTone[] = ['complete', 'due', 'overdue', 'needsInfo', 'neutral', 'inactive', 'outline', 'emphasis', 'marker'];
export type ChipSize = 'sm' | 'md';
export const chipSizes: readonly ChipSize[] = ['sm', 'md'];
export type ChipIcon = ComponentType<SVGProps<SVGSVGElement>>;

export interface ChipProps {
  /** What the chip means. Each tone has one border pattern and one meaning (see the Rules page). */
  tone?: ChipTone;
  /** sm: statuses in rows and cards. md: labels that name something (the child on a form, the delayed-schedule flag). */
  size?: ChipSize;
  /** Decorative icon before the text (aria-hidden). Statuses always have one; plain labels may not. */
  icon?: ChipIcon;
  /** Let a long label wrap onto more lines (e.g. "Leo is past the age limit…"). Short chips never wrap. */
  wrap?: boolean;
  /** The visible text. Required: a chip is never icon-only. */
  children: ReactNode;
  /** Element to render: span (default, inline) or p (a chip on its own line). */
  as?: 'span' | 'p';
  /** Layout only (margins). Don't restyle the chip. */
  className?: string;
  'aria-label'?: string;
  'data-state'?: string;
  'data-testid'?: string;
}

export function Chip({ tone = 'outline', size = 'sm', icon: Icon, wrap = false, children, as: Tag = 'span', className, ...data }: ChipProps) {
  return (
    <Tag className={[s.chip, s[size], s[tone], wrap ? s.wrap : '', className ?? ''].filter(Boolean).join(' ')} {...data}>
      {Icon && <Icon />}
      {children}
    </Tag>
  );
}
