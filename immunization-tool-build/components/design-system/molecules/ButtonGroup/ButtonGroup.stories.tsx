import type { Meta, StoryObj } from '@storybook/nextjs-vite';
import { Button, ButtonLink } from '../../atoms/Button';
import { ButtonGroup } from './ButtonGroup';

const meta = {
  title: 'Molecules/Button group',
  component: ButtonGroup,
  args: { layout: 'equal' },
  argTypes: { layout: { control: 'inline-radio', options: ['equal', 'stack', 'wrap'] } },
  decorators: [
    (Story) => (
      <div style={{ width: 343 }}>
        <Story />
      </div>
    ),
  ],
  render: (a) => (
    <ButtonGroup {...a}>
      <ButtonLink href="#">Back</ButtonLink>
      <Button>Print</Button>
      <Button variant="primary">Download</Button>
    </ButtonGroup>
  ),
} satisfies Meta<typeof ButtonGroup>;
export default meta;
type Story = StoryObj<typeof meta>;

export const Equal: Story = {
  render: () => (
    <ButtonGroup>
      <ButtonLink href="#">Cancel</ButtonLink>
      <Button variant="primary">Save</Button>
    </ButtonGroup>
  ),
};
export const Stack: Story = { args: { layout: 'stack' } };
export const Wrap: Story = { args: { layout: 'wrap' } };
