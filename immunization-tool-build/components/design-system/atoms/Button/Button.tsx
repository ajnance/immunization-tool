// Atom · Button: an action. A native <button> (Button) or a link that looks like one (ButtonLink, for navigation).
// See Button.mdx for when to use each option.
import Link from 'next/link';
import type { ButtonHTMLAttributes, ComponentProps, ComponentType, ReactNode, SVGProps } from 'react';
import s from './Button.module.css';

export type ButtonVariant = 'primary' | 'secondary';
export const buttonVariants: readonly ButtonVariant[] = ['primary', 'secondary'];
export type ButtonShape = 'rounded' | 'pill';
export const buttonShapes: readonly ButtonShape[] = ['rounded', 'pill'];
export type ButtonIconPosition = 'start' | 'end';

export interface ButtonOptions {
  /** primary: the one main action in a group (Save, Continue). secondary: everything else (Cancel, Print). */
  variant?: ButtonVariant;
  /** rounded: every button, except pill: account actions on the login and Settings screens (Continue, Log out). */
  shape?: ButtonShape;
  /** Fill the width of its container (bottom action bars and stacked choices on phones). */
  block?: boolean;
  /** Tighter padding, one line: for buttons side by side in a narrow card. A button with an icon is always compact. */
  compact?: boolean;
  /** Decorative icon (aria-hidden), 16px. "+" for "add" actions goes at the end. */
  icon?: ComponentType<SVGProps<SVGSVGElement>>;
  /** Where the icon goes. Default end ("Add Record +"); start for icons that name the action (Log out). */
  iconPosition?: ButtonIconPosition;
}

/** The class names for a button's look (Button and ButtonLink also set data-button="primary" | "secondary" for tests), for the rare element that can't be Button or ButtonLink (a file input's label). */
export function buttonClassName({ variant = 'secondary', shape = 'rounded', block = false, compact = false, icon }: ButtonOptions = {}, extra?: string) {
  return [s.button, s[variant], s[shape], block ? s.block : '', compact || icon ? s.compact : '', extra ?? ''].filter(Boolean).join(' ');
}

function content(children: ReactNode, Icon?: ButtonOptions['icon'], position: ButtonIconPosition = 'end') {
  if (!Icon) return children;
  return position === 'start' ? (
    <>
      <Icon aria-hidden />
      {children}
    </>
  ) : (
    <>
      {children}
      <Icon aria-hidden />
    </>
  );
}

export type ButtonProps = ButtonOptions & ButtonHTMLAttributes<HTMLButtonElement>;

/** An action on this screen (save, open a dialog, cancel a form step). `type` defaults to "button". */
export function Button({ variant, shape, block, compact, icon, iconPosition, className, type = 'button', children, ...rest }: ButtonProps) {
  return (
    <button type={type} className={buttonClassName({ variant, shape, block, compact, icon }, className)} data-button={variant ?? 'secondary'} {...rest}>
      {content(children, icon, iconPosition)}
    </button>
  );
}

export type ButtonLinkProps = ButtonOptions & ComponentProps<typeof Link>;

/** Navigation that looks like a button (Add Record +, Cancel back to the page it came from). */
export function ButtonLink({ variant, shape, block, compact, icon, iconPosition, className, children, ...rest }: ButtonLinkProps) {
  return (
    <Link className={buttonClassName({ variant, shape, block, compact, icon }, className)} data-button={variant ?? 'secondary'} {...rest}>
      {content(children, icon, iconPosition)}
    </Link>
  );
}
