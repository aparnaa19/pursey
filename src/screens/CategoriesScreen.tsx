import { mdiArrowLeft, mdiChevronRight, mdiPlus } from '@mdi/js';
import { useLiveQuery } from 'dexie-react-hooks';
import { useState } from 'react';
import { CategoryEditor } from '../CategoryEditor';
import { db, type Category } from '../db';
import { Badge, CategoryIcon, Icon } from '../Icon';
import { goBack } from '../router';

export function CategoriesScreen() {
  const categories = useLiveQuery(() => db.categories.orderBy('order').toArray());
  const [open, setOpen] = useState<Category | 'new' | null>(null);

  return (
    <main className="screen slide-in">
      <header className="title-bar">
        <button className="icon-button" aria-label="Back" onClick={goBack}>
          <Icon path={mdiArrowLeft} />
        </button>
        <h1>Categories</h1>
      </header>
      <ul className="card">
        <li>
          <button className="row" onClick={() => setOpen('new')}>
            <Badge path={mdiPlus} />
            <strong className="row-main">Add your own</strong>
          </button>
        </li>
        {categories?.map((c) => (
          <li key={c.id}>
            <button className="row" aria-label={`Change ${c.name}`} onClick={() => setOpen(c)}>
              <CategoryIcon id={c.id} />
              <span className="row-main">{c.name}</span>
              <Icon path={mdiChevronRight} />
            </button>
          </li>
        ))}
      </ul>
      {open && <CategoryEditor category={open === 'new' ? undefined : open} onClose={() => setOpen(null)} />}
    </main>
  );
}
