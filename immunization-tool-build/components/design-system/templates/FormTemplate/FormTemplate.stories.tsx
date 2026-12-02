import type { Meta, StoryObj } from '@storybook/nextjs-vite';
import { useState } from 'react';
import { Button, ButtonLink } from '../../atoms/Button';
import { Chip, DoseChip } from '../../atoms/Chip';
import { FieldLabel } from '../../atoms/FieldText';
import { TextArea } from '../../atoms/FormControl';
import { ButtonGroup } from '../../molecules/ButtonGroup';
import { Choice, ChoiceGroup } from '../../molecules/Choice';
import { DateFields } from '../../molecules/DateFields';
import { FormField } from '../../molecules/FormField';
import { ActionBar, ActionBarSummary } from '../../organisms/ActionBar';
import { emptyDateInput } from '@/lib/dates';
import { AppFrame } from '../AppFrame';
import { footer, header } from '../_parts';
import { PageHeader } from '../ScreenTemplate';
import { FormTemplate } from './FormTemplate';

const meta = { title: 'Templates/Form', component: FormTemplate, parameters: { layout: 'fullscreen' } } satisfies Meta<typeof FormTemplate>;
export default meta;
type Story = StoryObj<typeof meta>;

/** Dose Edit: the child chip, a title, the main question, fields, and Cancel · Save. */
export const DoseEdit: Story = {
  render: function Render() {
    const [status, setStatus] = useState('received');
    const [date, setDate] = useState(emptyDateInput);
    return (
      <AppFrame skipLabel="Skip to content" header={header({ settings: false })} footer={footer(false)}>
        <FormTemplate as="form" noValidate onSubmit={(e) => e.preventDefault()}>
          <PageHeader
            eyebrow={
              <Chip as="p" tone="emphasis" size="md">
                Maya
              </Chip>
            }
            title="Hepatitis B · Dose 3"
          >
            <span style={{ display: 'flex', gap: 8, alignItems: 'center', color: 'var(--color-text-muted)' }}>
              6–18 months <DoseChip state="dueNow" label="Due now" />
            </span>
          </PageHeader>
          <ChoiceGroup legend="What happened with this dose?">
            {[
              ['received', 'Received'],
              ['postponed', 'Delayed (illness or other reason)'],
              ['notSure', 'Not sure'],
            ].map(([v, l]) => (
              <Choice key={v} type="radio" name="status" label={l} checked={status === v} onChange={() => setStatus(v)} />
            ))}
          </ChoiceGroup>
          <DateFields legend="Date given" monthYearOnly value={date} onChange={setDate} />
          <FormField>
            <FieldLabel htmlFor="note">Note for the doctor (optional)</FieldLabel>
            <TextArea id="note" />
          </FormField>
          <ActionBar>
            <ButtonGroup>
              <ButtonLink href="#">Cancel</ButtonLink>
              <Button variant="primary" type="submit">
                Save
              </Button>
            </ButtonGroup>
          </ActionBar>
        </FormTemplate>
      </AppFrame>
    );
  },
};

/** An onboarding step: progress, a title, an intro, and a summary in the Action bar. */
export const OnboardingStep: Story = {
  render: function Render() {
    const [picked, setPicked] = useState<string[]>(['Maya']);
    return (
      <AppFrame skipLabel="Skip to content" header={header({})} footer={footer(false)}>
        <FormTemplate>
          <PageHeader title="Who are you tracking vaccines for?" intro="Choose the children to add. You can add more later." />
          <ChoiceGroup legend="From your account" as="ul" hint="Check each child you want to track.">
            {[
              ['Maya', 'Born May 2026'],
              ['Ava', 'Born March 2025'],
            ].map(([n, born]) => (
              <li key={n}>
                <Choice
                  type="checkbox"
                  label={n}
                  description={born}
                  checked={picked.includes(n)}
                  onChange={(e) => setPicked(e.target.checked ? [...picked, n] : picked.filter((x) => x !== n))}
                />
              </li>
            ))}
          </ChoiceGroup>
          <ActionBar>
            <ActionBarSummary>{picked.length} children selected</ActionBarSummary>
            <ButtonGroup>
              <Button variant="primary">Continue</Button>
            </ButtonGroup>
          </ActionBar>
        </FormTemplate>
      </AppFrame>
    );
  },
};
