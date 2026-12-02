import type { Meta, StoryObj } from '@storybook/nextjs-vite';
import type { CSSProperties } from 'react';
import { Input, Select, TextArea } from './FormControl';

const meta = {
  title: 'Atoms/Form controls',
  component: Input,
  args: { appearance: 'default', placeholder: '', defaultValue: 'Maya', 'aria-label': 'Child’s first name', disabled: false },
  argTypes: { appearance: { control: 'inline-radio', options: ['default', 'filled'] } },
} satisfies Meta<typeof Input>;
export default meta;
type Story = StoryObj<typeof meta>;

const col: CSSProperties = { display: 'grid', gap: 8, width: 300 };
const label: CSSProperties = { fontSize: 12, color: 'var(--color-text-muted)', margin: '16px 0 0' };

export const Playground: Story = {};

/** Input: default, filled, invalid, disabled. */
export const InputStates: Story = {
  render: () => (
    <div style={col}>
      <p style={label}>default</p>
      <Input aria-label="Name" defaultValue="Maya" />
      <p style={label}>filled (Log in only)</p>
      <Input aria-label="Email" appearance="filled" type="email" defaultValue="parent@example.com" />
      <p style={label}>invalid (aria-invalid)</p>
      <Input aria-label="Year" aria-invalid defaultValue="20" inputMode="numeric" />
      <p style={label}>disabled</p>
      <Input aria-label="Name" disabled defaultValue="Maya" />
      <p style={label}>type=&quot;search&quot;</p>
      <Input aria-label="Search vaccines" type="search" defaultValue="MMR" />
    </div>
  ),
};

/** TextArea: md (default) and sm. */
export const TextAreaSizes: Story = {
  render: () => (
    <div style={col}>
      <p style={label}>size md: notes and questions</p>
      <TextArea aria-label="Reaction notes" />
      <p style={label}>size sm: editing a short item in place</p>
      <TextArea aria-label="Question" size="sm" defaultValue="Can she get the flu shot at the 6-month visit too?" />
      <p style={label}>invalid</p>
      <TextArea aria-label="Question" aria-invalid />
    </div>
  ),
};

/** Select: default and pill. */
export const SelectAppearances: Story = {
  render: () => (
    <div style={col}>
      <p style={label}>default</p>
      <Select aria-label="Month" defaultValue="">
        <option value="">Choose</option>
        <option>March</option>
      </Select>
      <p style={label}>invalid</p>
      <Select aria-label="Month" aria-invalid defaultValue="">
        <option value="">Choose</option>
      </Select>
      <p style={label}>pill (a setting chosen in place: Settings › Language)</p>
      <Select aria-label="Language" appearance="pill" defaultValue="en">
        <option value="en">English</option>
        <option value="es">Español</option>
      </Select>
    </div>
  ),
};
