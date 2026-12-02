// Organism · Child switcher: one pill per child in the header. The selected child shows their first name; the others
// show their initial (the full name is read out). Switching reloads the current screen for that child.
import s from './ChildSwitcher.module.css';

export interface SwitcherChild {
  id: string;
  name: string;
}

export interface ChildSwitcherProps {
  kids: SwitcherChild[];
  selectedId: string | null;
  onSelect(id: string): void;
  /** The list's name, read out: "Child". */
  label: string;
  /** Shown when there's no child yet: "No children yet". */
  noneText: string;
}

// Grayscale fills so neighbouring children are easy to tell apart (never the only cue: the initial is shown).
const shades = [s.shade0, s.shade1, s.shade2, s.shade3];
const initial = (name: string) => name.trim().charAt(0).toUpperCase();

export function ChildSwitcher({ kids, selectedId, onSelect, label, noneText }: ChildSwitcherProps) {
  const selected = kids.find((k) => k.id === selectedId);
  if (!selected) return <p className={s.none}>{noneText}</p>;
  if (kids.length < 2) {
    return (
      <div className={s.switcher}>
        <span className={`${s.pill} ${s.selected}`} data-testid="current-child">
          {selected.name}
        </span>
      </div>
    );
  }
  return (
    <ul className={s.switcher} aria-label={label}>
      {kids.map((c, i) => {
        const on = c.id === selected.id;
        return (
          <li key={c.id}>
            <button
              type="button"
              className={`${s.pill} ${on ? s.selected : shades[i % shades.length]}`}
              aria-pressed={on}
              onClick={() => !on && onSelect(c.id)}
            >
              {on ? (
                c.name
              ) : (
                <>
                  <span aria-hidden>{initial(c.name)}</span>
                  <span className="visually-hidden">{c.name}</span>
                </>
              )}
            </button>
          </li>
        );
      })}
    </ul>
  );
}
