// Template · Form: a full-screen form or step (Dose Edit, Add a custom vaccine, Edit profile, onboarding).
// Fields 16px apart; the screen ends with an Action bar (rendered inside it). No tab bar, no child switcher.
import type { FormHTMLAttributes, HTMLAttributes } from 'react';
import s from './FormTemplate.module.css';

type Props = (HTMLAttributes<HTMLElement> & { as?: 'section' | 'div' }) | (FormHTMLAttributes<HTMLFormElement> & { as: 'form' });

export function FormTemplate({ as = 'section', className, ...rest }: Props) {
  const cls = [s.form, className ?? ''].filter(Boolean).join(' ');
  if (as === 'form') return <form className={cls} {...(rest as FormHTMLAttributes<HTMLFormElement>)} />;
  const Tag = as;
  return <Tag className={cls} {...(rest as HTMLAttributes<HTMLElement>)} />;
}
