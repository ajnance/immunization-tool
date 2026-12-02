// Templates · Screen layout. ScreenTemplate: a tab screen (Home, a child's page, Visit Prep, Vaccines & Guides,
// Settings), sections 32px apart. PageHeader: the top of a screen or form (back link, eyebrow, title, actions, intro,
// and anything under the title such as tabs). See ScreenTemplate.mdx.
import type { HTMLAttributes, ReactNode } from 'react';
import s from './ScreenTemplate.module.css';

type Tag = 'section' | 'article' | 'div';

export function ScreenTemplate({ as: Tag = 'section', className, ...rest }: HTMLAttributes<HTMLElement> & { as?: Tag }) {
  return <Tag className={[s.screen, className ?? ''].filter(Boolean).join(' ')} {...rest} />;
}

export interface PageHeaderProps {
  /** A back link above the title (a TextLink: "← Back", "← All guides"). */
  back?: ReactNode;
  /** A small line above the title: the child chip on a form, "Child 1 of 2" in onboarding. */
  eyebrow?: ReactNode;
  /** The h1 text. */
  title: ReactNode;
  titleId?: string;
  /** Buttons at the title's right (Add Record +, Print); they wrap under it on narrow screens. */
  actions?: ReactNode;
  /** A sentence under the title. */
  intro?: ReactNode;
  /** Anything else in the header, after the intro (tabs, a status line). */
  children?: ReactNode;
}

export function PageHeader({ back, eyebrow, title, titleId, actions, intro, children }: PageHeaderProps) {
  return (
    <header className={s.header}>
      {back}
      {eyebrow}
      <div className={actions ? s.titleRow : undefined}>
        <h1 id={titleId} className={s.title}>
          {title}
        </h1>
        {actions && <div className={s.actions}>{actions}</div>}
      </div>
      {intro && <p className={s.intro}>{intro}</p>}
      {children && <div className={s.below}>{children}</div>}
    </header>
  );
}
