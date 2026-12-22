import { useState } from 'react';
import { addCategory, changeCategory, deleteCategory, LAST_RESORT, NameTaken } from './categories';
import type { Category } from './db';
import { Badge, COLOURS, ICONS, useCategoryLook } from './Icon';
import { Sheet } from './Sheet';

/** Make a new category, or change the one given. */
export function CategoryEditor({
  category,
  onClose,
  onSaved,
}: {
  category?: Category;
  onClose: () => void;
  onSaved?: (id: string) => void;
}) {
  const current = useCategoryLook()(category?.id ?? null);
  const [name, setName] = useState(category?.name ?? '');
  const [icon, setIcon] = useState(
    category ? (Object.keys(ICONS).find((k) => ICONS[k] === current.icon) ?? category.icon ?? '') : 'star',
  );
  const [colour, setColour] = useState(category ? current.colour : COLOURS[0]);
  const [problem, setProblem] = useState('');
  const [deleting, setDeleting] = useState(false);
  const [busy, setBusy] = useState(false);

  async function run(work: () => Promise<string | void>) {
    setBusy(true);
    try {
      const id = await work();
      if (id) onSaved?.(id);
      onClose();
    } catch (error) {
      setProblem(error instanceof NameTaken ? 'You already have one with this name.' : 'That did not save. Please try again.');
      setBusy(false);
    }
  }

  function save() {
    if (!name.trim()) return setProblem('Give it a name');
    const details = { name, icon, colour };
    void run(() => (category ? changeCategory(category.id, details) : addCategory(details)));
  }

  if (deleting && category) {
    return (
      <Sheet label={`Delete ${category.name}?`} onClose={onClose}>
        <h2>Delete {category.name}?</h2>
        <p className="hint">Its payments won’t be lost. They’ll move to Other.</p>
        <button type="button" className="button" disabled={busy} onClick={() => void run(() => deleteCategory(category.id))}>
          Delete
        </button>
        <button type="button" className="button button-plain" onClick={() => setDeleting(false)}>
          Keep it
        </button>
      </Sheet>
    );
  }

  return (
    <Sheet label={category ? `Change ${category.name}` : 'New category'} onClose={onClose}>
      <h2>{category ? 'Change category' : 'New category'}</h2>
      <div className="name-field">
        <Badge path={ICONS[icon] ?? current.icon} colour={colour} />
        <input
          aria-label="Category name"
          placeholder="Name, like Target or Pets"
          maxLength={24}
          autoComplete="off"
          value={name}
          onChange={(e) => {
            setName(e.target.value);
            setProblem('');
          }}
          onKeyDown={(e) => {
            if (e.key !== 'Enter') return;
            // This can sit inside the Add cash form, which must not be sent.
            e.preventDefault();
            save();
          }}
        />
      </div>
      <div className="icon-grid" role="group" aria-label="Icon">
        {Object.entries(ICONS).map(([key, path]) => (
          <button key={key} type="button" aria-label={key} aria-pressed={icon === key} onClick={() => setIcon(key)}>
            <Badge path={path} colour={icon === key ? colour : undefined} />
          </button>
        ))}
      </div>
      <div className="colour-row" role="group" aria-label="Colour">
        {COLOURS.map((c, i) => (
          <button key={c} type="button" aria-label={`Colour ${i + 1}`} aria-pressed={colour === c} onClick={() => setColour(c)}>
            <i style={{ background: c }} />
          </button>
        ))}
      </div>
      <p className="problem" role="alert">
        {problem}
      </p>
      <button type="button" className="button" disabled={busy} onClick={save}>
        Save
      </button>
      {category && category.id !== LAST_RESORT && (
        <button type="button" className="button button-plain" onClick={() => setDeleting(true)}>
          Delete
        </button>
      )}
    </Sheet>
  );
}
