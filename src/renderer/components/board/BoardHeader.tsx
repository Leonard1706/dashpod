import React from 'react';
import { LayoutGrid, List } from 'lucide-react';

interface BoardHeaderProps {
  projectName: string;
  viewMode: 'list' | 'board';
  onViewModeChange: (mode: 'list' | 'board') => void;
}

export function BoardHeader({ projectName, viewMode, onViewModeChange }: BoardHeaderProps) {
  return (
    <div
      className="flex items-center gap-3 px-4 h-10 flex-shrink-0 border-b border-border/60"
      style={{ background: 'hsl(var(--surface-1))' }}
    >
      <span className="text-[13px] font-medium text-foreground">{projectName}</span>
      <div className="ml-auto flex items-center gap-0.5 rounded-md border border-border/60 p-0.5">
        <button
          onClick={() => onViewModeChange('list')}
          className={`p-1 rounded transition-colors ${
            viewMode === 'list'
              ? 'bg-accent text-foreground'
              : 'text-muted-foreground/50 hover:text-foreground'
          }`}
          title="List view"
        >
          <List size={14} strokeWidth={1.8} />
        </button>
        <button
          onClick={() => onViewModeChange('board')}
          className={`p-1 rounded transition-colors ${
            viewMode === 'board'
              ? 'bg-accent text-foreground'
              : 'text-muted-foreground/50 hover:text-foreground'
          }`}
          title="Board view"
        >
          <LayoutGrid size={14} strokeWidth={1.8} />
        </button>
      </div>
    </div>
  );
}
