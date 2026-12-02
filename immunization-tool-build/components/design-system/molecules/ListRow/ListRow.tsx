// Molecule · List row: one tappable row in a list (a vaccine, a guide, a setting). The whole row is the link or button.
import Link from 'next/link';
import type { ComponentType, ReactNode, SVGProps } from 'react';
import { ChevronRightIcon } from '@/components/shell/icons';
import s from './ListRow.module.css';

type Icon = ComponentType<SVGProps<SVGSVGElement>>;
export type ListRowVariant = 'divided' | 'boxed';

interface Common {
  title: ReactNode;
  /** A second, muted line: an abbreviation ("MMR"), a date. */
  subtitle?: ReactNode;
  /** An icon before the title (boxed rows in Settings). */
  icon?: Icon;
  /** The icon at the end: where the row goes. Default chevron (another page). Plus: adds something. Arrow up-right: leaves the app. */
  endIcon?: Icon;
  /** divided: rows separated by lines (Vaccines, Guides). boxed: each row in its own gray box (Settings). */
  variant?: ListRowVariant;
  'aria-label'?: string;
}

function Inner({ title, subtitle, icon: StartIcon, endIcon: EndIcon = ChevronRightIcon }: Common) {
  return (
    <>
      {StartIcon && <StartIcon className={s.icon} aria-hidden />}
      <span className={s.text}>
        <span className={s.title}>{title}</span>
        {subtitle && <span className={s.subtitle}>{subtitle}</span>}
      </span>
      <EndIcon className={s.end} aria-hidden />
    </>
  );
}

const cls = (variant: ListRowVariant = 'divided', subtitle?: ReactNode) => [s.row, s[variant], subtitle ? s.withSubtitle : ''].filter(Boolean).join(' ');

/** A row that goes to another page. */
export function ListRowLink({ href, ...props }: Common & { href: string }) {
  return (
    <Link href={href} className={cls(props.variant, props.subtitle)} aria-label={props['aria-label']}>
      <Inner {...props} />
    </Link>
  );
}

/** A row that does something here (opens a dialog, starts install). */
export function ListRowButton({ onClick, ...props }: Common & { onClick?: () => void }) {
  return (
    <button type="button" onClick={onClick} className={cls(props.variant, props.subtitle)} aria-label={props['aria-label']}>
      <Inner {...props} />
    </button>
  );
}

/** The list around rows (a ul; put each row in an li). */
export function ListRows({ variant = 'divided', children, className }: { variant?: ListRowVariant; children: ReactNode; className?: string }) {
  return <ul className={[s.list, s[`list_${variant}`], className ?? ''].filter(Boolean).join(' ')}>{children}</ul>;
}
