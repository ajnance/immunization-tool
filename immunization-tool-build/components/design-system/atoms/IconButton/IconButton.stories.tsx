import type { Meta, StoryObj } from '@storybook/nextjs-vite';
import { XIcon } from '@/components/shell/icons';
import { IconButton } from './IconButton';

const meta = {
  title: 'Atoms/Icon button',
  component: IconButton,
  args: { icon: XIcon, 'aria-label': 'Close notice', tone: 'default', shape: 'rounded' },
  argTypes: {
    icon: { control: false },
    tone: { control: 'inline-radio', options: ['default', 'inverse'] },
    shape: { control: 'inline-radio', options: ['rounded', 'circle'] },
  },
} satisfies Meta<typeof IconButton>;
export default meta;
type Story = StoryObj<typeof meta>;

export const Playground: Story = {};

/** Every tone and shape. */
export const AllOptions: Story = {
  render: () => (
    <div style={{ display: 'flex', gap: 16, alignItems: 'center' }}>
      <IconButton icon={XIcon} aria-label="Close notice" />
      <IconButton icon={XIcon} shape="circle" aria-label="Close the guide" />
      <span style={{ background: 'var(--gray-900)', borderRadius: 8, padding: 4 }}>
        <IconButton icon={XIcon} tone="inverse" aria-label="Close" />
      </span>
    </div>
  ),
};
