// Molecule · Button group: buttons that belong together (Cancel · Save). See ButtonGroup.mdx.
import type { HTMLAttributes } from 'react';
import s from './ButtonGroup.module.css';

export type ButtonGroupLayout = 'equal' | 'stack' | 'wrap';

export type ButtonGroupProps = HTMLAttributes<HTMLDivElement> & {
  /** equal: side by side, same width (a form's Cancel · Save). stack: one per row, full width. wrap: natural widths, wrapping. */
  layout?: ButtonGroupLayout;
};

export function ButtonGroup({ layout = 'equal', className, ...rest }: ButtonGroupProps) {
  return <div className={[s.group, s[layout], className ?? ''].filter(Boolean).join(' ')} {...rest} />;
}
