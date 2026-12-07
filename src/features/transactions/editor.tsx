import { useCallback, useMemo, useState, type ReactNode } from 'react';
import type { Transaction } from '@/domain/types';
import { EditorContext, type EditorContextValue } from './editorContext';
import { QuickSheet } from './QuickSheet';
import { TransactionSheet, type Draft } from './TransactionSheet';

type State =
  | { mode: 'closed' }
  | { mode: 'new'; draft?: Partial<Draft> }
  | { mode: 'edit'; transaction: Transaction }
  | { mode: 'quick' };

export function EditorProvider({ children }: { children: ReactNode }) {
  const [state, setState] = useState<State>({ mode: 'closed' });
  const close = useCallback(() => setState({ mode: 'closed' }), []);
  const value = useMemo<EditorContextValue>(
    () => ({
      openNew: (draft) => setState({ mode: 'new', draft }),
      openEdit: (transaction) => setState({ mode: 'edit', transaction }),
      openQuick: () => setState({ mode: 'quick' }),
    }),
    [],
  );
  return (
    <EditorContext.Provider value={value}>
      {children}
      <TransactionSheet
        key={state.mode === 'edit' ? state.transaction.id : state.mode}
        open={state.mode === 'new' || state.mode === 'edit'}
        transaction={state.mode === 'edit' ? state.transaction : undefined}
        draft={state.mode === 'new' ? state.draft : undefined}
        onClose={close}
      />
      <QuickSheet open={state.mode === 'quick'} onClose={close} onDetailed={value.openNew} />
    </EditorContext.Provider>
  );
}
