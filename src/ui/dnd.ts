import {
  MouseSensor,
  TouchSensor,
  useSensor,
  useSensors,
  type DraggableSyntheticListeners,
} from '@dnd-kit/core';

/**
 * One way to drag everywhere: a mouse picks a thing up after a few pixels (so a click stays a
 * click), a finger after a short press (so a swipe stays a scroll).
 */
export const MOUSE_DRAG = { activationConstraint: { distance: 6 } };
export const TOUCH_DRAG = { activationConstraint: { delay: 250, tolerance: 8 } };

export function useDragSensors() {
  return useSensors(useSensor(MouseSensor, MOUSE_DRAG), useSensor(TouchSensor, TOUCH_DRAG));
}

/** Drag by mouse and finger only: Enter and Space keep opening what they are on. */
export function pointerOnly(listeners: DraggableSyntheticListeners): DraggableSyntheticListeners {
  if (!listeners) return listeners;
  const rest = { ...listeners };
  delete rest.onKeyDown;
  return rest;
}

/** A card that can be picked up: no text selection or long-press menu in the way. */
export const draggableClass = 'touch-manipulation select-none [-webkit-touch-callout:none]';
