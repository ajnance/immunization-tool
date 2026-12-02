// Molecule · Choice: one radio or checkbox with its label, in a card, a pill, or plain. ChoiceGroup wraps a set of
// them in a fieldset with its legend. See Choice.mdx for when to use each shape.
import { forwardRef, type InputHTMLAttributes, type ReactNode } from 'react';
import { FieldHint, FieldMessage } from '@/components/design-system/atoms/FieldText';
import s from './Choice.module.css';

export type ChoiceShape = 'card' | 'pill' | 'plain';
export const choiceShapes: readonly ChoiceShape[] = ['card', 'pill', 'plain'];

export type ChoiceProps = Omit<InputHTMLAttributes<HTMLInputElement>, 'type' | 'title'> & {
  /** radio: pick one. checkbox: pick any (or agree to one thing). */
  type: 'radio' | 'checkbox';
  /** card: a full-width row, for choices with more to say. pill: short answers side by side. plain: no border (an option inside a panel). */
  shape?: ChoiceShape;
  /** The choice's name. Required: it's the input's label. */
  label: ReactNode;
  /** A second line under the label (card only): "Born May 2026". The label turns bold when there is one. */
  description?: ReactNode;
  /** Something shown at the end of the row (card or plain): a status chip. Decorative to the choice. */
  end?: ReactNode;
  /** Set apart with a darker fill (card only): a required agreement. */
  emphasis?: boolean;
};

/** One choice. Every native input attribute (name, value, checked, onChange, ref, aria-*) goes to the input. */
export const Choice = forwardRef<HTMLInputElement, ChoiceProps>(function Choice(
  { type, shape = 'card', label, description, end, emphasis = false, className, id, ...input },
  ref,
) {
  return (
    <label
      htmlFor={id}
      className={[s.choice, s[shape], description ? s.withDescription : '', emphasis ? s.emphasis : '', className ?? ''].filter(Boolean).join(' ')}
    >
      <input ref={ref} id={id} type={type} className={s.control} {...input} />
      <span className={s.text}>
        <span className={s.label}>{label}</span>
        {description && <span className={s.description}>{description}</span>}
      </span>
      {end && <span className={s.end}>{end}</span>}
    </label>
  );
});

/** A choice that can't be picked (already added): no control, dashed border, with a reason at the end. Card only. */
export function UnavailableChoice({ label, description, end, className }: { label: ReactNode; description?: ReactNode; end?: ReactNode; className?: string }) {
  return (
    <div className={[s.choice, s.card, s.unavailable, description ? s.withDescription : '', className ?? ''].filter(Boolean).join(' ')}>
      <span className={s.text}>
        <span className={s.label}>{label}</span>
        {description && <span className={s.description}>{description}</span>}
      </span>
      {end && <span className={s.end}>{end}</span>}
    </div>
  );
}

export type ChoiceGroupLayout = 'stack' | 'wrap';

export interface ChoiceGroupProps {
  /** The question, shown as the fieldset's legend. */
  legend: ReactNode;
  /** Hide the legend visually (it's still read out) when the screen's heading already asks the question. */
  hideLegend?: boolean;
  /** stack: one per row (cards). wrap: side by side, wrapping (pills). */
  layout?: ChoiceGroupLayout;
  /** Help under the legend. */
  hint?: ReactNode;
  hintId?: string;
  /** An error for the whole group, under the choices. */
  error?: ReactNode;
  errorId?: string;
  /** Render the choices as a list (ul) when they're a list of things (children, accounts). */
  as?: 'div' | 'ul';
  id?: string;
  className?: string;
  /** Disable every choice in the group (while saving). */
  disabled?: boolean;
  /** Ids of text that describes the whole group (its hint or error). */
  'aria-describedby'?: string;
  children: ReactNode;
}

/** A set of choices answering one question. */
export function ChoiceGroup({
  legend,
  hideLegend,
  layout = 'stack',
  hint,
  hintId,
  error,
  errorId,
  as: Items = 'div',
  id,
  className,
  children,
  ...rest
}: ChoiceGroupProps) {
  return (
    <fieldset className={[s.group, className ?? ''].filter(Boolean).join(' ')} {...rest}>
      <legend className={hideLegend ? 'visually-hidden' : s.legend}>{legend}</legend>
      {hint && <FieldHint id={hintId}>{hint}</FieldHint>}
      <Items id={id} className={[s.items, s[layout]].join(' ')}>
        {children}
      </Items>
      {error && <FieldMessage id={errorId}>{error}</FieldMessage>}
    </fieldset>
  );
}
