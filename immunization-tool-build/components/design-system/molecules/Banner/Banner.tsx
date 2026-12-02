// Molecule · Banner: a full-width strip at the very top of the app about the app itself (sample data, offline).
import type { ReactNode } from 'react';
import s from './Banner.module.css';

export type BannerTone = 'sample' | 'offline';

export interface BannerProps {
  /** sample: dev only, striped, while sample data is loaded. offline: the device has no connection. */
  tone: BannerTone;
  children: ReactNode;
  /** An action at the end (Reset mock data). */
  action?: ReactNode;
  'data-testid'?: string;
}

export function Banner({ tone, children, action, ...data }: BannerProps) {
  return (
    <div className={[s.banner, s[tone]].join(' ')} role={tone === 'offline' ? 'status' : 'note'} {...data}>
      <span>{children}</span>
      {action}
    </div>
  );
}
