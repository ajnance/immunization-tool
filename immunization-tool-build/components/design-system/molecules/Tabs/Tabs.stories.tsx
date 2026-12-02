import type { Meta, StoryObj } from '@storybook/nextjs-vite';
import { useState } from 'react';
import { Tabs } from './Tabs';

const meta = { title: 'Molecules/Tabs', component: Tabs } satisfies Meta<typeof Tabs>;
export default meta;
type Story = StoryObj<typeof meta>;

/** Two views of one screen. Try the arrow keys. */
export const TwoTabs: Story = {
  args: { label: 'Maya’s views', items: [], selected: '', onSelect: () => {} },
  render: function Render() {
    const [v, setV] = useState<'overview' | 'schedule'>('overview');
    return (
      <div style={{ width: 343 }}>
        <Tabs<'overview' | 'schedule'>
          label="Maya’s views"
          items={[
            { value: 'overview', label: 'Overview', id: 't-o', panelId: 'p-o' },
            { value: 'schedule', label: 'Schedule', id: 't-s', panelId: 'p-s' },
          ]}
          selected={v}
          onSelect={setV}
        />
        <div role="tabpanel" id={v === 'overview' ? 'p-o' : 'p-s'} aria-labelledby={v === 'overview' ? 't-o' : 't-s'} style={{ padding: '16px 0' }}>
          {v === 'overview' ? 'Overview panel' : 'Schedule panel'}
        </div>
      </div>
    );
  },
};
