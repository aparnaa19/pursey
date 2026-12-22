import { mdiChevronRight, mdiFileDocumentOutline } from '@mdi/js';
import { useLiveQuery } from 'dexie-react-hooks';
import { db, type Transaction } from './db';
import { Badge, Icon } from './Icon';
import { dateLabel, toIsoDate } from './lib/dates';
import { paths } from './router';

export const countOf = (n: number) => `${n} payment${n === 1 ? '' : 's'}`;

/** "3 to 28 Nov 2026", or "28 Oct to 3 Nov 2026" */
export function datesOf(payments: Transaction[]): string {
  const dates = payments.map((t) => t.date).sort();
  if (dates.length === 0) return '';
  const [first, last] = [dates[0], dates[dates.length - 1]];
  if (first === last) return dateLabel(first);
  const [day, month, year] = dateLabel(first).split(' ');
  const start = first.slice(0, 7) === last.slice(0, 7) ? day : first.slice(0, 4) === last.slice(0, 4) ? `${day} ${month}` : `${day} ${month} ${year}`;
  return `${start} to ${dateLabel(last)}`;
}

export const uploadedOn = (at: number) => `Uploaded ${dateLabel(toIsoDate(new Date(at)))}`;

/** Every file she uploaded, newest first. Tap one to see or delete it. */
export function FileList() {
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
  if (!data || (data.files.length === 0 && data.unlisted === 0)) return null;

  return (
    <section className="card files">
      <h2 className="section-title">Your files</h2>
      <ul>
        {data.files.map(({ file, payments }) => (
          <li key={file.id}>
            <a className="row" href={paths.file(file.id)}>
              <Badge path={mdiFileDocumentOutline} colour="var(--rose)" />
              <span className="row-main">
                {file.name}
                <small>{countOf(payments.length)}, {datesOf(payments)}</small>
                <small>{uploadedOn(file.at)}</small>
              </span>
              <Icon path={mdiChevronRight} />
            </a>
          </li>
        ))}
      </ul>
      {data.unlisted > 0 && (
        <p className="files-note">
          {countOf(data.unlisted)} came from files you uploaded before this list existed. Choose those files again to see them here. Nothing is added twice.
        </p>
      )}
    </section>
  );
}
