import type { Meta, StoryObj } from '@storybook/nextjs-vite';
import { useState } from 'react';
import { Button, ButtonLink } from '../../atoms/Button';
import { CountTile, CountTiles } from '../../molecules/CountTile';
import { Tabs } from '../../molecules/Tabs';
import { DoseCard, DoseCards } from '../../organisms/DoseCard';
import { ScheduleTimeline } from '../../organisms/Schedule';
import { sampleChild } from '../../sampleData';
import { PlusIcon } from '@/components/shell/icons';
import { AppFrame } from '../AppFrame';
import { footer, header, tabBar } from '../_parts';
import { PageHeader, ScreenTemplate, SectionHeader } from './ScreenTemplate';

const meta = { title: 'Templates/Screen', component: ScreenTemplate, parameters: { layout: 'fullscreen' } } satisfies Meta<typeof ScreenTemplate>;
export default meta;
type Story = StoryObj<typeof meta>;

/** A child's page: header with actions and tabs, then sections. */
export const ChildPage: Story = {
  render: function Render() {
    const [tab, setTab] = useState<'overview' | 'schedule'>('overview');
    const { child, schedule } = sampleChild('Maya');
    return (
      <AppFrame skipLabel="Skip to content" header={header({ switcher: true })} footer={footer(true)} tabBar={tabBar('schedule')}>
        <ScreenTemplate as="div">
          <PageHeader
            title="Maya"
            actions={
              <>
                <ButtonLink href="#" variant="primary" icon={PlusIcon}>
                  Add Record
                </ButtonLink>
                <ButtonLink href="#">Print</ButtonLink>
              </>
            }
          >
            <Tabs<'overview' | 'schedule'>
              label="Maya’s views"
              selected={tab}
              onSelect={setTab}
              items={[
                { value: 'overview', label: 'Overview', id: 't-o', panelId: 'p-o' },
                { value: 'schedule', label: 'Schedule', id: 't-s', panelId: 'p-s' },
              ]}
            />
          </PageHeader>
          {tab === 'overview' ? (
            <div role="tabpanel" id="p-o" aria-labelledby="t-o" style={{ display: 'grid', gap: 32 }}>
              <CountTiles>
                <CountTile label="Due now" value={schedule.counts.due} />
                <CountTile label="Overdue" value={schedule.counts.overdue} alert={schedule.counts.overdue > 0} />
                <CountTile label="Needs info" value={schedule.counts.needsInfo} />
              </CountTiles>
              <section>
                <h2>Due now</h2>
                <DoseCards>
                  <li>
                    <DoseCard
                      vaccineName="Hepatitis B"
                      vaccineHref="#"
                      chip={{ state: 'dueNow', label: 'Due now' }}
                      detail="Dose 3 · 6–18 months"
                      why="Hepatitis B, a virus that infects the liver and can cause lifelong liver disease."
                      action={{ href: '#', label: 'Record this dose' }}
                    />
                  </li>
                </DoseCards>
              </section>
            </div>
          ) : (
            <div role="tabpanel" id="p-s" aria-labelledby="t-s">
              <ScheduleTimeline schedule={schedule} childId={child.id} childName={child.name} />
            </div>
          )}
        </ScreenTemplate>
      </AppFrame>
    );
  },
};

/** A simple screen: a title and sections (Visit Prep, Settings). */
export const Simple: Story = {
  render: () => (
    <AppFrame skipLabel="Skip to content" header={header({ switcher: true })} footer={footer(true)} tabBar={tabBar('visitPrep')}>
      <ScreenTemplate>
        <PageHeader title="Visit Prep" actions={<ButtonLink href="#">Print</ButtonLink>} />
        <section>
          <h2>Due now</h2>
          <p>Sections are 32px apart.</p>
        </section>
        <section aria-labelledby="story-questions">
          <SectionHeader title="Questions and notes" titleId="story-questions" actions={<Button icon={PlusIcon}>Add a question</Button>} />
          <p>Each section has an h2. A SectionHeader puts its buttons under the h2 on a phone.</p>
        </section>
      </ScreenTemplate>
    </AppFrame>
  ),
};

/** A detail page: a back link, a title and an intro. */
export const Detail: Story = {
  render: () => (
    <AppFrame skipLabel="Skip to content" header={header({ switcher: true })} footer={footer(true)} tabBar={tabBar('vaccines')}>
      <ScreenTemplate as="article">
        <PageHeader
          back={
            <a href="#" style={{ minHeight: 44, display: 'inline-flex', alignItems: 'center' }}>
              ← Back
            </a>
          }
          title="Chickenpox (varicella)"
          intro="The AAP recommends the chickenpox (varicella) vaccine for every child from age 1."
        />
        <section>
          <h2>Who should receive the chickenpox vaccine and when?</h2>
          <p>All children from 1 year old, with a second dose at 4 to 6 years for full protection.</p>
        </section>
      </ScreenTemplate>
    </AppFrame>
  ),
};
