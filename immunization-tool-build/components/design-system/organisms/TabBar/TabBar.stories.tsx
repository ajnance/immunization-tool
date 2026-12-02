import type { Meta, StoryObj } from '@storybook/nextjs-vite';
import { CalendarIcon, ClipboardIcon, HomeIcon, SyringeIcon } from '@/components/shell/icons';
import { TabBar } from './TabBar';

const items = [
  { id: 'home', label: 'Home', href: '#', icon: HomeIcon },
  { id: 'schedule', label: 'Schedule', href: '#', icon: CalendarIcon },
  { id: 'visitPrep', label: 'Visit Prep', href: '#', icon: ClipboardIcon },
  { id: 'vaccines', label: 'Vaccines & Guides', href: '#', icon: SyringeIcon },
];

const meta = {
  title: 'Organisms/Tab bar',
  component: TabBar,
  args: { label: 'Main', items, active: 'home' },
  argTypes: { active: { control: 'inline-radio', options: ['home', 'schedule', 'visitPrep', 'vaccines', null] } },
  parameters: { layout: 'fullscreen' },
  decorators: [
    (Story) => (
      <div style={{ height: 160 }}>
        <Story />
      </div>
    ),
  ],
} satisfies Meta<typeof TabBar>;
export default meta;
type Story = StoryObj<typeof meta>;

export const OnHome: Story = {};
export const OnVaccines: Story = { args: { active: 'vaccines' } };
/** On Settings (in the header), no tab is current. */
export const NoneCurrent: Story = { args: { active: null } };
