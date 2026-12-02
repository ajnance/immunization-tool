// Organism · App header: banners, then the brand (logo and product name, linking Home), Settings, and the child switcher.
// Mobile: brand left and Settings right, then the switcher centered under a rule. Tablet and up: one row.
import Link from 'next/link';
import type { ReactNode } from 'react';
import { GearIcon } from '@/components/shell/icons';
import hcLogo from '@/public/brand/healthychildren.svg';
import s from './AppHeader.module.css';

export interface AppHeaderProps {
  /** Banners above the brand (sample data, offline). */
  banners?: ReactNode;
  productName: string;
  logoAlt: string;
  /** The child switcher, on screens that have one. */
  switcher?: ReactNode;
  /** The Settings gear, on signed-in pages. `active` on Settings itself. */
  settings?: { label: string; active: boolean };
}

export function AppHeader({ banners, productName, logoAlt, switcher, settings }: AppHeaderProps) {
  return (
    <header className={s.header}>
      {banners}
      <div className={s.bar}>
        <div className={s.inner}>
          <Link href="/" className={s.brand}>
            {/* eslint-disable-next-line @next/next/no-img-element -- static brand art */}
            <img src={hcLogo.src} alt={logoAlt} className={s.logo} width={350} height={55} />
            <span className={s.product}>{productName}</span>
          </Link>
          {switcher && <div className={s.switcher}>{switcher}</div>}
          {settings && (
            <Link
              href="/settings"
              className={s.settings}
              aria-label={settings.label}
              title={settings.label}
              aria-current={settings.active ? 'page' : undefined}
            >
              <GearIcon aria-hidden />
            </Link>
          )}
        </div>
      </div>
    </header>
  );
}
