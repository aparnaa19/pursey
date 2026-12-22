import { AskForStar } from './AskForStar';
import { paths } from './router';
import { setUploaded, useUploaded } from './uploaded';

/** On Home straight after an upload. */
export function UploadedCard() {
  const read = useUploaded().filter((r) => 'read' in r);
  if (read.length === 0) return null;
  const sum = (count: (r: (typeof read)[number]) => number) => read.reduce((n, r) => n + count(r), 0);
  const added = sum((r) => r.added.length);
  const corrected = sum((r) => r.corrected);
  const failed = sum((r) => r.read.failed);
  return (
    <>
      <section className="card result uploaded" role="status">
        <h2>{added > 0 ? '✓ Your file is uploaded' : 'Nothing new in this file'}</h2>
        <Counts added={added} already={sum((r) => r.already)} unreadable={sum((r) => r.read.unreadable.length)} />
        {read.some((r) => r.read.balance === 'differs') && <p>The amounts don’t fully match the statement’s own total, so please check them.</p>}
        {corrected > 0 && <p>{correctedText(corrected)}</p>}
        {failed > 0 && <p>Left out {failed} failed {failed === 1 ? 'payment' : 'payments'}.</p>}
        <div className="uploaded-actions">
          <a className="button button-soft" href={paths.upload}>See details</a>
          <button className="button button-plain" onClick={() => setUploaded([])}>Close</button>
        </div>
      </section>
      {added > 0 && <AskForStar />}
    </>
  );
}

export const correctedText = (n: number) => `${n} ${n === 1 ? 'payment is' : 'payments are'} now saved as dollars instead of rupees.`;

export function Counts({ added, already, unreadable }: { added: number; already: number; unreadable: number }) {
  return (
    <dl className="counts">
      <div><dd>{added}</dd><dt>added</dt></div>
      <div><dd>{already}</dd><dt>already there</dt></div>
      <div><dd>{unreadable}</dd><dt>couldn’t read</dt></div>
    </dl>
  );
}
