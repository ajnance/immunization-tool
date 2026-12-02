import type { Meta, StoryObj } from '@storybook/nextjs-vite';
import { Button } from '../../atoms/Button';
import { FieldLabel } from '../../atoms/FieldText';
import { Input } from '../../atoms/FormControl';
import { LinkButton } from '../../atoms/TextLink';
import { FormField } from '../../molecules/FormField';
import { AppFrame } from '../AppFrame';
import { footer, header } from '../_parts';
import { AuthTemplate } from './AuthTemplate';

const meta = { title: 'Templates/Auth', component: AuthTemplate, parameters: { layout: 'fullscreen' } } satisfies Meta<typeof AuthTemplate>;
export default meta;
type Story = StoryObj<typeof meta>;

/** Log in. */
export const LogIn: Story = {
  render: () => (
    <div style={{ background: 'var(--gray-200)' }}>
      <AppFrame skipLabel="Skip to content" header={header({ settings: false })} footer={footer(false)}>
        <AuthTemplate noValidate onSubmit={(e) => e.preventDefault()}>
          <h1>Log in</h1>
          <FormField>
            <FieldLabel htmlFor="email">Email</FieldLabel>
            <Input id="email" type="email" appearance="filled" />
          </FormField>
          <Button type="submit" variant="primary" shape="pill">
            Continue
          </Button>
          <p style={{ textAlign: 'center', margin: 0 }}>
            Don’t have an account? <LinkButton>Register here.</LinkButton>
          </p>
        </AuthTemplate>
      </AppFrame>
    </div>
  ),
};
