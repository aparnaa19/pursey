import { useState } from 'react';
import { REPO_URL } from './project';

const KEY = 'asked-for-star';

/** Asks once, after her first statement has been read well. Whatever she does, it never asks again. */
export function AskForStar() {
  const [open, setOpen] = useState(() => {
    try {
      return !localStorage.getItem(KEY);
    } catch {
      return false;
    }
  });
  if (!open) return null;
  const close = () => {
    try {
      localStorage.setItem(KEY, '1');
    } catch {
      // It may ask once more.
    }
    setOpen(false);
  };
  return (
    <section className="card ask-star">
      <h2>Did I read it well?</h2>
      <p className="hint">If you use GitHub, a star helps other people find me.</p>
      <a className="button button-soft" href={REPO_URL} target="_blank" rel="noreferrer" onClick={close}>Give a star</a>
      <button className="button button-plain" onClick={close}>Not now</button>
    </section>
  );
}
