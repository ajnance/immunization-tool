import type { Meta, StoryObj } from '@storybook/nextjs-vite';
import { ChildSwitcher } from '../ChildSwitcher';
import { AppHeader } from './AppHeader';

const kids = [
  { id: 'm', name: 'Maya' },
  { id: 'l', name: 'Leo' },
  { id: 'a', name: 'Ava' },
];
const switcher = <ChildSwitcher kids={kids} selectedId="m" onSelect={() => {}} label="Child" noneText="No children yet" />;

const meta = {
  title: 'Organisms/App header',
  component: AppHeader,
  args: { productName: 'Immunization Tool', logoAlt: 'HealthyChildren.org', settings: { label: 'Settings', active: false } },
  parameters: { layout: 'fullscreen' },
} satisfies Meta<typeof AppHeader>;
export default meta;
type Story = StoryObj<typeof meta>;

/** A tab screen: brand, Settings, and the child switcher. */
export const WithSwitcher: Story = { args: { switcher } };
/** A form or a screen without a switcher (Home, Settings). */
export const WithoutSwitcher: Story = {};
/** On Settings: the gear shows as current. */
export const OnSettings: Story = { args: { settings: { label: 'Settings', active: true } } };
/** Signed out (Log in): brand only. */
export const SignedOut: Story = { args: { settings: undefined } };
