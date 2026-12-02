// Small display helpers for the Foundations pages (Storybook only). Values come from app/theme.css via var().
import type { ComponentType, CSSProperties, ReactNode, SVGProps } from 'react';
import * as icons from '@/components/shell/icons';

const cell: CSSProperties = { padding: '8px 12px', borderBottom: '1px solid var(--color-border)', verticalAlign: 'middle', textAlign: 'left' };

/** A table of tokens: name, a sample, and what it's for. */
export function TokenTable({ rows, sample }: { rows: Array<{ token: string; use: ReactNode; value?: string }>; sample: (token: string) => ReactNode }) {
  return (
    <table style={{ borderCollapse: 'collapse', width: '100%', fontSize: 14 }}>
      <thead>
        <tr>
          <th style={cell}>Token</th>
          <th style={cell}>Sample</th>
          <th style={cell}>Use</th>
        </tr>
      </thead>
      <tbody>
        {rows.map((r) => (
          <tr key={r.token}>
            <td style={cell}>
              <code>--{r.token}</code>
              {r.value && <div style={{ color: 'var(--color-text-muted)', fontSize: 12 }}>{r.value}</div>}
            </td>
            <td style={cell}>{sample(r.token)}</td>
            <td style={cell}>{r.use}</td>
          </tr>
        ))}
      </tbody>
    </table>
  );
}

export const swatch = (token: string) => (
  <span style={{ display: 'inline-block', width: 64, height: 32, borderRadius: 4, border: '1px solid var(--gray-300)', background: `var(--${token})` }} />
);
export const textSample = (token: string) => <span style={{ fontSize: `var(--${token})` }}>Due now</span>;
export const spaceSample = (token: string) => <span style={{ display: 'inline-block', height: 16, width: `var(--${token})`, background: 'var(--gray-700)' }} />;
export const radiusSample = (token: string) => (
  <span style={{ display: 'inline-block', width: 64, height: 32, border: '2px solid var(--gray-700)', borderRadius: `var(--${token})` }} />
);
export const borderSample = (token: string) => (
  <span
    style={{
      display: 'inline-block',
      padding: '2px 8px',
      borderRadius: 999,
      border: `var(--${token})`,
      fontSize: 12,
      fontWeight: 600,
      ...(token === 'status-overdue-border' ? { background: 'var(--status-overdue-bg)', color: 'var(--status-overdue-fg)' } : {}),
    }}
  >
    Sample
  </span>
);

/** Every icon in components/shell/icons.tsx, with its name. */
export function IconGallery() {
  const all = Object.entries(icons) as Array<[string, ComponentType<SVGProps<SVGSVGElement>>]>;
  return (
    <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(140px, 1fr))', gap: 12 }}>
      {all.map(([name, Icon]) => (
        <div key={name} style={{ display: 'flex', alignItems: 'center', gap: 8, padding: 8, border: '1px solid var(--color-border)', borderRadius: 8 }}>
          <Icon width={20} height={20} />
          <code style={{ fontSize: 12 }}>{name}</code>
        </div>
      ))}
    </div>
  );
}
