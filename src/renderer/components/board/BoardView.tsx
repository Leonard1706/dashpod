import React, { useMemo, useCallback, useEffect, useState } from 'react';
import { Terminal, Plus } from 'lucide-react';
import { BoardHeader } from './BoardHeader';
import { BoardColumn } from './BoardColumn';
import { useBoardDnd } from './useBoardDnd';
import { TASK_STAGES } from '../../../shared/types';
import type { Task, TaskStage } from '../../../shared/types';

interface BoardViewProps {
  projectName: string;
  tasks: Task[];
  taskActivity: Record<string, 'busy' | 'idle' | 'waiting'>;
  activityChangedAt: Record<string, number>;
  onMoveTask: (taskId: string, stage: TaskStage, index: number) => void;
  onCardClick: (taskId: string) => void;
  onNewTask: () => void;
}

export function BoardView({
  projectName,
  tasks,
  taskActivity,
  activityChangedAt,
  onMoveTask,
  onCardClick,
  onNewTask,
}: BoardViewProps) {
  // Re-render every 60s so relative timestamps stay fresh
  const [, setTick] = useState(0);
  useEffect(() => {
    const interval = setInterval(() => setTick((t) => t + 1), 60_000);
    return () => clearInterval(interval);
  }, []);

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

  if (tasks.length === 0) {
    return (
      <div className="h-full flex flex-col bg-background">
        <BoardHeader projectName={projectName} onNewTask={onNewTask} />
        <div className="flex-1 flex items-center justify-center">
          <div className="text-center animate-fade-in">
            <div className="w-14 h-14 rounded-2xl bg-accent/60 flex items-center justify-center mx-auto mb-4">
              <Terminal size={22} className="text-muted-foreground/40" strokeWidth={1.5} />
            </div>
            <h2 className="text-[15px] font-semibold text-foreground/80 mb-1.5">No tasks yet</h2>
            <p className="text-[13px] text-muted-foreground/60 mb-4">
              Create a task to start a Claude session
            </p>
            <button
              onClick={onNewTask}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-primary/10 text-primary text-[13px] font-medium hover:bg-primary/20 transition-colors"
            >
              <Plus size={14} strokeWidth={1.8} />
              New Task
            </button>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="h-full flex flex-col bg-background">
      <BoardHeader projectName={projectName} onNewTask={onNewTask} />
      <div className="flex-1 overflow-x-auto overflow-y-hidden p-4">
        <div className="flex gap-3 h-full">
          {TASK_STAGES.map(({ key, label }) => (
            <BoardColumn
              key={key}
              stage={key}
              label={label}
              tasks={tasksByStage[key]}
              taskActivity={taskActivity}
              activityChangedAt={activityChangedAt}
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
