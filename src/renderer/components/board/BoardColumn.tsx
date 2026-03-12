import React, { useState, useRef, useEffect } from 'react';
import { Settings2, Plus, X } from 'lucide-react';
import { BoardCard } from './BoardCard';
import type { Task, TaskStage } from '../../../shared/types';

interface BoardColumnProps {
  columnKey: string;
  label: string;
  tasks: Task[];
  taskActivity: Record<string, 'busy' | 'idle' | 'waiting'>;
  activityChangedAt: Record<string, number>;
  artifactCounts?: Record<string, number>;
  gitRemote?: string | null;
  getTaskSubLabel?: (task: Task) => string | undefined;
  dragTaskId: string | null;
  isDropTarget: boolean;
  onDragStart: (e: React.DragEvent, taskId: string) => void;
  onDragEnd: () => void;
  onDragOverCard: (e: React.DragEvent, index: number) => void;
  onDragOverColumn: (e: React.DragEvent) => void;
  onDrop: (e: React.DragEvent, index: number) => void;
  onCardClick: (taskId: string) => void;
  onConfigureStage?: (stage: TaskStage, rect: DOMRect) => void;
  configOptions?: { stage: TaskStage; label: string }[];
  onQuickAdd?: (name: string, description?: string) => void;
}

export function BoardColumn({
  columnKey,
  label,
  tasks,
  taskActivity,
  activityChangedAt,
  artifactCounts = {},
  gitRemote,
  getTaskSubLabel,
  dragTaskId,
  isDropTarget,
  onDragStart,
  onDragEnd,
  onDragOverCard,
  onDragOverColumn,
  onDrop,
  onCardClick,
  onConfigureStage,
  configOptions = [],
  onQuickAdd,
}: BoardColumnProps) {
  const [quickAddOpen, setQuickAddOpen] = useState(false);
  const [quickAddName, setQuickAddName] = useState('');
  const [quickAddDesc, setQuickAddDesc] = useState('');
  const quickAddInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (quickAddOpen) {
      quickAddInputRef.current?.focus();
    }
  }, [quickAddOpen]);

  function handleQuickAddSubmit() {
    if (quickAddName.trim() && onQuickAdd) {
      onQuickAdd(quickAddName.trim(), quickAddDesc.trim() || undefined);
      setQuickAddName('');
      setQuickAddDesc('');
      setQuickAddOpen(false);
    }
  }

  function handleQuickAddKeyDown(e: React.KeyboardEvent) {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault();
      handleQuickAddSubmit();
    }
    if (e.key === 'Escape') {
      setQuickAddOpen(false);
      setQuickAddName('');
      setQuickAddDesc('');
    }
  }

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
        {onConfigureStage && configOptions.length > 0 && (
          <div className="ml-auto flex items-center gap-1 opacity-0 group-hover:opacity-100 transition-opacity">
            {configOptions.length === 1 ? (
              <button
                onClick={(e) => {
                  const rect = (e.currentTarget as HTMLElement).getBoundingClientRect();
                  onConfigureStage(configOptions[0].stage, rect);
                }}
                className="p-0.5 rounded text-muted-foreground/30 hover:text-foreground hover:bg-accent/60 transition-colors"
                title={`Configure ${configOptions[0].label.toLowerCase()} prompt`}
              >
                <Settings2 size={12} strokeWidth={1.8} />
              </button>
            ) : (
              configOptions.map((option) => (
                <button
                  key={option.stage}
                  onClick={(e) => {
                    const rect = (e.currentTarget as HTMLElement).getBoundingClientRect();
                    onConfigureStage(option.stage, rect);
                  }}
                  className="px-1.5 py-0.5 rounded text-[9px] font-medium uppercase tracking-wide text-muted-foreground/50 hover:text-foreground hover:bg-accent/60 transition-colors"
                  title={`Configure ${option.label.toLowerCase()} prompt`}
                >
                  {option.label}
                </button>
              ))
            )}
          </div>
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
              artifactCount={artifactCounts[task.id] ?? 0}
              subLabel={getTaskSubLabel?.(task)}
              isDragging={dragTaskId === task.id}
              onDragStart={(e) => onDragStart(e, task.id)}
              onDragEnd={onDragEnd}
              onDragOver={(e) => onDragOverCard(e, index)}
              onClick={() => onCardClick(task.id)}
            />
          </div>
        ))}

        {/* Quick-add form for backlog column */}
        {columnKey === 'backlog' && onQuickAdd && (
          <>
            {quickAddOpen ? (
              <div className="rounded-lg border border-primary/40 bg-[hsl(var(--surface-1))] p-2.5 space-y-2">
                <input
                  ref={quickAddInputRef}
                  type="text"
                  value={quickAddName}
                  onChange={(e) => setQuickAddName(e.target.value)}
                  onKeyDown={handleQuickAddKeyDown}
                  placeholder="Task name"
                  className="w-full text-[13px] text-foreground bg-transparent border-none outline-none placeholder:text-muted-foreground/40 font-medium"
                />
                <textarea
                  value={quickAddDesc}
                  onChange={(e) => setQuickAddDesc(e.target.value)}
                  onKeyDown={handleQuickAddKeyDown}
                  rows={2}
                  placeholder="Description (optional)"
                  className="w-full text-[12px] text-foreground bg-background/50 border border-border/40 rounded px-2 py-1.5 outline-none placeholder:text-muted-foreground/30 resize-none"
                />
                <div className="flex items-center gap-1.5 justify-end">
                  <button
                    onClick={() => {
                      setQuickAddOpen(false);
                      setQuickAddName('');
                      setQuickAddDesc('');
                    }}
                    className="p-1 rounded text-muted-foreground/50 hover:text-foreground hover:bg-accent/60 transition-colors"
                  >
                    <X size={14} />
                  </button>
                  <button
                    onClick={handleQuickAddSubmit}
                    disabled={!quickAddName.trim()}
                    className="px-2.5 py-1 rounded text-[11px] font-medium bg-primary text-primary-foreground hover:bg-primary/90 disabled:opacity-30 transition-colors"
                  >
                    Add
                  </button>
                </div>
              </div>
            ) : (
              <button
                onClick={() => setQuickAddOpen(true)}
                className="w-full flex items-center gap-1.5 px-3 py-2 rounded-lg text-[12px] text-muted-foreground/50 hover:text-foreground hover:bg-accent/40 transition-colors"
              >
                <Plus size={14} strokeWidth={1.8} />
                Add task
              </button>
            )}
          </>
        )}
      </div>
    </div>
  );
}
