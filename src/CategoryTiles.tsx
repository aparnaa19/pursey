import { mdiPlus } from '@mdi/js';
import { useState } from 'react';
import { CategoryEditor } from './CategoryEditor';
import type { Category } from './db';
import { Badge, CategoryIcon } from './Icon';

export function CategoryTiles({
  categories,
  selected,
  onPick,
}: {
  categories: Category[];
  selected: string | null;
  onPick: (id: string) => void;
}) {
  const [adding, setAdding] = useState(false);
  return (
    <fieldset className="tiles">
      <legend>What was it for?</legend>
      {categories.map((c) => (
        <label key={c.id} className="tile">
          <input type="radio" name="category" checked={selected === c.id} onChange={() => onPick(c.id)} />
          <span className="tile-face">
            <CategoryIcon id={c.id} />
            {c.name}
          </span>
        </label>
      ))}
      <button type="button" className="tile" onClick={() => setAdding(true)}>
        <span className="tile-face">
          <Badge path={mdiPlus} />
          Add your own
        </span>
      </button>
      {adding && <CategoryEditor onClose={() => setAdding(false)} onSaved={onPick} />}
    </fieldset>
  );
}
