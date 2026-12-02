'use client';
// Molecule · Tabs: switch between views of one screen (Overview / Schedule; Vaccines / Guides). WAI-ARIA tabs:
// arrow keys, Home and End move between them; only the selected tab is in the tab order. The screen renders the panel
// with role="tabpanel", the id from `panelId` and aria-labelledby set to the tab's id.
import { useRef, type ReactNode } from 'react';
import s from './Tabs.module.css';

export interface TabItem<V extends string> {
  value: V;
  label: ReactNode;
  /** The tab's id (the panel's aria-labelledby). */
  id: string;
  /** The panel's id (the tab's aria-controls). */
  panelId: string;
}

export interface TabsProps<V extends string> {
  /** What the tabs switch between, read out: "Child views", "Vaccines and guides". */
  label: string;
  items: TabItem<V>[];
  selected: V;
  onSelect(value: V): void;
}

export function Tabs<V extends string>({ label, items, selected, onSelect }: TabsProps<V>) {
  const refs = useRef<Partial<Record<V, HTMLButtonElement | null>>>({});
  function onKey(e: React.KeyboardEvent, i: number) {
    const n = items.length;
    const j = e.key === 'ArrowRight' ? (i + 1) % n : e.key === 'ArrowLeft' ? (i - 1 + n) % n : e.key === 'Home' ? 0 : e.key === 'End' ? n - 1 : -1;
    if (j < 0) return;
    e.preventDefault();
    onSelect(items[j].value);
    refs.current[items[j].value]?.focus();
  }
  return (
    <div role="tablist" aria-label={label} className={s.tabs}>
      {items.map((item, i) => (
        <button
          key={item.value}
          ref={(el) => {
            refs.current[item.value] = el;
          }}
          type="button"
          role="tab"
          id={item.id}
          aria-selected={selected === item.value}
          aria-controls={item.panelId}
          tabIndex={selected === item.value ? 0 : -1}
          className={s.tab}
          onClick={() => onSelect(item.value)}
          onKeyDown={(e) => onKey(e, i)}
        >
          {item.label}
        </button>
      ))}
    </div>
  );
}
