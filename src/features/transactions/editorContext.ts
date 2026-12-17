import { createContext, useContext } from 'react';
import type { Transaction } from '@/domain/types';
import type { Draft } from './TransactionSheet';

export interface EditorContextValue {
  /** Full form — empty, or filled from a quick entry. */
  openNew: (draft?: Partial<Draft>) => void;
  openEdit: (transaction: Transaction) => void;
  /** Put a payment off to a later day. */
  openPostpone: (transaction: Transaction) => void;
  /** The one-line entry in a sheet (phones, palette). */
  openQuick: () => void;
}

export const EditorContext = createContext<EditorContextValue | null>(null);

export function useEditor(): EditorContextValue {
  const value = useContext(EditorContext);
  if (!value) throw new Error('useEditor must be used inside <EditorProvider>');
  return value;
}
