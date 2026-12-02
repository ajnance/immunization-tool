import type { Meta, StoryObj } from '@storybook/nextjs-vite';
import { DoseCard, DoseCards } from './DoseCard';

const meta = {
  title: 'Organisms/Dose card',
  component: DoseCard,
  args: {
    vaccineName: 'Hepatitis B',
    vaccineHref: '#',
    chip: { state: 'dueNow', label: 'Due now' },
    detail: 'Dose 3 · 6–18 months',
    why: 'Hepatitis B, a virus that infects the liver and can cause lifelong liver disease.',
    action: { href: '#', label: 'Record this dose' },
  },
  decorators: [
    (Story) => (
      <div style={{ width: 343 }}>
        <Story />
      </div>
    ),
  ],
} satisfies Meta<typeof DoseCard>;
export default meta;
type Story = StoryObj<typeof meta>;

export const DueNow: Story = {};
export const Overdue: Story = {
  args: {
    vaccineName: 'Pneumococcal (PCV)',
    chip: { state: 'overdue', label: 'Overdue' },
    detail: 'Dose 4 · 12–15 months',
    why: 'Pneumococcal bacteria, which can cause ear infections, pneumonia, meningitis and blood infections.',
  },
};
export const NeedsInfo: Story = {
  args: {
    vaccineName: 'Measles, mumps and rubella (MMR)',
    chip: { state: 'needsInfo', label: 'Needs info' },
    detail: 'Dose 2 · 4–6 years',
    why: 'Measles, mumps and rubella.',
    action: { href: '#', label: 'Update this dose' },
  },
};
export const ComingNext: Story = {
  args: {
    vaccineName: 'Hepatitis A',
    chip: { state: 'upcoming', label: 'From May 2027' },
    detail: 'Dose 1 · 12–23 months',
    why: 'Hepatitis A, a virus that infects the liver.',
    action: undefined,
  },
};
export const InAList: Story = {
  render: (a) => (
    <DoseCards>
      <li>
        <DoseCard {...a} />
      </li>
      <li>
        <DoseCard {...a} vaccineName="Rotavirus" detail="Dose 3 · 6 months" why="Rotavirus, a common cause of severe diarrhea and vomiting in babies." />
      </li>
    </DoseCards>
  ),
};
