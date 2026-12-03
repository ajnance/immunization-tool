import type { Meta, StoryObj } from '@storybook/nextjs-vite';
import { TextLink } from '@/components/design-system/atoms/TextLink';
import { Toast } from './Toast';

const meta = {
  title: 'Molecules/Toast',
  component: Toast,
  args: { children: '3 doses added, 1 custom vaccine', onDone: () => {}, duration: 600000 },
  parameters: { layout: 'fullscreen' },
  decorators: [
    (Story) => (
      <div style={{ height: 300 }}>
        <Story />
      </div>
    ),
  ],
} satisfies Meta<typeof Toast>;
export default meta;
type Story = StoryObj<typeof meta>;

export const Playground: Story = {};

/** With a link to what was saved. */
export const WithLink: Story = {
  args: {
    children: (
      <>
        Checkup appointment for Maya: Dec 10, 2026. <TextLink href="#">See schedule</TextLink>
      </>
    ),
  },
};
