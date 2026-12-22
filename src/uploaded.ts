// What the last upload did, so Home can say so after the Upload screen has closed.
import { useSyncExternalStore } from 'react';
import type { Upload } from './importer';
import type { StatementResult } from './lib/statement';

export type Read = Extract<StatementResult, { ok: true }>;
export type FileResult =
  | { name: string; problem: string }
  | ({ name: string; read: Read; already: number } & Upload);

let results: FileResult[] = [];
const listeners = new Set<() => void>();

export function setUploaded(next: FileResult[]) {
  results = next;
  listeners.forEach((tell) => tell());
}

/** The file was deleted, so stop saying it was uploaded. */
export const forgetUploaded = (fileId: string) => setUploaded(results.filter((r) => !('read' in r) || r.fileId !== fileId));

export const useUploaded = () =>
  useSyncExternalStore((tell) => {
    listeners.add(tell);
    return () => listeners.delete(tell);
  }, () => results);
