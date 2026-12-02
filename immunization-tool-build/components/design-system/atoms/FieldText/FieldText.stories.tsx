import type { Meta, StoryObj } from '@storybook/nextjs-vite';
import type { CSSProperties } from 'react';
import { Input } from '../FormControl';
import { FieldHint, FieldLabel, FieldMessage, FormError } from './FieldText';

const meta = {
  title: 'Atoms/Field text',
  component: FieldMessage,
  args: { tone: 'error', children: 'Enter the month and year.' },
  argTypes: { tone: { control: 'inline-radio', options: ['error', 'warning'] } },
} satisfies Meta<typeof FieldMessage>;
export default meta;
type Story = StoryObj<typeof meta>;

const col: CSSProperties = { display: 'grid', gap: 6, width: 320 };

export const Playground: Story = {};

/** A field with every part: label, hint, control, message. */
export const Anatomy: Story = {
  render: () => (
    <div style={col}>
      <FieldLabel htmlFor="name">Name as written</FieldLabel>
      <FieldHint id="name-hint">Copy it exactly as it appears on the record.</FieldHint>
      <Input id="name" aria-describedby="name-hint name-err" aria-invalid />
      <FieldMessage id="name-err">Enter the vaccine’s name.</FieldMessage>
    </div>
  ),
};

/** FieldLabel sizes. */
export const LabelSizes: Story = {
  render: () => (
    <div style={col}>
      <FieldLabel htmlFor="a">Child’s first name</FieldLabel>
      <Input id="a" />
      <span style={{ fontWeight: 700, marginTop: 12 }}>Date given</span>
      <FieldLabel htmlFor="b" size="sm">
        Year
      </FieldLabel>
      <Input id="b" inputMode="numeric" style={{ width: 120 }} />
    </div>
  ),
};

/** FieldMessage tones. */
export const MessageTones: Story = {
  render: () => (
    <div style={col}>
      <FieldMessage tone="error">This date is in the future.</FieldMessage>
      <FieldMessage tone="warning">This dose looks early for her age. Check the date on the record.</FieldMessage>
    </div>
  ),
};

/** FormError: a problem with the whole form. */
export const FormErrorBox: Story = {
  render: () => (
    <div style={{ width: 320 }}>
      <FormError>Something went wrong and your changes weren’t saved. Try again.</FormError>
    </div>
  ),
};
