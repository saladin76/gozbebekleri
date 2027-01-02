"use client";

import { createContext, useContext, useId, type CSSProperties, type ReactNode } from "react";
import { flushSync } from "react-dom";
import {
  closestCenter,
  DndContext,
  KeyboardSensor,
  MouseSensor,
  TouchSensor,
  useSensor,
  useSensors,
  type DragEndEvent,
  type Modifier,
} from "@dnd-kit/core";
import {
  SortableContext,
  sortableKeyboardCoordinates,
  useSortable,
  verticalListSortingStrategy,
} from "@dnd-kit/sortable";
import { CSS } from "@dnd-kit/utilities";
import { GripVertical } from "lucide-react";
import { dt } from "@/lib/dashboard/i18n";
import { cssEase, siteDuration } from "@/lib/design/motion-tokens";

/**
 * Drag to reorder, for every ordered list in the dashboard (dnd kit).
 *
 * The lists used the browser's own drag and drop, which phones and tablets do not
 * have: there, nothing moved. This one takes a mouse, a finger (held for a moment,
 * so the page still scrolls) and the keyboard: Tab to the handle, Space to lift,
 * arrows to move, Space to drop, Escape to put it back.
 *
 * The order changes once, on drop. While dragging, the neighbours only slide.
 */

/** Up and down only, and never past the list's own ends: a row pulled further
    made the table scroll under it. */
const withinList: Modifier = ({ transform, draggingNodeRect: row, containerNodeRect: list }) => {
  if (!row || !list) return { ...transform, x: 0 };
  const top = list.top - row.top;
  const bottom = list.bottom - row.bottom;
  return { ...transform, x: 0, y: Math.min(Math.max(transform.y, top), bottom) };
};
const Disabled = createContext(false);

export function SortableRows({
  ids,
  onMove,
  onCommit,
  disabled = false,
  children,
}: {
  ids: string[];
  /** Reorder in local state. */
  onMove: (from: number, to: number) => void;
  /** Persist. Runs after the new order has rendered, so it can read it. */
  onCommit?: () => void;
  disabled?: boolean;
  children: ReactNode;
}) {
  const id = useId();
  const sensors = useSensors(
    useSensor(MouseSensor, { activationConstraint: { distance: 4 } }),
    useSensor(TouchSensor, { activationConstraint: { delay: 180, tolerance: 6 } }),
    useSensor(KeyboardSensor, { coordinateGetter: sortableKeyboardCoordinates }),
  );
  const onDragEnd = ({ active, over }: DragEndEvent) => {
    if (!over || active.id === over.id) return;
    const from = ids.indexOf(String(active.id));
    const to = ids.indexOf(String(over.id));
    if (from < 0 || to < 0) return;
    flushSync(() => onMove(from, to));
    onCommit?.();
  };
  return (
    <DndContext
      id={id}
      sensors={sensors}
      collisionDetection={closestCenter}
      modifiers={[withinList]}
      onDragEnd={onDragEnd}
      accessibility={{ screenReaderInstructions: { draggable: dt("اضغط المسافة لرفع العنصر، ثم السهمين لتحريكه، ثم المسافة لتثبيته أو Escape للإلغاء.") } }}
    >
      <SortableContext items={ids} strategy={verticalListSortingStrategy} disabled={disabled}>
        <Disabled.Provider value={disabled}>{children}</Disabled.Provider>
      </SortableContext>
    </DndContext>
  );
}

/** Wire one row: put `rowRef` and `rowStyle` on the row and `handle` inside it. */
export function useSortableRow(id: string, label?: string) {
  const disabled = useContext(Disabled);
  const s = useSortable({ id, transition: { duration: siteDuration.base, easing: cssEase("out") } });
  const rowStyle: CSSProperties = {
    transform: CSS.Translate.toString(s.transform),
    transition: s.transition,
    ...(s.isDragging
      ? { position: "relative", zIndex: 10, boxShadow: "0 12px 32px rgba(15,40,80,.16)", background: "#fff" }
      : {}),
  };
  const name = dt("اسحب لإعادة الترتيب");
  const handle = (
    <button
      type="button"
      ref={s.setActivatorNodeRef}
      {...s.attributes}
      {...s.listeners}
      disabled={disabled}
      aria-label={label ? `${name}: ${label}` : name}
      title={disabled ? undefined : name}
      className="inline-flex h-9 w-9 shrink-0 touch-none items-center justify-center rounded-md text-muted-foreground transition-colors hover:bg-muted hover:text-foreground cursor-grab active:cursor-grabbing focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-600 disabled:cursor-not-allowed disabled:opacity-40"
    >
      <GripVertical className="h-5 w-5" />
    </button>
  );
  return { rowRef: s.setNodeRef, rowStyle, handle, isDragging: s.isDragging };
}
