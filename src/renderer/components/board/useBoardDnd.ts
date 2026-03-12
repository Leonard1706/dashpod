import { useState, useCallback, useRef } from 'react';

export interface DragState<TColumn extends string = string> {
  taskId: string | null;
  overColumn: TColumn | null;
  overIndex: number | null;
}

export function useBoardDnd<TColumn extends string>(
  onMove: (taskId: string, stage: TColumn, index: number) => void,
) {
  const [drag, setDrag] = useState<DragState<TColumn>>({
    taskId: null,
    overColumn: null,
    overIndex: null,
  });
  const dragRef = useRef(drag);
  dragRef.current = drag;

  const handleDragStart = useCallback((e: React.DragEvent, taskId: string) => {
    e.dataTransfer.effectAllowed = 'move';
    e.dataTransfer.setData('text/plain', taskId);
    setDrag({ taskId, overColumn: null, overIndex: null });
  }, []);

  const handleDragOver = useCallback((e: React.DragEvent, column: TColumn, index: number) => {
    e.preventDefault();
    e.dataTransfer.dropEffect = 'move';
    const cur = dragRef.current;
    if (cur.overColumn !== column || cur.overIndex !== index) {
      setDrag((prev) => ({ ...prev, overColumn: column, overIndex: index }));
    }
  }, []);

  const handleColumnDragOver = useCallback((e: React.DragEvent, column: TColumn) => {
    e.preventDefault();
    e.dataTransfer.dropEffect = 'move';
    const cur = dragRef.current;
    if (cur.overColumn !== column) {
      setDrag((prev) => ({ ...prev, overColumn: column, overIndex: null }));
    }
  }, []);

  const handleDrop = useCallback(
    (e: React.DragEvent, column: TColumn, index: number) => {
      e.preventDefault();
      const taskId = e.dataTransfer.getData('text/plain');
      if (taskId) {
        onMove(taskId, column, index);
      }
      setDrag({ taskId: null, overColumn: null, overIndex: null });
    },
    [onMove],
  );

  const handleDragEnd = useCallback(() => {
    setDrag({ taskId: null, overColumn: null, overIndex: null });
  }, []);

  return {
    drag,
    handleDragStart,
    handleDragOver,
    handleColumnDragOver,
    handleDrop,
    handleDragEnd,
  };
}
