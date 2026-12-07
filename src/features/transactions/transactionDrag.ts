import { useDndContext, useDraggable, useDroppable } from '@dnd-kit/core';
import type { LedgerView } from '@/data/queries';
import type { Transaction } from '@/domain/types';
import { cn } from '@/ui/cn';
import { pointerOnly } from '@/ui/dnd';

/** Lets a row be picked up; the click on it still opens it. */
export function useHeldRow(tx: Transaction) {
  const { setNodeRef, listeners, isDragging } = useDraggable({ id: tx.id });
  return { setNodeRef, listeners: pointerOnly(listeners), dragging: isDragging };
}

/** A list that takes entries: drop a plan on "done", or something that did not happen on "to come". */
export function useListDrop(list: 'done' | 'planned', view: LedgerView) {
  const { setNodeRef, isOver } = useDroppable({ id: `col:${list}` });
  const { active } = useDndContext();
  const tx = active ? view.transactions.find((x) => x.id === active.id) : undefined;
  const open = Boolean(tx && tx.status !== list);
  return {
    setNodeRef,
    dropClass: cn(
      open && 'outline-2 outline-dashed outline-pen/50',
      open && isOver && 'bg-pen-soft',
    ),
  };
}
