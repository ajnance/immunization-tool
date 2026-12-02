import type { Meta, StoryObj } from '@storybook/nextjs-vite';
import { Button, ButtonLink } from '../../atoms/Button';
import { ButtonGroup } from '../../molecules/ButtonGroup';
import { ActionBar, ActionBarSummary } from './ActionBar';

const meta = {
  title: 'Organisms/Action bar',
  component: ActionBar,
  parameters: { layout: 'fullscreen' },
  decorators: [
    (Story) => (
      <div style={{ height: 220 }}>
        <Story />
      </div>
    ),
  ],
} satisfies Meta<typeof ActionBar>;
export default meta;
type Story = StoryObj<typeof meta>;

/** A form: Cancel · Save. */
export const CancelSave: Story = {
  render: () => (
    <ActionBar>
      <ButtonGroup>
        <ButtonLink href="#">Cancel</ButtonLink>
        <Button variant="primary" type="submit">
          Save
        </Button>
      </ButtonGroup>
    </ActionBar>
  ),
};
/** A step with a live summary: Add children. */
export const WithSummary: Story = {
  render: () => (
    <ActionBar>
      <ActionBarSummary>2 children selected</ActionBarSummary>
      <ButtonGroup>
        <Button variant="primary">Continue</Button>
      </ButtonGroup>
    </ActionBar>
  ),
};
/** Stacked: Agreement (Agree and continue, then Don't agree). */
export const Stacked: Story = {
  render: () => (
    <ActionBar>
      <ButtonGroup layout="stack">
        <Button variant="primary">Agree and continue</Button>
        <Button>Don’t agree</Button>
      </ButtonGroup>
    </ActionBar>
  ),
};
/** One action: Add to record's Cancel. */
export const Single: Story = {
  render: () => (
    <ActionBar>
      <ButtonGroup>
        <ButtonLink href="#">Cancel</ButtonLink>
      </ButtonGroup>
    </ActionBar>
  ),
};
