import type { Meta, StoryObj } from '@storybook/nextjs-vite';
import { TextLink } from '@/components/design-system/atoms/TextLink';
import { Notice } from './Notice';

const meta = {
  title: 'Molecules/Notice',
  component: Notice,
  args: {
    children: 'It’s flu season. A flu vaccine is recommended every year for everyone 6 months and older.',
    closeLabel: 'Close notice',
    onClose: () => {},
  },
  decorators: [
    (Story) => (
      <div style={{ width: 343 }}>
        <Story />
      </div>
    ),
  ],
} satisfies Meta<typeof Notice>;
export default meta;
type Story = StoryObj<typeof meta>;

export const Playground: Story = {};

/** With a link at the end. */
export const WithLink: Story = {
  args: {
    children: (
      <>
        The AAP updated its vaccine schedule on Sep 2, 2026. <TextLink href="#">See what changed</TextLink>
      </>
    ),
  },
};

/** Without a close: stays until the condition ends. */
export const NotClosable: Story = { args: { onClose: undefined } };
