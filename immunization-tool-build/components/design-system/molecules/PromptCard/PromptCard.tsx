// Molecule · Prompt cards on a child's Overview. StartCard: a getting-started step the whole card links to.
// GuideCard: a suggested guide, with a "Go to Guide" link and a close. See PromptCard.mdx.
import type { ComponentType, ReactNode, SVGProps } from 'react';
import Link from 'next/link';
import { IconButton } from '@/components/design-system/atoms/IconButton';
import { TextLink } from '@/components/design-system/atoms/TextLink';
import { ChevronRightIcon, XIcon } from '@/components/shell/icons';
import s from './PromptCard.module.css';

export interface StartCardProps {
  href: string;
  icon: ComponentType<SVGProps<SVGSVGElement>>;
  title: ReactNode;
  body: ReactNode;
  'data-testid'?: string;
}

/** A getting-started step: solid, filled, with an icon in a charcoal circle. The whole card is the link. */
export function StartCard({ href, icon: Icon, title, body, ...data }: StartCardProps) {
  return (
    <Link href={href} className={s.start} {...data}>
      <span className={s.startIcon} aria-hidden>
        <Icon />
      </span>
      <span className={s.text}>
        <span className={s.title}>{title}</span>
        <span className={s.startBody}>{body}</span>
      </span>
      <ChevronRightIcon className={s.chevron} aria-hidden />
    </Link>
  );
}

export interface GuideCardProps {
  title: ReactNode;
  body: ReactNode;
  /** The guide's page. */
  href: string;
  /** "Go to Guide" */
  linkLabel: ReactNode;
  /** Close it for good. */
  onClose: () => void;
  /** "Close the School and childcare guide" */
  closeLabel: string;
  'data-testid'?: string;
}

/** A suggested guide: dashed border, title, description, a link, and a close (X) in the corner. */
export function GuideCard({ title, body, href, linkLabel, onClose, closeLabel, ...data }: GuideCardProps) {
  return (
    <div className={s.guide} {...data}>
      <span className={s.title}>{title}</span>
      <span className={s.body}>{body}</span>
      <TextLink href={href} standalone className={s.link}>
        {linkLabel}
      </TextLink>
      <IconButton icon={XIcon} shape="circle" aria-label={closeLabel} onClick={onClose} className={s.close} />
    </div>
  );
}
