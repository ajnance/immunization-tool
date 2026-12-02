import type { Meta, StoryObj } from '@storybook/nextjs-vite';
import { useState } from 'react';
import { sampleChild } from '../../sampleData';
import { ScheduleList, ScheduleTimeline, ScheduleView } from './ScheduleView';

const meta = { title: 'Organisms/Schedule', component: ScheduleView } satisfies Meta<typeof ScheduleView>;
export default meta;
type Story = StoryObj<typeof meta>;

const props = (name: string) => {
  const { child, schedule } = sampleChild(name);
  return { schedule, childId: child.id, childName: child.name };
};

/** With the Timeline / List switch, as on a child's Schedule tab (Maya, doses due now). */
export const WithSwitch: Story = {
  args: props('Maya'),
  render: function Render(a) {
    // In the app the view is kept in the URL (?view=list); here it's local state.
    const [view, setView] = useState<'timeline' | 'list'>('timeline');
    return <ScheduleView {...a} view={view} onViewChange={setView} />;
  },
};

/** Timeline: Maya, 6-month doses due now. */
export const TimelineDueNow: Story = { args: props('Maya'), render: (a) => <ScheduleTimeline {...a} /> };
/** Timeline: Ava, past due. */
export const TimelinePastDue: Story = { args: props('Ava'), render: (a) => <ScheduleTimeline {...a} /> };
/** Timeline: Noah (9), DTaP catch-up given as Tdap or Td. */
export const TimelineOlderCatchUp: Story = { args: props('Noah'), render: (a) => <ScheduleTimeline {...a} /> };
/** List: Maya. */
export const ListDueNow: Story = { args: props('Maya'), render: (a) => <ScheduleList {...a} /> };
/** List: Sofía, records from abroad, past the age limit and Needs info. */
export const ListOutsideUs: Story = { args: props('Sofía'), render: (a) => <ScheduleList {...a} /> };
/** List: Leo, nothing entered. */
export const ListNoHistory: Story = { args: props('Leo'), render: (a) => <ScheduleList {...a} /> };
