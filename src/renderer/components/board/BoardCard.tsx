import React from 'react';
import { GitBranch, Github, Paperclip } from 'lucide-react';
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

function issueUrl(gitRemote: string, issueNumber: number): string | null {
  // "https://github.com/owner/repo.git" → "https://github.com/owner/repo/issues/1"
  const match = gitRemote.match(/github\.com[/:]([^/]+\/[^/.]+)/);
  if (!match) return null;
  return `https://github.com/${match[1]}/issues/${issueNumber}`;
}

interface BoardCardProps {
  task: Task;
  activity?: 'busy' | 'idle' | 'waiting';
  activityChangedAt?: number;
  gitRemote?: string | null;
  artifactCount?: number;
  subLabel?: string;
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
  gitRemote,
  artifactCount = 0,
  subLabel,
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
        <div className="flex items-start gap-2">
          <p className="text-[13px] font-medium text-foreground truncate flex-1 min-w-0">
            {task.name}
          </p>
          {subLabel && (
            <span className="px-1.5 py-0.5 rounded-full bg-accent/70 text-[9px] font-medium uppercase tracking-wide text-muted-foreground/80 flex-shrink-0">
              {subLabel}
            </span>
          )}
        </div>
        {task.branch && (
          <div className="flex items-center gap-1.5 mt-1">
            <GitBranch size={11} strokeWidth={1.8} className="text-muted-foreground/60" />
            <span className="text-[11px] font-mono text-muted-foreground/60 truncate">
              {task.branch}
            </span>
          </div>
        )}
        {task.description && (
          <p className="text-[11px] text-muted-foreground/50 mt-1 line-clamp-2">
            {task.description}
          </p>
        )}
        {task.linkedIssues && task.linkedIssues.length > 0 && (
          <div className="flex items-center gap-1 mt-1.5">
            {task.linkedIssues.map((num) => {
              const url = gitRemote ? issueUrl(gitRemote, num) : null;
              if (url) {
                return (
                  <a
                    key={num}
                    href={url}
                    onClick={(e) => {
                      e.stopPropagation();
                      e.preventDefault();
                      window.electronAPI.openExternal(url);
                    }}
                    className="inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded-full bg-primary/10 text-primary text-[10px] font-medium hover:bg-primary/20 transition-colors"
                    title={`Open issue #${num} on GitHub`}
                  >
                    <Github size={9} strokeWidth={2} />#{num}
                  </a>
                );
              }
              return (
                <span
                  key={num}
                  className="px-1.5 py-0.5 rounded-full bg-primary/10 text-primary text-[10px] font-medium"
                >
                  #{num}
                </span>
              );
            })}
          </div>
        )}
        {task.summary && (
          <p className="text-[11px] text-muted-foreground/50 mt-1.5 whitespace-pre-wrap">
            {task.summary}
          </p>
        )}
        {artifactCount > 0 && (
          <div className="flex items-center gap-1 mt-1.5">
            <Paperclip size={10} strokeWidth={1.8} className="text-muted-foreground/40" />
            <span className="text-[10px] text-muted-foreground/40">
              {artifactCount} {artifactCount === 1 ? 'artifact' : 'artifacts'}
            </span>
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
