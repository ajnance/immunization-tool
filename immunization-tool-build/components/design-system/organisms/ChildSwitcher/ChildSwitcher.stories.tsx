import type { Meta, StoryObj } from '@storybook/nextjs-vite';
import { useState } from 'react';
import { ChildSwitcher } from './ChildSwitcher';

const five = ['Maya', 'Leo', 'Ava', 'Sofía', 'Noah'].map((name) => ({ id: name, name }));

const meta = {
  title: 'Organisms/Child switcher',
  component: ChildSwitcher,
  args: { kids: five, selectedId: 'Maya', onSelect: () => {}, label: 'Child', noneText: 'No children yet' },
} satisfies Meta<typeof ChildSwitcher>;
export default meta;
type Story = StoryObj<typeof meta>;

/** Five children. Tap one. */
export const FiveChildren: Story = {
  render: function Render(args) {
    const [id, setId] = useState('Maya');
    return <ChildSwitcher {...args} selectedId={id} onSelect={setId} />;
  },
};
/** One child: their name only, nothing to switch to. */
export const OneChild: Story = { args: { kids: five.slice(0, 1) } };
/** No children yet. */
export const NoChildren: Story = { args: { kids: [], selectedId: null } };
