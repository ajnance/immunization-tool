// Template · Auth: a single card on a gray page, for signing in (matches HealthyChildren.org's sign-in).
import type { FormHTMLAttributes } from 'react';
import s from './AuthTemplate.module.css';

export function AuthTemplate({ className, ...rest }: FormHTMLAttributes<HTMLFormElement>) {
  return (
    <div className={s.backdrop}>
      <form className={[s.card, className ?? ''].filter(Boolean).join(' ')} {...rest} />
    </div>
  );
}
