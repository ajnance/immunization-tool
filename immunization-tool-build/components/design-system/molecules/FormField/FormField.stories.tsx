import type { Meta, StoryObj } from '@storybook/nextjs-vite';
import { FieldHint, FieldLabel, FieldMessage } from '@/components/design-system/atoms/FieldText';
import { Input, TextArea } from '@/components/design-system/atoms/FormControl';
import { FormField } from './FormField';

const meta = { title: 'Molecules/Form field', component: FormField } satisfies Meta<typeof FormField>;
export default meta;
type Story = StoryObj<typeof meta>;

/** Label and control. */
export const Basic: Story = {
  render: () => (
    <div style={{ width: 343 }}>
      <FormField>
        <FieldLabel htmlFor="n">Child’s first name</FieldLabel>
        <Input id="n" defaultValue="Maya" />
      </FormField>
    </div>
  ),
};

/** Every part: label, control, hint. */
export const WithHint: Story = {
  render: () => (
    <div style={{ width: 343 }}>
      <FormField>
        <FieldLabel htmlFor="d">Dose notes (optional)</FieldLabel>
        <TextArea id="d" aria-describedby="d-hint" />
        <FieldHint id="d-hint">For example, a fractional dose or the brand.</FieldHint>
      </FormField>
    </div>
  ),
};

/** After a failed save. */
export const WithError: Story = {
  render: () => (
    <div style={{ width: 343 }}>
      <FormField>
        <FieldLabel htmlFor="v">Name as written</FieldLabel>
        <FieldHint id="v-hint">Copy it exactly as it appears on the record.</FieldHint>
        <Input id="v" aria-invalid aria-describedby="v-hint v-err" />
        <FieldMessage id="v-err">Enter the vaccine’s name.</FieldMessage>
      </FormField>
    </div>
  ),
};

/** Fields in a form are 16px apart (the form's own gap). */
export const InAForm: Story = {
  render: () => (
    <form style={{ width: 343, display: 'grid', gap: 16 }}>
      <FormField>
        <FieldLabel htmlFor="a">Name</FieldLabel>
        <Input id="a" />
      </FormField>
      <FormField>
        <FieldLabel htmlFor="b">Practice</FieldLabel>
        <Input id="b" />
      </FormField>
    </form>
  ),
};
