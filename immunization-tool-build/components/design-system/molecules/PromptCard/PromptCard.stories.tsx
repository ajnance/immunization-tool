import type { Meta, StoryObj } from '@storybook/nextjs-vite';
import { ClipboardIcon } from '@/components/shell/icons';
import { GuideCard, StartCard } from './PromptCard';

const meta = {
  title: 'Molecules/Prompt cards',
  component: GuideCard,
  args: {
    title: 'School and childcare',
    body: 'Vaccines help protect Leo and other kids at school and childcare. Learn which vaccines matter and why.',
    href: '#',
    linkLabel: 'Go to Guide',
    closeLabel: 'Close the School and childcare guide',
    onClose: () => {},
  },
  decorators: [
    (Story) => (
      <div style={{ width: 343 }}>
        <Story />
      </div>
    ),
  ],
} satisfies Meta<typeof GuideCard>;
export default meta;
type Story = StoryObj<typeof meta>;

/** GuideCard: a suggested guide. */
export const Guide: Story = {};

/** StartCard: a getting-started step. */
export const Start: Story = {
  render: () => (
    <StartCard
      href="#"
      icon={ClipboardIcon}
      title="Add past vaccines"
      body="Earlier doses show “Not entered” until you add them. Add what you know, or scan a record."
    />
  ),
};

/** Both, as they appear together on Overview. */
export const Together: Story = {
  render: (args) => (
    <div style={{ display: 'grid', gap: 12 }}>
      <StartCard
        href="#"
        icon={ClipboardIcon}
        title="Add past vaccines"
        body="Earlier doses show “Not entered” until you add them. Add what you know, or scan a record."
      />
      <GuideCard {...args} />
    </div>
  ),
};
