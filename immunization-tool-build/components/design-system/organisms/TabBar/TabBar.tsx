// Organism · Tab bar: the app's main navigation, fixed at the bottom of screens that aren't forms.
import Link from 'next/link';
import type { ComponentType, SVGProps } from 'react';
import s from './TabBar.module.css';

export interface TabBarItem {
  id: string;
  label: string;
  href: string;
  icon: ComponentType<SVGProps<SVGSVGElement>>;
}

export function TabBar({ label, items, active }: { label: string; items: TabBarItem[]; active: string | null }) {
  return (
    <nav className={s.bar} aria-label={label}>
      <ul className={s.items}>
        {items.map(({ id, label: text, href, icon: Icon }) => (
          <li key={id}>
            <Link href={href} className={s.tab} aria-current={active === id ? 'page' : undefined}>
              <Icon aria-hidden />
              {text}
            </Link>
          </li>
        ))}
      </ul>
    </nav>
  );
}
