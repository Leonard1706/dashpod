import React from 'react';
import { Plus } from 'lucide-react';

interface BoardHeaderProps {
  projectName: string;
  onNewTask: () => void;
}

export function BoardHeader({ projectName, onNewTask }: BoardHeaderProps) {
  return (
    <div
      className="flex items-center gap-3 px-4 h-10 flex-shrink-0 border-b border-border/60"
      style={{ background: 'hsl(var(--surface-1))' }}
    >
      <span className="text-[13px] font-medium text-foreground">{projectName}</span>
      <button
        onClick={onNewTask}
        className="ml-auto flex items-center gap-1.5 px-2.5 h-[28px] rounded-md text-xs font-medium text-muted-foreground hover:text-foreground hover:bg-accent/60 transition-colors"
      >
        <Plus size={14} strokeWidth={1.8} />
        New Task
      </button>
    </div>
  );
}
