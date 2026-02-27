import React, { useMemo, useCallback } from 'react';
import { BoardHeader } from './BoardHeader';
import { BoardColumn } from './BoardColumn';
import { useBoardDnd } from './useBoardDnd';
import { TASK_STAGES } from '../../../shared/types';
import type { Task, TaskStage } from '../../../shared/types';

interface BoardViewProps {
  projectName: string;
  tasks: Task[];
  taskActivity: Record<string, 'busy' | 'idle' | 'waiting'>;
  viewMode: 'list' | 'board';
  onViewModeChange: (mode: 'list' | 'board') => void;
  onMoveTask: (taskId: string, stage: TaskStage, index: number) => void;
  onCardClick: (taskId: string) => void;
}

export function BoardView({
  projectName,
  tasks,
  taskActivity,
  viewMode,
  onViewModeChange,
  onMoveTask,
  onCardClick,
}: BoardViewProps) {
  const tasksByStage = useMemo(() => {
    const map: Record<TaskStage, Task[]> = {
      planning: [],
      needs_clarification: [],
      implementing: [],
      reviewing: [],
      deployed: [],
    };
    for (const task of tasks) {
      const stage = task.stage || 'planning';
      if (map[stage]) {
        map[stage].push(task);
      } else {
        map.planning.push(task);
      }
    }
    // Sort each column by stageOrder
    for (const key of Object.keys(map) as TaskStage[]) {
      map[key].sort((a, b) => a.stageOrder - b.stageOrder);
    }
    return map;
  }, [tasks]);

  const handleMove = useCallback(
    (taskId: string, stage: TaskStage, index: number) => {
      onMoveTask(taskId, stage, index);
    },
    [onMoveTask],
  );

  const { drag, handleDragStart, handleDragOver, handleColumnDragOver, handleDrop, handleDragEnd } =
    useBoardDnd(handleMove);

  return (
    <div className="h-full flex flex-col bg-background">
      <BoardHeader
        projectName={projectName}
        viewMode={viewMode}
        onViewModeChange={onViewModeChange}
      />
      <div className="flex-1 overflow-x-auto overflow-y-hidden p-4">
        <div className="flex gap-3 h-full">
          {TASK_STAGES.map(({ key, label }) => (
            <BoardColumn
              key={key}
              stage={key}
              label={label}
              tasks={tasksByStage[key]}
              taskActivity={taskActivity}
              dragTaskId={drag.taskId}
              isDropTarget={drag.taskId !== null && drag.overColumn === key}
              onDragStart={handleDragStart}
              onDragEnd={handleDragEnd}
              onDragOverCard={(e, index) => handleDragOver(e, key, index)}
              onDragOverColumn={(e) => handleColumnDragOver(e, key)}
              onDrop={(e, index) => handleDrop(e, key, index)}
              onCardClick={onCardClick}
            />
          ))}
        </div>
      </div>
    </div>
  );
}
