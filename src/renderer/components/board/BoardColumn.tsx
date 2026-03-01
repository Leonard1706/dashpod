import React from 'react';
import { Settings2 } from 'lucide-react';
import { BoardCard } from './BoardCard';
import type { Task, TaskStage } from '../../../shared/types';

interface BoardColumnProps {
  stage: TaskStage;
  label: string;
  tasks: Task[];
  taskActivity: Record<string, 'busy' | 'idle' | 'waiting'>;
  activityChangedAt: Record<string, number>;
  gitRemote?: string | null;
  dragTaskId: string | null;
  isDropTarget: boolean;
  onDragStart: (e: React.DragEvent, taskId: string) => void;
  onDragEnd: () => void;
  onDragOverCard: (e: React.DragEvent, index: number) => void;
  onDragOverColumn: (e: React.DragEvent) => void;
  onDrop: (e: React.DragEvent, index: number) => void;
  onCardClick: (taskId: string) => void;
  onConfigureStage?: (stage: TaskStage, rect: DOMRect) => void;
}

export function BoardColumn({
  stage,
  label,
  tasks,
  taskActivity,
  activityChangedAt,
  gitRemote,
  dragTaskId,
  isDropTarget,
  onDragStart,
  onDragEnd,
  onDragOverCard,
  onDragOverColumn,
  onDrop,
  onCardClick,
  onConfigureStage,
}: BoardColumnProps) {
  return (
    <div
      className={`flex flex-col min-w-[240px] w-[280px] flex-shrink-0 rounded-xl border transition-colors ${
        isDropTarget
          ? 'border-primary/40 bg-primary/[0.03]'
          : 'border-border/40 bg-[hsl(var(--surface-0))]'
      }`}
      onDragOver={(e) => onDragOverColumn(e)}
      onDrop={(e) => onDrop(e, tasks.length)}
    >
      <div className="flex items-center gap-2 px-3 py-2.5 border-b border-border/40 group">
        <span className="text-[12px] font-semibold text-foreground/80 uppercase tracking-wider">
          {label}
        </span>
        <span className="text-[11px] text-muted-foreground/50 font-medium">{tasks.length}</span>
        {onConfigureStage && (
          <button
            onClick={(e) => {
              const rect = (e.currentTarget as HTMLElement).getBoundingClientRect();
              onConfigureStage(stage, rect);
            }}
            className="ml-auto p-0.5 rounded text-muted-foreground/30 hover:text-foreground hover:bg-accent/60 transition-colors opacity-0 group-hover:opacity-100"
            title="Configure stage prompt"
          >
            <Settings2 size={12} strokeWidth={1.8} />
          </button>
        )}
      </div>

      <div className="flex-1 overflow-y-auto p-2 space-y-2 min-h-[60px]">
        {tasks.map((task, index) => (
          <div
            key={task.id}
            onDrop={(e) => {
              e.stopPropagation();
              onDrop(e, index);
            }}
          >
            <BoardCard
              task={task}
              activity={taskActivity[task.id]}
              activityChangedAt={activityChangedAt[task.id]}
              gitRemote={gitRemote}
              isDragging={dragTaskId === task.id}
              onDragStart={(e) => onDragStart(e, task.id)}
              onDragEnd={onDragEnd}
              onDragOver={(e) => onDragOverCard(e, index)}
              onClick={() => onCardClick(task.id)}
            />
          </div>
        ))}
      </div>
    </div>
  );
}
