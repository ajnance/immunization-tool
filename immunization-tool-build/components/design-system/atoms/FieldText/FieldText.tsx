// Atoms · Field text: the words around a form control. FieldLabel names it, FieldHint explains it,
// FieldMessage reports a problem with it, and FormError reports a problem with the whole form. See FieldText.mdx.
import type { HTMLAttributes, LabelHTMLAttributes, Ref } from 'react';
import { AlertIcon } from '@/components/shell/icons';
import s from './FieldText.module.css';

export type FieldLabelSize = 'md' | 'sm';
export type FieldMessageTone = 'error' | 'warning';

export type FieldLabelProps = LabelHTMLAttributes<HTMLLabelElement> & {
  /** md: a field's name ("Child's first name"). sm: a part inside a group that already has a name (Month, Year). */
  size?: FieldLabelSize;
};

/** A control's visible name. Always tied to the control with htmlFor. */
export function FieldLabel({ size = 'md', className, ...rest }: FieldLabelProps) {
  return <label className={[s.label, s[`label_${size}`], className ?? ''].filter(Boolean).join(' ')} {...rest} />;
}

/** Help under a label or control. Give it an id and point the control's aria-describedby at it. */
export function FieldHint({ className, ...rest }: ParagraphProps) {
  return <p className={[s.hint, className ?? ''].filter(Boolean).join(' ')} {...rest} />;
}

type ParagraphProps = HTMLAttributes<HTMLParagraphElement> & { ref?: Ref<HTMLParagraphElement> };

export type FieldMessageProps = ParagraphProps & {
  /** error: blocks saving ("Enter the month and year."). warning: saving is allowed, but check this. */
  tone?: FieldMessageTone;
};

/** A problem with one field, with the alert icon. Give it an id and point the control's aria-describedby at it. */
export function FieldMessage({ tone = 'error', className, children, ...rest }: FieldMessageProps) {
  return (
    <p className={[s.message, s[tone], className ?? ''].filter(Boolean).join(' ')} {...rest}>
      <AlertIcon aria-hidden />
      {children}
    </p>
  );
}

/** A problem with the whole form or the save (conflict, network). Announced as soon as it appears (role="alert"). */
export function FormError({ className, ...rest }: ParagraphProps) {
  return <p role="alert" className={[s.formError, className ?? ''].filter(Boolean).join(' ')} {...rest} />;
}
