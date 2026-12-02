import type { Meta, StoryObj } from '@storybook/nextjs-vite';
import { useState } from 'react';
import { FieldMessage } from '@/components/design-system/atoms/FieldText';
import { emptyDateInput } from '@/lib/dates';
import { DateFields } from './DateFields';

const meta = {
  title: 'Molecules/Date fields',
  component: DateFields,
  args: { legend: 'Date given', value: emptyDateInput, onChange: () => {}, monthYearOnly: false, dayOptional: false, invalid: false },
} satisfies Meta<typeof DateFields>;
export default meta;
type Story = StoryObj<typeof meta>;

function Stateful(props: Partial<Parameters<typeof DateFields>[0]> & { legend: string }) {
  const [value, setValue] = useState(props.value ?? emptyDateInput);
  return (
    <div style={{ width: 343 }}>
      <DateFields {...props} value={value} onChange={setValue} />
    </div>
  );
}

/** Month and year only: dates given, birth month and year. */
export const MonthYear: Story = { render: () => <Stateful legend="Date given" monthYearOnly value={{ month: '3', day: '', year: '2026' }} /> };

/** Full date: an appointment. */
export const FullDate: Story = { render: () => <Stateful legend="Appointment date" /> };

/** Day optional: a custom vaccine's date, when the record may not have a day. */
export const DayOptional: Story = { render: () => <Stateful legend="Date given" dayOptional /> };

/** Invalid, with the message. Switch Language to Español to see Día · Mes · Año. */
export const Invalid: Story = {
  render: () => (
    <div style={{ width: 343, display: 'grid', gap: 4 }}>
      <Stateful legend="Date given" monthYearOnly invalid describedBy="date-err" />
      <FieldMessage id="date-err">Enter the month and year.</FieldMessage>
    </div>
  ),
};
