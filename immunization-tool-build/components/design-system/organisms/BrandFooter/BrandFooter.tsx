// Organism · Brand footer: the HealthyChildren.org and AAP logos at the bottom of every screen.
// The logos are the one place color is allowed in this grayscale wireframe.
// Imported (not /brand/… paths) so the files resolve under any base path, e.g. Storybook on GitHub Pages.
import aapLogo from '@/public/brand/aap.png';
import hcLogo from '@/public/brand/healthychildren.svg';
import s from './BrandFooter.module.css';

export interface BrandFooterProps {
  hcAlt: string;
  aapAlt: string;
  /** Leave room for the tab bar fixed below it. (Room for an Action bar is added by the App frame automatically.) */
  clearance?: 'none' | 'tabBar';
}

export function BrandFooter({ hcAlt, aapAlt, clearance = 'none' }: BrandFooterProps) {
  return (
    <footer className={[s.footer, s[clearance]].join(' ')}>
      <div className={s.card}>
        {/* eslint-disable-next-line @next/next/no-img-element -- static brand art */}
        <img src={hcLogo.src} alt={hcAlt} className={s.hc} width={350} height={55} />
        {/* eslint-disable-next-line @next/next/no-img-element -- static brand art */}
        <img src={aapLogo.src} alt={aapAlt} className={s.aap} width={313} height={97} />
      </div>
    </footer>
  );
}
