import { mdiPlus } from '@mdi/js';
import { useState } from 'react';
import { CategoryEditor } from './CategoryEditor';
import type { Category } from './db';
import { Badge, CategoryIcon } from './Icon';
import { KINDS } from './kinds';
import { CHOICES } from './lib/categorise';

type Pick = { selected: string | null; onPick: (id: string) => void };

function KindTile({ kind, selected, onPick }: Pick & { kind: keyof typeof CHOICES }) {
  return (
    <label className="tile">
      <input type="radio" name="category" checked={selected === CHOICES[kind]} onChange={() => onPick(CHOICES[kind])} />
      <span className="tile-face">
        <Badge path={KINDS[kind].icon} colour={KINDS[kind].colour} />
        {KINDS[kind].label}
      </span>
    </label>
  );
}

/** What money that came in can be. */
export function ReceivedTiles(props: Pick) {
  return (
    <fieldset className="tiles">
      <legend>What is this money?</legend>
      {(['credit', 'refund', 'cashback', 'not_spending'] as const).map((kind) => <KindTile key={kind} kind={kind} {...props} />)}
    </fieldset>
  );
}

export function CategoryTiles({
  categories,
  selected,
  onPick,
  legend = 'What was it for?',
  selfTransfer,
}: {
  categories: Category[];
  selected: string | null;
  onPick: (id: string) => void;
  legend?: string;
  /** Also offer "Self transfer". */
  selfTransfer?: boolean;
}) {
  const [adding, setAdding] = useState(false);
  return (
    <fieldset className="tiles">
      <legend>{legend}</legend>
      {categories.map((c) => (
        <label key={c.id} className="tile">
          <input type="radio" name="category" checked={selected === c.id} onChange={() => onPick(c.id)} />
          <span className="tile-face">
            <CategoryIcon id={c.id} />
            {c.name}
          </span>
        </label>
      ))}
      {selfTransfer && <KindTile kind="not_spending" selected={selected} onPick={onPick} />}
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
