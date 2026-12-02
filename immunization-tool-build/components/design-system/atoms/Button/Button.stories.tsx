import type { Meta, StoryObj } from '@storybook/nextjs-vite';
import type { CSSProperties } from 'react';
import { LogOutIcon, PlusIcon } from '@/components/shell/icons';
import { Button, ButtonLink, buttonShapes, buttonVariants } from './Button';

const icons = { none: undefined, PlusIcon, LogOutIcon };

const meta = {
  title: 'Atoms/Button',
  component: Button,
  args: { children: 'Save', variant: 'primary', shape: 'rounded', block: false, compact: false, disabled: false, iconPosition: 'end' },
  argTypes: {
    variant: { control: 'inline-radio', options: buttonVariants },
    shape: { control: 'inline-radio', options: buttonShapes },
    iconPosition: { control: 'inline-radio', options: ['start', 'end'] },
    icon: { control: 'select', options: Object.keys(icons), mapping: icons },
    children: { control: 'text' },
  },
} satisfies Meta<typeof Button>;
export default meta;
type Story = StoryObj<typeof meta>;

const row: CSSProperties = { display: 'flex', flexWrap: 'wrap', gap: 12, alignItems: 'center' };
const label: CSSProperties = { fontSize: 12, color: 'var(--color-text-muted)', margin: '16px 0 6px' };

export const Playground: Story = {};

/** Both variants, enabled and disabled. */
export const Variants: Story = {
  render: () => (
    <div>
      <p style={label}>variant: primary · secondary</p>
      <div style={row}>
        <Button variant="primary">Save</Button>
        <Button>Cancel</Button>
      </div>
      <p style={label}>disabled (while saving, or until something is chosen)</p>
      <div style={row}>
        <Button variant="primary" disabled>
          Save
        </Button>
        <Button disabled>Cancel</Button>
      </div>
    </div>
  ),
};

/** With an icon: tighter padding, never wraps. */
export const WithIcon: Story = {
  render: () => (
    <div>
      <p style={label}>icon at the end: &quot;add&quot; actions</p>
      <div style={row}>
        <Button variant="primary" icon={PlusIcon}>
          Add Record
        </Button>
        <Button icon={PlusIcon}>Appointment</Button>
        <Button icon={PlusIcon}>Add a question</Button>
      </div>
      <p style={label}>icon at the start: the icon names the action</p>
      <div style={row}>
        <Button variant="primary" shape="pill" icon={LogOutIcon} iconPosition="start">
          Log out
        </Button>
      </div>
    </div>
  ),
};

/** rounded (every button) and pill (account actions on Log in and Settings only). */
export const Shapes: Story = {
  render: () => (
    <div style={row}>
      <Button variant="primary">Save</Button>
      <Button variant="primary" shape="pill">
        Continue
      </Button>
    </div>
  ),
};

/** Compact: side by side in a narrow card (a vaccine page's "Maya's doses"). */
export const Compact: Story = {
  render: () => (
    <div style={{ ...row, width: 303, padding: 16, border: '2px solid var(--color-border-strong)', borderRadius: 8 }}>
      <ButtonLink href="#" icon={PlusIcon}>
        Add Record
      </ButtonLink>
      <Button compact>Add a question</Button>
    </div>
  ),
};

/** Full width: bottom action bars and single actions on phones. */
export const Block: Story = {
  render: () => (
    <div style={{ display: 'grid', gap: 8, width: 343 }}>
      <Button variant="primary" block>
        Finish
      </Button>
      <Button block>+ Add a child</Button>
    </div>
  ),
};

/** A pair in a bottom action bar: secondary first, primary last. */
export const ActionPair: Story = {
  render: () => (
    <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 8, width: 343 }}>
      <ButtonLink href="#">Cancel</ButtonLink>
      <Button variant="primary" type="submit">
        Save
      </Button>
    </div>
  ),
};

/** ButtonLink: navigation that looks like a button. Same options. */
export const AsLink: Story = {
  render: () => (
    <div style={row}>
      <ButtonLink href="#" variant="primary" icon={PlusIcon}>
        Add Record
      </ButtonLink>
      <ButtonLink href="#">Print</ButtonLink>
    </div>
  ),
};
