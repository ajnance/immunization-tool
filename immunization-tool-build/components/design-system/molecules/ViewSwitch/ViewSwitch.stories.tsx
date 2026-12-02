import type { Meta, StoryObj } from '@storybook/nextjs-vite';
import { useState } from 'react';
import { ListIcon, TimelineIcon } from '@/components/shell/icons';
import { ViewSwitch } from './ViewSwitch';

const meta = { title: 'Molecules/View switch', component: ViewSwitch } satisfies Meta<typeof ViewSwitch>;
export default meta;
type Story = StoryObj<typeof meta>;

/** Timeline / List on a child's Schedule. */
export const TimelineList: Story = {
  args: { label: 'View', options: [], value: '', onChange: () => {} },
  render: function Render() {
    const [v, setV] = useState<'timeline' | 'list'>('timeline');
    return (
      <ViewSwitch<'timeline' | 'list'>
        label="View"
        value={v}
        onChange={setV}
        options={[
          { value: 'timeline', label: 'Timeline', icon: TimelineIcon },
          { value: 'list', label: 'List', icon: ListIcon },
        ]}
      />
    );
  },
};
