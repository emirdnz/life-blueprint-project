import { useDndContext, useDroppable } from '@dnd-kit/core';
import type { IsoDate } from '@/domain/types';
import { cn } from '@/ui/cn';

/** While an entry is in hand, every day of the 30-day chart is a place to drop it. */
export function RibbonDrops({
  days,
  x,
  step,
}: {
  days: readonly IsoDate[];
  /** Centre of a day on the chart. */
  x: (index: number) => number;
  step: number;
}) {
  const { active } = useDndContext();
  if (!active) return null;
  return days.map((day, i) => <DayDrop key={day} day={day} left={x(i) - step / 2} width={step} />);
}

function DayDrop({ day, left, width }: { day: IsoDate; left: number; width: number }) {
  const { setNodeRef, isOver } = useDroppable({ id: `day:${day}` });
  return (
    <span
      ref={setNodeRef}
      aria-hidden
      className={cn(
        'absolute inset-y-0 rounded-md border-x border-dashed border-pen/15',
        isOver && 'border-solid border-pen bg-pen/20',
      )}
      style={{ left, width }}
    />
  );
}
