import type { Meta, StoryObj } from '@storybook/nextjs-vite';
import { ArrowUpRightIcon, BellIcon, DeviceIcon, PlusIcon, QuestionIcon, UserPlusIcon } from '@/components/shell/icons';
import { ListRowButton, ListRowLink, ListRows } from './ListRow';

const meta = {
  title: 'Molecules/List row',
  component: ListRowLink,
  args: { href: '#', title: 'Measles, mumps and rubella (MMR)', subtitle: 'MMR', variant: 'divided' },
  argTypes: { variant: { control: 'inline-radio', options: ['divided', 'boxed'] } },
  decorators: [
    (Story) => (
      <div style={{ width: 343 }}>
        <Story />
      </div>
    ),
  ],
} satisfies Meta<typeof ListRowLink>;
export default meta;
type Story = StoryObj<typeof meta>;

export const Playground: Story = {
  render: (args) => (
    <ListRows variant={args.variant}>
      <li>
        <ListRowLink {...args} />
      </li>
    </ListRows>
  ),
};

/** divided: a list of things to open (Vaccines, Guides). */
export const Divided: Story = {
  render: () => (
    <ListRows>
      <li>
        <ListRowLink href="#" title="Chickenpox (varicella)" subtitle="VAR" />
      </li>
      <li>
        <ListRowLink href="#" title="COVID-19" subtitle="COVID-19" />
      </li>
      <li>
        <ListRowLink href="#" title="Catching up on missed doses" />
      </li>
    </ListRows>
  ),
};

/** boxed: settings and actions, with an icon at each end. */
export const Boxed: Story = {
  render: () => (
    <ListRows variant="boxed">
      <li>
        <ListRowLink variant="boxed" href="#" icon={UserPlusIcon} endIcon={PlusIcon} title="Add a child" />
      </li>
      <li>
        <ListRowLink variant="boxed" href="#" icon={BellIcon} title="Notification settings" />
      </li>
      <li>
        <ListRowButton variant="boxed" icon={DeviceIcon} endIcon={PlusIcon} title="Add app to device" />
      </li>
      <li>
        <ListRowButton variant="boxed" icon={QuestionIcon} endIcon={ArrowUpRightIcon} title="Using this app / FAQ" />
      </li>
    </ListRows>
  ),
};
