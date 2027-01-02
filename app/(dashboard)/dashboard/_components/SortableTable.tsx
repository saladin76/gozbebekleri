"use client";

import {
  useCallback,
  useEffect,
  useRef,
  useState,
  type ReactNode,
} from "react";
import { SortableRows, useSortableRow } from "@/components/dashboard/SortableRows";
import { Card } from "@/components/ui/card";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";

/**
 * A drag-to-reorder table for the site-content lists. The columns, what a cell
 * shows and what "dimmed" means are props; the dragging itself is SortableRows.
 */

export interface SortableColumn<T> {
  header: ReactNode;
  cell: (row: T) => ReactNode;
  className?: string;
}

export function SortableTable<T>({
  rows,
  getId,
  columns,
  onMove,
  onCommit,
  isDimmed,
}: {
  rows: T[];
  getId: (row: T) => string;
  columns: SortableColumn<T>[];
  /** Reorder in local state; called once, on drop. */
  onMove: (from: number, to: number) => void;
  /** Persist the current order; called once when the drag ends. */
  onCommit: () => void;
  isDimmed?: (row: T) => boolean;
}) {
  return (
    <SortableRows ids={rows.map(getId)} onMove={onMove} onCommit={onCommit}>
      <Card>
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead className="w-12" />
              {columns.map((c, i) => (
                <TableHead key={i} className={c.className}>
                  {c.header}
                </TableHead>
              ))}
            </TableRow>
          </TableHeader>
          <TableBody>
            {rows.map((row) => (
              <SortableRow
                key={getId(row)}
                id={getId(row)}
                dimmed={isDimmed?.(row) ?? false}
              >
                {columns.map((c, i) => (
                  <TableCell key={i} className={c.className}>
                    {c.cell(row)}
                  </TableCell>
                ))}
              </SortableRow>
            ))}
          </TableBody>
        </Table>
      </Card>
    </SortableRows>
  );
}

function SortableRow({
  id,
  dimmed,
  children,
}: {
  id: string;
  dimmed: boolean;
  children: ReactNode;
}) {
  const { rowRef, rowStyle, handle } = useSortableRow(id);
  return (
    <TableRow
      ref={rowRef}
      style={rowStyle}
      className={`${dimmed ? "bg-muted/30" : ""} hover:bg-muted/50`}
    >
      <TableCell className="w-12 p-2 text-center">{handle}</TableCell>
      {children}
    </TableRow>
  );
}

/**
 * The local-state half of reordering, shared by every list: splice on move,
 * post `{ id, order }` pairs on commit, reload on failure.
 */
export function useReorder<T extends { id: string }>(
  rows: T[],
  setRows: (fn: (prev: T[]) => T[]) => void,
  persist: (payload: { id: string; order: number }[]) => Promise<void>,
  onError: (e: unknown) => void,
  manual = false,
) {
  const latest = useRef(rows);
  latest.current = rows;
  const dirty = useRef(false);
  const saving = useRef(false);
  const originalOrder = useRef<string[]>([]);
  const [isDirty, setIsDirty] = useState(false);
  const [isSaving, setIsSaving] = useState(false);
  useEffect(() => {
    if (!manual || !isDirty) return;
    const leave = (event: BeforeUnloadEvent) => {
      event.preventDefault();
      event.returnValue = "";
    };
    const navigate = (event: MouseEvent) => {
      if (!(event.target instanceof Element) || event.ctrlKey || event.metaKey)
        return;
      const link = event.target.closest("a[href]");
      if (
        link &&
        link.getAttribute("target") !== "_blank" &&
        !window.confirm("لديك ترتيب غير محفوظ. مغادرة الصفحة وإلغاء التغييرات؟")
      ) {
        event.preventDefault();
        event.stopPropagation();
      }
    };
    window.addEventListener("beforeunload", leave);
    document.addEventListener("click", navigate, true);
    return () => {
      window.removeEventListener("beforeunload", leave);
      document.removeEventListener("click", navigate, true);
    };
  }, [manual, isDirty]);

  const onMove = useCallback(
    (from: number, to: number) => {
      if (saving.current || from === to) return;
      if (!dirty.current)
        originalOrder.current = latest.current.map((r) => r.id);
      dirty.current = true;
      setIsDirty(true);
      setRows((prev) => {
        const next = [...prev];
        const [removed] = next.splice(from, 1);
        next.splice(to, 0, removed);
        return next;
      });
    },
    [setRows],
  );

  const onCommit = useCallback(async () => {
    if (!dirty.current || saving.current) return;
    saving.current = true;
    setIsSaving(true);
    try {
      await persist(latest.current.map((r, i) => ({ id: r.id, order: i })));
      dirty.current = false;
      setIsDirty(false);
    } catch (e) {
      if (!manual) {
        dirty.current = false;
        setIsDirty(false);
      }
      onError(e);
    } finally {
      saving.current = false;
      setIsSaving(false);
    }
  }, [persist, onError, manual]);

  const cancelOrder = useCallback(() => {
    if (saving.current) return;
    const positions = new Map(originalOrder.current.map((id, i) => [id, i]));
    setRows((prev) =>
      [...prev].sort(
        (a, b) =>
          (positions.get(a.id) ?? Infinity) - (positions.get(b.id) ?? Infinity),
      ),
    );
    dirty.current = false;
    setIsDirty(false);
  }, [setRows]);

  return { onMove, onCommit, isDirty, isSaving, cancelOrder };
}
