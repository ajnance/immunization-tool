// Molecule · Count tiles: a row of numbers with their labels (Due now · Overdue · Needs info). A description list.
import type { ReactNode } from 'react';
import s from './CountTile.module.css';

export interface CountTileProps {
  label: ReactNode;
  value: number;
  /** Draw attention: a 2px charcoal border. Only for a count that means something is late (Overdue > 0). */
  alert?: boolean;
}

/** One number with its label. Use inside CountTiles. */
export function CountTile({ label, value, alert = false }: CountTileProps) {
  return (
    <div className={[s.tile, alert ? s.alert : ''].filter(Boolean).join(' ')} data-alert={alert || undefined}>
      <dt>{label}</dt>
      <dd>{value}</dd>
    </div>
  );
}

/** The row of tiles (a dl). Three across at every width. */
export function CountTiles({ children, 'aria-label': label }: { children: ReactNode; 'aria-label'?: string }) {
  return (
    <dl className={s.tiles} aria-label={label}>
      {children}
    </dl>
  );
}
