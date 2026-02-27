import { useState, useCallback, useRef } from 'react';
import type { TaskStage } from '../../../shared/types';

export interface DragState {
  taskId: string | null;
  overColumn: TaskStage | null;
  overIndex: number | null;
}

export function useBoardDnd(onMove: (taskId: string, stage: TaskStage, index: number) => void) {
  const [drag, setDrag] = useState<DragState>({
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

  const handleDragOver = useCallback((e: React.DragEvent, column: TaskStage, index: number) => {
    e.preventDefault();
    e.dataTransfer.dropEffect = 'move';
    const cur = dragRef.current;
    if (cur.overColumn !== column || cur.overIndex !== index) {
      setDrag((prev) => ({ ...prev, overColumn: column, overIndex: index }));
    }
  }, []);

  const handleColumnDragOver = useCallback((e: React.DragEvent, column: TaskStage) => {
    e.preventDefault();
    e.dataTransfer.dropEffect = 'move';
    const cur = dragRef.current;
    if (cur.overColumn !== column) {
      setDrag((prev) => ({ ...prev, overColumn: column, overIndex: null }));
    }
  }, []);

  const handleDrop = useCallback(
    (e: React.DragEvent, column: TaskStage, index: number) => {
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
