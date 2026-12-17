import type { Meta, StoryObj } from '@storybook/nextjs-vite';
import { ChildStatusCard } from './ChildStatusCard';

const meta = {
  title: 'Organisms/Child status card',
  component: ChildStatusCard,
  args: {
    name: 'Maya',
    href: '#',
    status: 'dueSoon',
    next: [
      { key: '1', vaccine: 'HepB', window: '6–18 months' },
      { key: '2', vaccine: 'RV', window: '6 months' },
      { key: '3', vaccine: 'DTaP', window: '6 months' },
    ],
    moreLabel: '+3 more',
    nothingDueLabel: 'Nothing due right now',
  },
  argTypes: { status: { control: 'inline-radio', options: ['onTrack', 'dueSoon', 'overdue'] } },
  decorators: [
    (Story) => (
      <div style={{ width: 343 }}>
        <Story />
      </div>
    ),
  ],
} satisfies Meta<typeof ChildStatusCard>;
export default meta;
type Story = StoryObj<typeof meta>;

export const DueSoon: Story = {};
export const Overdue: Story = {
  args: {
    name: 'Ava',
    status: 'overdue',
    moreLabel: undefined,
    next: [
      { key: '1', vaccine: 'DTaP', window: '15–18 months' },
      { key: '2', vaccine: 'Hib', window: '12–15 months' },
      { key: '3', vaccine: 'PCV', window: '12–15 months' },
    ],
  },
};
/** Several missed doses of one vaccine: each line has its dose number. */
export const RepeatedVaccine: Story = {
  args: {
    name: 'Ava',
    status: 'overdue',
    moreLabel: '+2 more',
    next: [
      { key: '1', vaccine: 'DTaP · Dose 2', window: '4 months' },
      { key: '2', vaccine: 'DTaP · Dose 3', window: '6 months' },
      { key: '3', vaccine: 'DTaP · Dose 4', window: '15–18 months' },
    ],
  },
};
/** 7 or older and behind on DTaP: the catch-up dose is Tdap or Td. */
export const OlderCatchUp: Story = {
  args: {
    name: 'Noah',
    status: 'overdue',
    moreLabel: undefined,
    next: [{ key: '1', vaccine: 'Tdap or Td', window: 'Catch-up from 7 years' }],
  },
};
export const OnTrack: Story = {
  args: {
    status: 'onTrack',
    moreLabel: '+2 more',
    next: [
      { key: '1', vaccine: 'Hib', window: '12–15 months' },
      { key: '2', vaccine: 'PCV', window: '12–15 months' },
      { key: '3', vaccine: 'MMR', window: '12–15 months' },
    ],
  },
};
export const WithNeedsInfo: Story = {
  args: {
    name: 'Sofía',
    moreLabel: undefined,
    next: [
      { key: '1', vaccine: 'Tdap', window: '11–12 years' },
      { key: '2', vaccine: 'HPV', window: '6–12 months after dose 1' },
      { key: '3', vaccine: 'MenACWY', window: '11–12 years' },
    ],
    needsInfoLabel: '1 needs info',
  },
};
export const NothingDue: Story = { args: { status: 'onTrack', next: [], moreLabel: undefined } };
export const Loading: Story = { args: { status: undefined } };

/** On Home: cards sorted by status (Overdue, then Due soon, then On track); children with the same status keep the account's order. */
export const OrderOnHome: Story = {
  render: (args) => (
    <ul style={{ display: 'flex', flexDirection: 'column', gap: 12, margin: 0, padding: 0, listStyle: 'none' }}>
      <li>
        <ChildStatusCard {...args} {...Overdue.args} />
      </li>
      <li>
        <ChildStatusCard {...args} {...DueSoon.args} />
      </li>
      <li>
        <ChildStatusCard {...args} {...OnTrack.args} name="Leo" />
      </li>
    </ul>
  ),
};
