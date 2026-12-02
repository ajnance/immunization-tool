import type { Meta, StoryObj } from '@storybook/nextjs-vite';
import { useState } from 'react';
import { Chip, DoseChip } from '@/components/design-system/atoms/Chip';
import { Choice, ChoiceGroup, choiceShapes, UnavailableChoice } from './Choice';

const meta = {
  title: 'Molecules/Choice',
  component: Choice,
  args: { type: 'radio', shape: 'card', label: 'Received', description: '', emphasis: false, disabled: false, defaultChecked: true, name: 'playground' },
  argTypes: {
    type: { control: 'inline-radio', options: ['radio', 'checkbox'] },
    shape: { control: 'inline-radio', options: choiceShapes },
    label: { control: 'text' },
    description: { control: 'text' },
  },
} satisfies Meta<typeof Choice>;
export default meta;
type Story = StoryObj<typeof meta>;

export const Playground: Story = {
  render: (args) => (
    <div style={{ width: 343 }}>
      <Choice {...args} description={args.description || undefined} />
    </div>
  ),
};

/** card: full-width rows. One line, or a label and a description. */
export const Cards: Story = {
  render: function Render() {
    const [v, setV] = useState('received');
    const [kids, setKids] = useState<string[]>(['maya']);
    return (
      <div style={{ display: 'grid', gap: 24, width: 343 }}>
        <ChoiceGroup legend="What happened with this dose?">
          {[
            ['received', 'Received'],
            ['postponed', 'Delayed (illness or other reason)'],
            ['notSure', 'Not sure'],
          ].map(([value, label]) => (
            <Choice key={value} type="radio" name="status" label={label} checked={v === value} onChange={() => setV(value)} />
          ))}
        </ChoiceGroup>
        <ChoiceGroup legend="From your account" as="ul" hint="Check each child you want to track.">
          {[
            ['maya', 'Maya', 'Born May 2026'],
            ['ava', 'Ava', 'Born March 2025'],
          ].map(([value, label, born]) => (
            <li key={value}>
              <Choice
                type="checkbox"
                label={label}
                description={born}
                checked={kids.includes(value)}
                onChange={(e) => setKids(e.target.checked ? [...kids, value] : kids.filter((k) => k !== value))}
              />
            </li>
          ))}
          <li>
            <UnavailableChoice label="Sofía" description="Born October 2014" end={<Chip>Already added</Chip>} />
          </li>
        </ChoiceGroup>
      </div>
    );
  },
};

/** pill: short answers side by side. */
export const Pills: Story = {
  render: function Render() {
    const [v, setV] = useState('no');
    return (
      <ChoiceGroup legend="Has Maya lived outside the US?" layout="wrap">
        {['yes', 'no', 'notSure'].map((value) => (
          <Choice
            key={value}
            type="radio"
            shape="pill"
            name="abroad"
            label={{ yes: 'Yes', no: 'No', notSure: 'Not sure' }[value]}
            checked={v === value}
            onChange={() => setV(value)}
          />
        ))}
      </ChoiceGroup>
    );
  },
};

/** plain: no border, inside a panel or a list that already has one. */
export const Plain: Story = {
  render: function Render() {
    const [v, setV] = useState('3');
    return (
      <div style={{ width: 343, display: 'grid', gap: 16 }}>
        <ChoiceGroup legend="Which dose?">
          {['1', '2', '3'].map((n) => (
            <Choice
              key={n}
              type="radio"
              shape="plain"
              name="dose"
              label={`Dose ${n}`}
              checked={v === n}
              onChange={() => setV(n)}
              end={<DoseChip state={n === '3' ? 'dueNow' : 'received'} label={n === '3' ? 'Due now' : 'Given'} />}
            />
          ))}
        </ChoiceGroup>
        <div style={{ padding: 12, background: 'var(--color-surface)', borderRadius: 8 }}>
          <Choice type="checkbox" shape="plain" label="Also apply to the doses left in this series" />
        </div>
      </div>
    );
  },
};

/** emphasis: a required agreement, set apart. Unchecked, checked and invalid. */
export const Emphasis: Story = {
  render: () => (
    <div style={{ width: 343, display: 'grid', gap: 8 }}>
      <Choice
        type="checkbox"
        emphasis
        label="I agree to receive reminder emails"
        description="We'll only email you about vaccine reminders for the children you chose."
      />
      <Choice
        type="checkbox"
        emphasis
        defaultChecked
        label="I agree to receive reminder emails"
        description="We'll only email you about vaccine reminders for the children you chose."
      />
    </div>
  ),
};

/** A group with an error. */
export const GroupWithError: Story = {
  render: () => (
    <ChoiceGroup legend="Which children?" layout="wrap" error="Choose at least one child." errorId="kids-err">
      {['All children', 'Maya', 'Leo'].map((n) => (
        <Choice key={n} type="checkbox" shape="pill" label={n} aria-describedby="kids-err" />
      ))}
    </ChoiceGroup>
  ),
};
