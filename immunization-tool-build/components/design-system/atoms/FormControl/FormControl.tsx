// Atoms · Form controls: Input, TextArea and Select share one look (control.module.css). Invalid state comes from
// aria-invalid, so it's announced and styled from the same attribute. See FormControl.mdx.
import { forwardRef, type InputHTMLAttributes, type SelectHTMLAttributes, type TextareaHTMLAttributes } from 'react';
import s from './FormControl.module.css';

export type InputAppearance = 'default' | 'filled';
export type TextAreaSize = 'sm' | 'md';
export type SelectAppearance = 'default' | 'pill';

export type InputProps = InputHTMLAttributes<HTMLInputElement> & {
  /** default: white with a strong border. filled: gray fill, quiet border (the Log in screen, matching HealthyChildren.org). */
  appearance?: InputAppearance;
};

/** One-line text: name, year, email, phone, search. Use `type` (text, email, tel, search, number…) and `inputMode`. */
export const Input = forwardRef<HTMLInputElement, InputProps>(function Input({ appearance = 'default', className, ...rest }, ref) {
  return <input ref={ref} className={[s.control, s.input, s[appearance], className ?? ''].filter(Boolean).join(' ')} {...rest} />;
});

export type TextAreaProps = TextareaHTMLAttributes<HTMLTextAreaElement> & {
  /** Starting height. md (88px): notes and questions. sm (72px): editing a short item in place. Both grow by dragging. */
  size?: TextAreaSize;
};

/** Several lines of free text: notes, questions, answers, medical conditions. */
export const TextArea = forwardRef<HTMLTextAreaElement, TextAreaProps>(function TextArea({ size = 'md', className, ...rest }, ref) {
  return <textarea ref={ref} className={[s.control, s.textarea, s[`textarea_${size}`], className ?? ''].filter(Boolean).join(' ')} {...rest} />;
});

export type SelectProps = SelectHTMLAttributes<HTMLSelectElement> & {
  /** default: a form field. pill: a setting chosen in place, centered (the language picker in Settings). */
  appearance?: SelectAppearance;
};

/** Pick one from a list of more than about 5 options (month, vaccine, language). Fewer options: radio choices. */
export const Select = forwardRef<HTMLSelectElement, SelectProps>(function Select({ appearance = 'default', className, ...rest }, ref) {
  return <select ref={ref} className={[s.control, s.select, s[`select_${appearance}`], className ?? ''].filter(Boolean).join(' ')} {...rest} />;
});
