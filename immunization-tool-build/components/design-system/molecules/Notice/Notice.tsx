// Molecule · Notice: a short message at the top of a screen (a schedule update, flu season), with an optional close.
import type { ReactNode } from 'react';
import { IconButton } from '@/components/design-system/atoms/IconButton';
import { XIcon } from '@/components/shell/icons';
import s from './Notice.module.css';

export interface NoticeProps {
  /** The message. May end with a TextLink ("See what changed"). */
  children: ReactNode;
  /** Shown with a close (X). The screen decides how long it stays closed. */
  onClose?: () => void;
  /** Close button label: "Close notice". Required with onClose. */
  closeLabel?: string;
  'data-testid'?: string;
}

export function Notice({ children, onClose, closeLabel, ...data }: NoticeProps) {
  return (
    <div className={s.notice} role="note" {...data}>
      <p className={s.text}>{children}</p>
      {onClose && <IconButton icon={XIcon} aria-label={closeLabel ?? ''} onClick={onClose} className={s.close} />}
    </div>
  );
}
