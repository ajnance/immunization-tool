// Storybook only: the shell parts every template story needs, built from the real organisms.
import { CalendarIcon, ClipboardIcon, HomeIcon, SyringeIcon } from '@/components/shell/icons';
import { AppHeader } from '../organisms/AppHeader';
import { BrandFooter } from '../organisms/BrandFooter';
import { ChildSwitcher } from '../organisms/ChildSwitcher';
import { TabBar } from '../organisms/TabBar';

const kids = ['Maya', 'Leo', 'Ava', 'Sofía', 'Noah'].map((name) => ({ id: name, name }));

export const header = (opts: { switcher?: boolean; settings?: boolean } = {}) => (
  <AppHeader
    productName="Immunization Tool"
    logoAlt="HealthyChildren.org"
    switcher={opts.switcher ? <ChildSwitcher kids={kids} selectedId="Maya" onSelect={() => {}} label="Child" noneText="No children yet" /> : undefined}
    settings={opts.settings === false ? undefined : { label: 'Settings', active: false }}
  />
);
export const footer = (tabs: boolean) => (
  <BrandFooter hcAlt="HealthyChildren.org" aapAlt="American Academy of Pediatrics" clearance={tabs ? 'tabBar' : 'none'} />
);
export const tabBar = (active: string) => (
  <TabBar
    label="Main"
    active={active}
    items={[
      { id: 'home', label: 'Home', href: '#', icon: HomeIcon },
      { id: 'schedule', label: 'Schedule', href: '#', icon: CalendarIcon },
      { id: 'visitPrep', label: 'Visit Prep', href: '#', icon: ClipboardIcon },
      { id: 'vaccines', label: 'Vaccines & Guides', href: '#', icon: SyringeIcon },
    ]}
  />
);
