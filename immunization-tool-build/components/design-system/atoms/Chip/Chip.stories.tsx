import type { Meta, StoryObj } from '@storybook/nextjs-vite';
import { useTranslations } from 'next-intl';
import type { CSSProperties } from 'react';
import { AlertIcon, CalendarIcon, CheckIcon, ClockIcon, DashIcon, PauseIcon, QuestionIcon } from '@/components/shell/icons';
import { Chip, chipSizes, chipTones, type ChipTone } from './Chip';
import { ChildStatusChip, childStatusSpec, type ChildStatus } from './ChildStatusChip';
import { DoseChip, doseChipSpec, type DoseChipState } from './DoseChip';

const icons = { none: undefined, CheckIcon, ClockIcon, AlertIcon, QuestionIcon, CalendarIcon, PauseIcon, DashIcon };

const meta = {
  title: 'Atoms/Chip',
  component: Chip,
  args: { tone: 'due', size: 'sm', children: 'Due now', wrap: false },
  argTypes: {
    tone: { control: 'select', options: chipTones },
    size: { control: 'inline-radio', options: chipSizes },
    icon: { control: 'select', options: Object.keys(icons), mapping: icons },
    children: { control: 'text' },
  },
} satisfies Meta<typeof Chip>;
export default meta;
type Story = StoryObj<typeof meta>;

const row: CSSProperties = { display: 'flex', flexWrap: 'wrap', gap: 12, alignItems: 'center' };
const th: CSSProperties = { textAlign: 'left', padding: '6px 12px 6px 0', fontSize: 12, color: 'var(--color-text-muted)', fontWeight: 600 };
const td: CSSProperties = { padding: '6px 12px 6px 0', borderTop: '1px solid var(--color-border)', verticalAlign: 'middle' };

/** Change any option in Controls. */
export const Playground: Story = { args: { icon: ClockIcon } };

const toneExamples: Record<ChipTone, { label: string; icon?: typeof CheckIcon }> = {
  complete: { label: 'Given May 2026', icon: CheckIcon },
  due: { label: 'Due now', icon: ClockIcon },
  overdue: { label: 'Overdue', icon: AlertIcon },
  needsInfo: { label: 'Needs info', icon: QuestionIcon },
  neutral: { label: 'From May 2027', icon: CalendarIcon },
  inactive: { label: 'Not entered', icon: DashIcon },
  outline: { label: 'Already added' },
  emphasis: { label: 'Maya' },
  marker: { label: 'Now' },
};

/** Every tone at both sizes. */
export const AllTones: Story = {
  render: () => (
    <table style={{ borderCollapse: 'collapse' }}>
      <thead>
        <tr>
          <th style={th}>tone</th>
          <th style={th}>size sm</th>
          <th style={th}>size md</th>
        </tr>
      </thead>
      <tbody>
        {chipTones.map((tone) => (
          <tr key={tone}>
            <td style={td}>
              <code style={{ fontSize: 12 }}>{tone}</code>
            </td>
            {chipSizes.map((size) => (
              <td key={size} style={td}>
                <Chip tone={tone} size={size} icon={toneExamples[tone].icon}>
                  {toneExamples[tone].label}
                </Chip>
              </td>
            ))}
          </tr>
        ))}
      </tbody>
    </table>
  ),
};

/** A long label wraps only with `wrap`; the label beside it stays on one line. */
export const Wrapping: Story = {
  render: () => (
    <div style={{ width: 300, display: 'grid', gap: 12 }}>
      <div style={{ display: 'flex', gap: 8, alignItems: 'center', justifyContent: 'space-between' }}>
        <span>Dose 1</span>
        <Chip tone="inactive" icon={DashIcon} wrap>
          Leo is past the age limit for starting this vaccine
        </Chip>
      </div>
      <div style={row}>
        <Chip tone="due" icon={ClockIcon}>
          Due now
        </Chip>
        <span style={{ fontSize: 12, color: 'var(--color-text-muted)' }}>← short chips never wrap</span>
      </div>
    </div>
  ),
};

function useDoseLabel() {
  const t = useTranslations();
  return (state: DoseChipState) => {
    switch (state) {
      case 'received':
        return t('doseState.receivedOn', { date: 'March 2026' });
      case 'upcoming':
        return t('doseState.upcomingFrom', { date: 'May 2027' });
      case 'noLongerRecommended':
        return t('doseState.pastAgeLimitStart', { name: 'Leo' });
      case 'dueThisSeason':
      case 'outOfSeason':
      case 'notYetEligible':
      case 'askPediatrician':
        return t(`seasonal.${state}`);
      default:
        return t(`doseState.${state}`);
    }
  };
}

/** Every dose and seasonal state: its tone and icon are fixed by the state. */
export const DoseChipStates: Story = {
  render: function Render() {
    const doseLabel = useDoseLabel();
    return (
      <table style={{ borderCollapse: 'collapse' }}>
        <thead>
          <tr>
            <th style={th}>state · tone</th>
            <th style={th}>chip</th>
          </tr>
        </thead>
        <tbody>
          {(Object.keys(doseChipSpec) as DoseChipState[]).map((state) => (
            <tr key={state}>
              <td style={td}>
                <code style={{ fontSize: 12 }}>{state}</code>
                <div style={{ fontSize: 12, color: 'var(--color-text-muted)' }}>{doseChipSpec[state].tone}</div>
              </td>
              <td style={{ ...td, maxWidth: 200 }}>
                <DoseChip state={state} label={doseLabel(state)} />
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    );
  },
};

/** The four child statuses. */
export const ChildStatusChips: Story = {
  render: () => (
    <div style={row}>
      {(Object.keys(childStatusSpec) as ChildStatus[]).map((status) => (
        <ChildStatusChip key={status} status={status} />
      ))}
    </div>
  ),
};
