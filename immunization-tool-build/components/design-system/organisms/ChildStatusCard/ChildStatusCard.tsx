// Organism · Child status card (Home): a child's name and timing status, the next doses, and a Needs info chip.
// The whole card opens the child's page: the name is the link, stretched over the card.
import Link from 'next/link';
import { ChildStatusChip, DoseChip, type ChildStatus } from '@/components/design-system/atoms/Chip';
import { ChevronRightIcon } from '@/components/shell/icons';
import s from './ChildStatusCard.module.css';

export interface ChildStatusCardProps {
  name: string;
  href: string;
  /** Timing only: overdue · dueSoon · onTrack. Needs info is its own chip (needsInfoLabel). Undefined while loading. */
  status?: Exclude<ChildStatus, 'needsInfo'>;
  /** The next doses, up to 3: short vaccine name and its age window. */
  next?: Array<{ key: string; vaccine: string; window: string }>;
  /** "+3 more" when there are more than shown. */
  moreLabel?: string;
  /** Shown when nothing is due or coming: "Nothing due right now". */
  nothingDueLabel: string;
  /** "1 needs info", when any dose is marked Not sure. */
  needsInfoLabel?: string;
  'data-testid'?: string;
}

export function ChildStatusCard({ name, href, status, next, moreLabel, nothingDueLabel, needsInfoLabel, ...data }: ChildStatusCardProps) {
  return (
    <article className={s.card} {...data}>
      <div className={s.head}>
        <h2 className={s.name}>
          <Link href={href} className={s.link}>
            {name}
          </Link>
        </h2>
        {status && <ChildStatusChip status={status} />}
      </div>
      {status && (
        <div className={s.next}>
          {next && next.length > 0 ? (
            <>
              <ul className={s.list}>
                {next.map((d) => (
                  <li key={d.key}>
                    <span className={s.vaccine}>{d.vaccine}</span>
                    <span className={s.window}>{d.window}</span>
                  </li>
                ))}
              </ul>
              {moreLabel && <span className={s.more}>{moreLabel}</span>}
            </>
          ) : (
            <span className={s.nothing}>{nothingDueLabel}</span>
          )}
        </div>
      )}
      {needsInfoLabel && (
        <span className={s.needsInfo}>
          <DoseChip state="needsInfo" label={needsInfoLabel} />
        </span>
      )}
      <ChevronRightIcon className={s.chevron} aria-hidden />
    </article>
  );
}
