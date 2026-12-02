import type { Meta, StoryObj } from '@storybook/nextjs-vite';
import { CountTile, CountTiles } from './CountTile';

const meta = {
  title: 'Molecules/Count tiles',
  component: CountTile,
  args: { label: 'Overdue', value: 3, alert: true },
} satisfies Meta<typeof CountTile>;
export default meta;
type Story = StoryObj<typeof meta>;

export const Playground: Story = {
  render: (args) => (
    <CountTiles>
      <CountTile {...args} />
    </CountTiles>
  ),
};

/** Nothing late. */
export const Calm: Story = {
  render: () => (
    <div style={{ width: 343 }}>
      <CountTiles>
        <CountTile label="Due now" value={6} />
        <CountTile label="Overdue" value={0} />
        <CountTile label="Needs info" value={0} />
      </CountTiles>
    </div>
  ),
};

/** Something overdue: that tile is set apart. */
export const WithAlert: Story = {
  render: () => (
    <div style={{ width: 343 }}>
      <CountTiles>
        <CountTile label="Due now" value={1} />
        <CountTile label="Overdue" value={3} alert />
        <CountTile label="Needs info" value={0} />
      </CountTiles>
    </div>
  ),
};
