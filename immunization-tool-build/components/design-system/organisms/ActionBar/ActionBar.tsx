'use client';
// Organism · Action bar: a form's actions, fixed to the bottom of the screen (forms have no tab bar).
// Children: a ButtonGroup, optionally after an ActionBarSummary. It publishes its height as --action-bar-height,
// and the App frame keeps the footer clear of it, whatever the bar holds (one row, a summary, stacked buttons).
import { useLayoutEffect, useRef, type HTMLAttributes, type ReactNode } from 'react';
import s from './ActionBar.module.css';

export function ActionBar({ className, children, ...rest }: HTMLAttributes<HTMLDivElement>) {
  const ref = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => {
    const el = ref.current;
    if (!el) return;
    const root = document.documentElement;
    const set = () => root.style.setProperty('--action-bar-height', `${Math.ceil(el.getBoundingClientRect().height)}px`);
    set();
    const ro = new ResizeObserver(set);
    ro.observe(el);
    return () => {
      ro.disconnect();
      root.style.removeProperty('--action-bar-height');
    };
  }, []);
  return (
    <div ref={ref} className={[s.bar, className ?? ''].filter(Boolean).join(' ')} data-action-bar {...rest}>
      <div className={s.inner}>{children}</div>
    </div>
  );
}

/** A short live summary above the buttons ("2 children selected"). Announced when it changes. */
export function ActionBarSummary({ children }: { children: ReactNode }) {
  return (
    <p className={s.summary} aria-live="polite">
      {children}
    </p>
  );
}
