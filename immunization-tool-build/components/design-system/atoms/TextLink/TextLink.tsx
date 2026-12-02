// Atom · Text link: navigation shown as underlined text (TextLink), or a small action shown the same way (LinkButton).
// See TextLink.mdx for when to use each option.
import Link from 'next/link';
import type { ButtonHTMLAttributes, ComponentProps } from 'react';
import s from './TextLink.module.css';

export interface TextLinkOptions {
  /** On its own (not inside a sentence): a 44px-tall tap target. Inside a sentence: false. */
  standalone?: boolean;
  /** Semibold. For a link that is the main thing in its spot ("Record this dose", "← Back"). */
  strong?: boolean;
}

function cls({ standalone, strong }: TextLinkOptions, extra?: string) {
  return [s.link, standalone ? s.standalone : '', strong ? s.strong : '', extra ?? ''].filter(Boolean).join(' ');
}

export type TextLinkProps = TextLinkOptions & ComponentProps<typeof Link>;

/** A link that looks like a link. Default: inline (inside a sentence). */
export function TextLink({ standalone = false, strong = false, className, ...rest }: TextLinkProps) {
  return <Link className={cls({ standalone, strong }, className)} {...rest} />;
}

export type LinkButtonProps = TextLinkOptions & ButtonHTMLAttributes<HTMLButtonElement>;

/** A small action that looks like a link (Edit, Add answer, Remove, Delete entry). Always standalone and strong by default. */
export function LinkButton({ standalone = true, strong = true, className, type = 'button', ...rest }: LinkButtonProps) {
  return <button type={type} className={cls({ standalone, strong }, `${s.button} ${className ?? ''}`)} {...rest} />;
}
