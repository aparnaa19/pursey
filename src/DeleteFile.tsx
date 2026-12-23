import { useState } from 'react';
import type { UploadedFile } from './db';
import { countOf } from './files';
import { deleteFile } from './importer';
import { Sheet } from './Sheet';
import { forgetUploaded } from './uploaded';

/** Asks before deleting a file. going: payments only this file has. staying: ones another file has too. */
export function DeleteFile({ file, going, staying, onClose, onDeleted }: {
  file: UploadedFile;
  going: number;
  staying: number;
  onClose: () => void;
  onDeleted: (message: string) => void;
}) {
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState(false);

  async function remove() {
    setBusy(true);
    try {
      const count = await deleteFile(file.id);
      forgetUploaded(file.id);
      onDeleted(`File deleted, ${countOf(count)} removed`);
    } catch {
      setFailed(true);
      setBusy(false);
    }
  }

  return (
    <Sheet label="Delete this file?" onClose={onClose}>
      <h2>Delete this file?</h2>
      <p className="hint file-name"><strong>{file.name}</strong></p>
      <p className="hint">
        {countOf(going)} will be removed from Pursey.
        {staying > 0 && ` ${countOf(staying)} will stay, because another file has ${staying === 1 ? 'it' : 'them'} too.`}
        {' '}The PDF on your phone isn’t touched.
      </p>
      {failed && <p className="problem">That did not work. Please try again.</p>}
      <button className="button button-danger" disabled={busy} onClick={() => void remove()}>Delete</button>
      <button className="button button-plain" onClick={onClose}>Keep it</button>
    </Sheet>
  );
}
