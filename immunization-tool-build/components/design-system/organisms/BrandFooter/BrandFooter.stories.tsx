import type { Meta, StoryObj } from '@storybook/nextjs-vite';
import { BrandFooter } from './BrandFooter';

const meta = {
  title: 'Organisms/Brand footer',
  component: BrandFooter,
  args: { hcAlt: 'HealthyChildren.org', aapAlt: 'American Academy of Pediatrics', clearance: 'none' },
  argTypes: { clearance: { control: 'inline-radio', options: ['none', 'tabBar'] } },
  parameters: { layout: 'fullscreen' },
} satisfies Meta<typeof BrandFooter>;
export default meta;
type Story = StoryObj<typeof meta>;

export const Default: Story = {};
