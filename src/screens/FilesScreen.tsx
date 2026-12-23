import { mdiArrowLeft, mdiClose, mdiFileDocumentOutline, mdiMagnify, mdiTrashCanOutline } from '@mdi/js';
import { useLiveQuery } from 'dexie-react-hooks';
import { useState } from 'react';
import { db } from '../db';
import { DeleteFile } from '../DeleteFile';
import { countOf, datesOf, uploadedOn } from '../files';
import { Badge, Icon } from '../Icon';
import { onlyIn } from '../importer';
import { fileMatches } from '../lib/fileSearch';
import { Purse } from '../Purse';
import { goBack, paths } from '../router';

/** Every file she uploaded, newest first. Tap one to see its payments, or the bin to delete it. */
export function FilesScreen({ onDeleted }: { onDeleted: (message: string) => void }) {
  const data = useLiveQuery(async () => {
    const [files, payments] = await Promise.all([db.files.toArray(), db.transactions.filter((t) => t.source !== 'cash').toArray()]);
    const byId = new Map(payments.map((t) => [t.id, t]));
    const listed = new Set(files.flatMap((f) => f.ids));
    return {
      files: files
        .sort((a, b) => b.at - a.at)
        .map((file) => ({ file, payments: file.ids.map((id) => byId.get(id)).filter((t) => t !== undefined) })),
      // Added before the app kept this list.
      unlisted: payments.filter((t) => !listed.has(t.id)).length,
    };
  });
  // Kept with this step of the Back button, so coming back from a file shows the same search.
  const [search, setSearch] = useState<string>(() => history.state?.search ?? '');
  const [deleting, setDeleting] = useState<string | null>(null);
  if (!data) return null;

  const found = data.files.filter(({ file, payments }) => fileMatches(search, file.name, payments.map((t) => t.date)));
  const chosen = data.files.find(({ file }) => file.id === deleting);
  const only = chosen && new Set(onlyIn(chosen.file, data.files.map((f) => f.file)));
  const going = chosen?.payments.filter((t) => only!.has(t.id)).length ?? 0;

  return (
    <main className="screen slide-in">
      <header className="title-bar">
        <button className="icon-button" aria-label="Back" onClick={goBack}>
          <Icon path={mdiArrowLeft} />
        </button>
        <h1>Previously uploaded</h1>
      </header>

      {data.files.length > 0 && (
        <div className="search-box">
          <Icon path={mdiMagnify} size={20} />
          <input
            aria-label="Search your files"
            placeholder="Search by name or month"
            enterKeyHint="search"
            autoComplete="off"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            onKeyDown={(e) => e.key === 'Enter' && e.currentTarget.blur()}
          />
          {search && (
            <button className="icon-button" aria-label="Clear search" onClick={() => setSearch('')}>
              <Icon path={mdiClose} size={18} />
            </button>
          )}
        </div>
      )}

      {found.length > 0 && (
        <section className="card files">
          <ul>
            {found.map(({ file, payments }) => (
              <li key={file.id}>
                <a className="row" href={paths.file(file.id)} onClick={() => history.replaceState({ search }, '')}>
                  <Badge path={mdiFileDocumentOutline} colour="var(--rose)" />
                  <span className="row-main">
                    {file.name}
                    <small>{countOf(payments.length)}, {datesOf(payments)}</small>
                    <small>{uploadedOn(file.at)}</small>
                  </span>
                </a>
                <button className="icon-button" aria-label={`Delete ${file.name}`} onClick={() => setDeleting(file.id)}>
                  <Icon path={mdiTrashCanOutline} size={20} />
                </button>
              </li>
            ))}
          </ul>
        </section>
      )}
      {data.files.length > 0 && found.length === 0 && <p className="blank">No file matches “{search.trim()}”.</p>}
      {data.files.length === 0 && (
        <div className="blank">
          <Purse mood="sleepy" />
          <h2>No files here yet</h2>
          {data.unlisted === 0 && <p>Files you upload will be listed here.</p>}
        </div>
      )}
      {data.unlisted > 0 && (
        <p className="files-note">
          {countOf(data.unlisted)} came from files you uploaded before this list existed. Upload those files again to see them here. Nothing is added twice.
        </p>
      )}

      {chosen && (
        <DeleteFile
          key={chosen.file.id}
          file={chosen.file}
          going={going}
          staying={chosen.payments.length - going}
          onClose={() => setDeleting(null)}
          onDeleted={(message) => {
            setDeleting(null);
            onDeleted(message);
          }}
        />
      )}
    </main>
  );
}
