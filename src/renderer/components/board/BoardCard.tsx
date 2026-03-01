import React from 'react';
import { GitBranch } from 'lucide-react';
import type { Task } from '../../../shared/types';

function formatRelativeTime(timestamp: number): string {
  const seconds = Math.floor((Date.now() - timestamp) / 1000);
  if (seconds < 5) return 'just now';
  if (seconds < 60) return `${seconds}s ago`;
  const minutes = Math.floor(seconds / 60);
  if (minutes < 60) return `${minutes}m ago`;
  const hours = Math.floor(minutes / 60);
  if (hours < 24) return `${hours}h ago`;
  return `${Math.floor(hours / 24)}d ago`;
}

interface BoardCardProps {
  task: Task;
  activity?: 'busy' | 'idle' | 'waiting';
  activityChangedAt?: number;
  isDragging: boolean;
  onDragStart: (e: React.DragEvent) => void;
  onDragEnd: () => void;
  onDragOver: (e: React.DragEvent) => void;
  onClick: () => void;
}

export function BoardCard({
  task,
  activity,
  activityChangedAt,
  isDragging,
  onDragStart,
  onDragEnd,
  onDragOver,
  onClick,
}: BoardCardProps) {
  const activityLabel =
    activity === 'busy'
      ? 'Working'
      : activity === 'idle'
        ? 'Idle'
        : activity === 'waiting'
          ? 'Waiting'
          : 'No session';

  const dotClass =
    activity === 'waiting'
      ? 'bg-orange-500'
      : activity === 'busy'
        ? 'bg-amber-400 animate-pulse'
        : activity === 'idle'
          ? 'bg-green-400'
          : 'bg-muted-foreground/20';

  return (
    <div
      draggable
      onDragStart={onDragStart}
      onDragEnd={onDragEnd}
      onDragOver={onDragOver}
      onClick={onClick}
      className={`group rounded-lg border border-border/60 bg-[hsl(var(--surface-1))] cursor-grab active:cursor-grabbing transition-all hover:border-border ${
        isDragging ? 'opacity-50 scale-[0.98]' : ''
      }`}
    >
      <div className="px-3 py-2.5">
        <p className="text-[13px] font-medium text-foreground truncate">{task.name}</p>
        <div className="flex items-center gap-1.5 mt-1">
          <GitBranch size={11} strokeWidth={1.8} className="text-muted-foreground/60" />
          <span className="text-[11px] font-mono text-muted-foreground/60 truncate">
            {task.branch}
          </span>
        </div>
        {task.linkedIssues && task.linkedIssues.length > 0 && (
          <div className="flex items-center gap-1 mt-1.5">
            {task.linkedIssues.map((num) => (
              <span
                key={num}
                className="px-1.5 py-0.5 rounded-full bg-primary/10 text-primary text-[10px] font-medium"
              >
                #{num}
              </span>
            ))}
          </div>
        )}
      </div>
      <div className="flex items-center gap-2 px-3 py-2 border-t border-border/40">
        <span className={`w-2 h-2 rounded-full flex-shrink-0 ${dotClass}`} />
        <span className="text-[11px] text-muted-foreground/70">{activityLabel}</span>
        {activityChangedAt && (
          <span className="text-[10px] text-muted-foreground/40 ml-auto">
            {formatRelativeTime(activityChangedAt)}
          </span>
        )}
      </div>
    </div>
  );
}
