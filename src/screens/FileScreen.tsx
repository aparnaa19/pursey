import { mdiArrowLeft, mdiFileDocumentOutline } from '@mdi/js';
import { useLiveQuery } from 'dexie-react-hooks';
import { useState } from 'react';
import { db } from '../db';
import { DeleteFile } from '../DeleteFile';
import { countOf, datesOf, uploadedOn } from '../files';
import { Badge, Icon } from '../Icon';
import { onlyIn } from '../importer';
import { dateLabel } from '../lib/dates';
import { PaymentList } from '../PaymentRow';
import { goBack } from '../router';

/** One uploaded file: what came from it, and a way to delete it. */
export function FileScreen({ id, onDeleted }: { id: string; onDeleted: (message: string) => void }) {
  const data = useLiveQuery(async () => {
    const files = await db.files.toArray();
    const file = files.find((f) => f.id === id);
    if (!file) return null;
    const payments = (await db.transactions.bulkGet(file.ids)).filter((t) => t !== undefined);
    const only = new Set(onlyIn(file, files));
    return {
      file,
      payments: payments.sort((a, b) => b.date.localeCompare(a.date)),
      going: payments.filter((t) => only.has(t.id)).length,
    };
  }, [id]);
  const [asking, setAsking] = useState(false);
  if (data === undefined) return null;

  const staying = data ? data.payments.length - data.going : 0;
  return (
    <main className="screen slide-in">
      <header className="title-bar">
        <button className="icon-button" aria-label="Back" onClick={goBack}>
          <Icon path={mdiArrowLeft} />
        </button>
        <h1>Uploaded file</h1>
      </header>
      {!data ? <p className="blank">This file is no longer here.</p> : (
        <>
          <section className="card"><div className="row">
            <Badge path={mdiFileDocumentOutline} colour="var(--rose)" />
            <span className="row-main file-name">
              <strong>{data.file.name}</strong>
              <small>{countOf(data.payments.length)}, {datesOf(data.payments)}</small>
              <small>{uploadedOn(data.file.at)}</small>
            </span>
          </div></section>
          <div className="upload-actions">
            <button className="button button-soft" onClick={() => setAsking(true)}>Delete this file</button>
          </div>
          <PaymentList payments={data.payments} detail={(t) => dateLabel(t.date)} icon />
        </>
      )}
      {asking && data && (
        <DeleteFile file={data.file} going={data.going} staying={staying} onClose={() => setAsking(false)} onDeleted={onDeleted} />
      )}
    </main>
  );
}
