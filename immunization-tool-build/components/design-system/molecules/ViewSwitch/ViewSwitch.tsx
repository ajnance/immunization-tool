// Molecule · View switch: show the same content another way (Timeline / List). Toggle buttons (aria-pressed), not tabs:
// the content is the same, only its layout changes.
import type { ComponentType, ReactNode, SVGProps } from 'react';
import s from './ViewSwitch.module.css';

export interface ViewSwitchOption<V extends string> {
  value: V;
  label: ReactNode;
  icon?: ComponentType<SVGProps<SVGSVGElement>>;
}

export function ViewSwitch<V extends string>({
  label,
  options,
  value,
  onChange,
}: {
  label: string;
  options: ViewSwitchOption<V>[];
  value: V;
  onChange(v: V): void;
}) {
  return (
    <div className={s.switch} role="group" aria-label={label}>
      {options.map(({ value: v, label: text, icon: Icon }) => (
        <button key={v} type="button" aria-pressed={value === v} onClick={() => onChange(v)}>
          {Icon && <Icon aria-hidden />}
          {text}
        </button>
      ))}
    </div>
  );
}
