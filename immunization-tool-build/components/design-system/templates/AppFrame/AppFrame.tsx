// Template · App frame: the skeleton every screen sits in. Skip link → header → main (the screen) → footer →
// the tab bar (screens) or nothing (forms render their own Action bar). The app's AppShell fills the slots.
import type { ReactNode } from 'react';
import s from './AppFrame.module.css';

export interface AppFrameProps {
  /** "Skip to content" */
  skipLabel: string;
  header: ReactNode;
  footer: ReactNode;
  /** The tab bar, on screens. */
  tabBar?: ReactNode;
  /** The route's screen number (data-screen), for tests and debugging. */
  screen?: string;
  children: ReactNode;
}

export function AppFrame({ skipLabel, header, footer, tabBar, screen, children }: AppFrameProps) {
  return (
    <>
      <a href="#main" className="skip-link">
        {skipLabel}
      </a>
      <div className={s.frame}>
        {header}
        <main id="main" className={s.main} data-screen={screen}>
          {children}
        </main>
        <div className={s.footer}>{footer}</div>
        {tabBar}
      </div>
    </>
  );
}
