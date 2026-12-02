// Atom · Icon button: an action shown only as an icon (close). Its aria-label is required, since there's no visible text.
import type { ButtonHTMLAttributes, ComponentType, SVGProps } from 'react';
import s from './IconButton.module.css';

export type IconButtonTone = 'default' | 'inverse';
export type IconButtonShape = 'rounded' | 'circle';

export type IconButtonProps = Omit<ButtonHTMLAttributes<HTMLButtonElement>, 'children' | 'aria-label'> & {
  /** The icon (decorative). */
  icon: ComponentType<SVGProps<SVGSVGElement>>;
  /** What it does, read out and shown as a tooltip by some browsers: "Close notice", "Close the School and childcare guide". */
  'aria-label': string;
  /** default: on a light surface. inverse: on the charcoal toast. */
  tone?: IconButtonTone;
  /** rounded: in a row (notice, toast, dialog). circle: in a card's corner (guide card). */
  shape?: IconButtonShape;
};

/** A 44 × 44px icon-only button. */
export function IconButton({ icon: Icon, tone = 'default', shape = 'rounded', className, type = 'button', ...rest }: IconButtonProps) {
  return (
    <button type={type} className={[s.button, s[tone], s[shape], className ?? ''].filter(Boolean).join(' ')} {...rest}>
      <Icon aria-hidden />
    </button>
  );
}
