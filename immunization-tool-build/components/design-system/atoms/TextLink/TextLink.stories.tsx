import type { Meta, StoryObj } from '@storybook/nextjs-vite';
import type { CSSProperties } from 'react';
import { LinkButton, TextLink } from './TextLink';

const meta = {
  title: 'Atoms/Text link',
  component: TextLink,
  args: { href: '#', children: 'Record this dose', standalone: true, strong: true },
} satisfies Meta<typeof TextLink>;
export default meta;
type Story = StoryObj<typeof meta>;

const label: CSSProperties = { fontSize: 12, color: 'var(--color-text-muted)', margin: '16px 0 4px' };
const outline: CSSProperties = { outline: '1px dashed var(--gray-400)' };

export const Playground: Story = {};

/** Inline, inside a sentence: no extra height. */
export const Inline: Story = {
  render: () => (
    <p style={{ maxWidth: 320 }}>
      If your child got one shot that covered several vaccines, log each one. <TextLink href="#">About combination vaccines</TextLink>
    </p>
  ),
};

/** Standalone: a 44px-tall target (dashed outline shows the target). */
export const Standalone: Story = {
  render: () => (
    <div>
      <p style={label}>standalone + strong: the main link in its spot</p>
      <div style={{ display: 'grid', gap: 4, justifyItems: 'start' }}>
        <TextLink href="#" standalone strong style={outline}>
          Record this dose
        </TextLink>
        <TextLink href="#" standalone strong style={outline}>
          ← Back
        </TextLink>
      </div>
      <p style={label}>standalone, regular weight: a link among other text in a row</p>
      <TextLink href="#" standalone style={outline}>
        Past questions
      </TextLink>
    </div>
  ),
};

/** LinkButton: a small action that looks like a link. */
export const LinkButtons: Story = {
  render: () => (
    <div style={{ display: 'flex', gap: 16, alignItems: 'center' }}>
      <LinkButton>Edit</LinkButton>
      <LinkButton>Add answer</LinkButton>
      <LinkButton>Delete entry</LinkButton>
      <LinkButton disabled>Remove</LinkButton>
    </div>
  ),
};
