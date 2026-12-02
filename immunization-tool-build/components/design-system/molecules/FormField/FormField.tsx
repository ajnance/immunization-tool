// Molecule · Form field: one control with its label, hint and message, spaced the same way everywhere.
// Children are atoms (FieldLabel, a control, FieldHint, FieldMessage) in that order. See FormField.mdx.
import type { HTMLAttributes } from 'react';
import s from './FormField.module.css';

export function FormField({ className, ...rest }: HTMLAttributes<HTMLDivElement>) {
  return <div className={[s.field, className ?? ''].filter(Boolean).join(' ')} {...rest} />;
}
