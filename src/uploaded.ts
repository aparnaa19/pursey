// What the last upload did, so Home can say so after the Upload screen has closed.
import { useSyncExternalStore } from 'react';
import type { Transaction } from './db';
import type { StatementResult } from './lib/statement';

export type Read = Extract<StatementResult, { ok: true }>;
export type FileResult =
  | { name: string; problem: string }
  | { name: string; read: Read; added: Transaction[]; already: number; /** Saved as rupees by an earlier version, now put right. */ corrected: number };

let results: FileResult[] = [];
const listeners = new Set<() => void>();

export function setUploaded(next: FileResult[]) {
  results = next;
  listeners.forEach((tell) => tell());
}

export const useUploaded = () =>
  useSyncExternalStore((tell) => {
    listeners.add(tell);
    return () => listeners.delete(tell);
  }, () => results);
