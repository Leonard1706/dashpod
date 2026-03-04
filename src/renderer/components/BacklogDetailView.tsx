import React, { useState, useRef, useCallback, useEffect } from 'react';
import {
  ChevronLeft,
  Play,
  ExternalLink,
  ChevronDown,
  ChevronRight,
  Github,
  Loader2,
  X,
  Image,
} from 'lucide-react';
import type { Project, Task, GithubIssue, Artifact } from '../../shared/types';
import { ArtifactLightbox } from './ArtifactLightbox';

interface BacklogDetailViewProps {
  task: Task;
  project: Project;
  artifacts?: Artifact[];
  onBackToBoard: () => void;
  onStartPlanning: (taskId: string) => void;
  onUpdateName: (taskId: string, name: string) => void;
  onUpdateDescription: (taskId: string, description: string) => void;
  onDeleteArtifact?: (id: string) => void;
}

function issueUrl(remote: string | null, num: number): string | null {
  if (!remote) return null;
  const ssh = remote.match(/git@github\.com:(.+?)(?:\.git)?$/);
  if (ssh) return `https://github.com/${ssh[1]}/issues/${num}`;
  const https = remote.match(/https:\/\/github\.com\/(.+?)(?:\.git)?$/);
  if (https) return `https://github.com/${https[1]}/issues/${num}`;
  return null;
}

function IssueCard({ issue, gitRemote }: { issue: GithubIssue; gitRemote: string | null }) {
  const [expanded, setExpanded] = useState(true);
  const url = issueUrl(gitRemote, issue.number);

  return (
    <div className="border border-border/60 rounded-lg bg-[hsl(var(--surface-1))]">
      <button
        onClick={() => setExpanded(!expanded)}
        className="w-full flex items-start gap-2 px-3 py-2.5 text-left hover:bg-accent/30 transition-colors rounded-lg"
      >
        {expanded ? (
          <ChevronDown size={14} className="text-muted-foreground/60 mt-0.5 flex-shrink-0" />
        ) : (
          <ChevronRight size={14} className="text-muted-foreground/60 mt-0.5 flex-shrink-0" />
        )}
        <div className="flex-1 min-w-0">
          <div className="flex items-center gap-1.5">
            <Github size={12} strokeWidth={2} className="text-muted-foreground/60 flex-shrink-0" />
            <span className="text-[11px] text-muted-foreground/60 font-mono">#{issue.number}</span>
            <span className="text-[13px] font-medium text-foreground truncate">{issue.title}</span>
          </div>
          {issue.labels.length > 0 && (
            <div className="flex items-center gap-1 mt-1">
              {issue.labels.map((label) => (
                <span
                  key={label}
                  className="px-1.5 py-0.5 rounded-full bg-accent text-[10px] text-muted-foreground"
                >
                  {label}
                </span>
              ))}
            </div>
          )}
        </div>
        {url && (
          <a
            href={url}
            onClick={(e) => {
              e.stopPropagation();
              e.preventDefault();
              window.electronAPI.openExternal(url);
            }}
            className="p-1 rounded text-muted-foreground/40 hover:text-foreground transition-colors flex-shrink-0"
            title="Open on GitHub"
          >
            <ExternalLink size={12} />
          </a>
        )}
      </button>
      {expanded && issue.body && (
        <div className="px-3 pb-3 pl-8">
          <div className="text-[12px] text-muted-foreground/70 whitespace-pre-wrap leading-relaxed max-h-[300px] overflow-y-auto">
            {issue.body.slice(0, 2000)}
            {issue.body.length > 2000 && (
              <span className="text-muted-foreground/40">... (truncated)</span>
            )}
          </div>
        </div>
      )}
    </div>
  );
}

export function BacklogDetailView({
  task,
  project,
  artifacts = [],
  onBackToBoard,
  onStartPlanning,
  onUpdateName,
  onUpdateDescription,
  onDeleteArtifact,
}: BacklogDetailViewProps) {
  const [name, setName] = useState(task.name);
  const [description, setDescription] = useState(task.description ?? '');
  const [starting, setStarting] = useState(false);
  const nameTimer = useRef<ReturnType<typeof setTimeout>>();
  const descTimer = useRef<ReturnType<typeof setTimeout>>();

  // Sync when task changes
  useEffect(() => {
    setName(task.name);
    setDescription(task.description ?? '');
  }, [task.id, task.name, task.description]);

  const handleNameChange = useCallback(
    (value: string) => {
      setName(value);
      clearTimeout(nameTimer.current);
      nameTimer.current = setTimeout(() => {
        if (value.trim() && value.trim() !== task.name) {
          onUpdateName(task.id, value.trim());
        }
      }, 500);
    },
    [task.id, task.name, onUpdateName],
  );

  const handleDescriptionChange = useCallback(
    (value: string) => {
      setDescription(value);
      clearTimeout(descTimer.current);
      descTimer.current = setTimeout(() => {
        onUpdateDescription(task.id, value);
      }, 500);
    },
    [task.id, onUpdateDescription],
  );

  const handleStartPlanning = useCallback(() => {
    setStarting(true);
    onStartPlanning(task.id);
  }, [task.id, onStartPlanning]);

  const [fetchedIssues, setFetchedIssues] = useState<GithubIssue[]>([]);
  const [fetching, setFetching] = useState(false);
  const fetchedForTaskRef = useRef<string | null>(null);

  // Auto-fetch issue details when only numbers are available, then persist to DB
  useEffect(() => {
    if (
      task.linkedIssues &&
      task.linkedIssues.length > 0 &&
      !task.linkedIssuesData?.length &&
      !fetching &&
      fetchedForTaskRef.current !== task.id
    ) {
      fetchedForTaskRef.current = task.id;
      setFetching(true);
      Promise.all(
        task.linkedIssues.map((num) =>
          window.electronAPI
            .githubGetIssue(project.path, num)
            .then((resp) => (resp.success && resp.data ? resp.data : null)),
        ),
      ).then((results) => {
        const valid = results.filter((r): r is GithubIssue => r !== null);
        setFetchedIssues(valid);
        setFetching(false);
        // Persist to DB so future visits don't need to re-fetch
        if (valid.length > 0) {
          window.electronAPI.saveTask({
            ...task,
            linkedIssuesData: valid,
          });
        }
      });
    }
  }, [task.id, task.linkedIssues, task.linkedIssuesData, project.path, fetching]);

  // Reset fetched state when switching tasks
  useEffect(() => {
    if (task.linkedIssuesData?.length) {
      setFetchedIssues([]);
      fetchedForTaskRef.current = null;
    }
  }, [task.id, task.linkedIssuesData]);

  const [lightboxIndex, setLightboxIndex] = useState<number | null>(null);

  const issues = task.linkedIssuesData ?? fetchedIssues;

  return (
    <div className="h-full flex flex-col bg-background">
      {/* Header */}
      <div
        className="flex items-center gap-3 px-4 h-10 flex-shrink-0 border-b border-border/60"
        style={{ background: 'hsl(var(--surface-1))' }}
      >
        <button
          onClick={onBackToBoard}
          className="flex items-center gap-0.5 px-1.5 h-[28px] rounded-md text-xs text-muted-foreground hover:text-foreground hover:bg-accent/60 transition-colors -ml-1"
        >
          <ChevronLeft size={14} strokeWidth={1.8} />
          <span>Board</span>
        </button>
        <span className="px-2 py-0.5 rounded-full bg-accent text-muted-foreground text-[10px] font-medium">
          Backlog
        </span>
        <span className="text-[13px] font-medium text-foreground truncate">{task.name}</span>
      </div>

      {/* Content */}
      <div className="flex-1 overflow-y-auto">
        <div className="max-w-2xl mx-auto px-6 py-6 space-y-6">
          {/* Editable name */}
          <div>
            <label className="block text-[11px] font-medium text-muted-foreground/60 uppercase tracking-wider mb-1.5">
              Task name
            </label>
            <input
              type="text"
              value={name}
              onChange={(e) => handleNameChange(e.target.value)}
              className="w-full text-lg font-semibold text-foreground bg-transparent border-b border-transparent hover:border-border/60 focus:border-primary/60 focus:outline-none pb-1 transition-colors"
              placeholder="Task name"
            />
          </div>

          {/* Description */}
          <div>
            <label className="block text-[11px] font-medium text-muted-foreground/60 uppercase tracking-wider mb-1.5">
              Description & Context
            </label>
            <textarea
              value={description}
              onChange={(e) => handleDescriptionChange(e.target.value)}
              rows={5}
              className="w-full text-[13px] text-foreground bg-[hsl(var(--surface-1))] border border-border/60 rounded-lg px-3 py-2.5 focus:border-primary/60 focus:outline-none resize-y placeholder:text-muted-foreground/40 leading-relaxed"
              placeholder="Add notes, context, or instructions for the agent..."
            />
          </div>

          {/* Artifacts */}
          {artifacts.length > 0 && (
            <div>
              <label className="block text-[11px] font-medium text-muted-foreground/60 uppercase tracking-wider mb-1.5">
                Artifacts
              </label>
              <div className="grid grid-cols-3 gap-2">
                {artifacts.map((artifact, i) => (
                  <div
                    key={artifact.id}
                    className="group relative rounded-lg overflow-hidden border border-border/60 bg-[hsl(var(--surface-1))] cursor-pointer hover:border-border transition-colors"
                    onClick={() => setLightboxIndex(i)}
                  >
                    {artifact.thumbnailPath || artifact.mimeType?.startsWith('image/') ? (
                      <img
                        src={`dash-artifact://${artifact.thumbnailPath || artifact.filePath}`}
                        alt={artifact.name}
                        className="w-full h-24 object-cover"
                        draggable={false}
                      />
                    ) : (
                      <div className="w-full h-24 flex items-center justify-center bg-accent/30">
                        <Image size={24} className="text-muted-foreground/30" />
                      </div>
                    )}
                    <div className="px-2 py-1.5">
                      <p className="text-[11px] text-foreground truncate">{artifact.name}</p>
                      <p className="text-[9px] text-muted-foreground/40">{artifact.type}</p>
                    </div>
                    {onDeleteArtifact && (
                      <button
                        onClick={(e) => {
                          e.stopPropagation();
                          onDeleteArtifact(artifact.id);
                        }}
                        className="absolute top-1 right-1 p-1 rounded bg-black/60 text-white/70 hover:text-white opacity-0 group-hover:opacity-100 transition-opacity"
                        title="Delete artifact"
                      >
                        <X size={12} />
                      </button>
                    )}
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* Linked Issues */}
          {issues.length > 0 && (
            <div>
              <label className="block text-[11px] font-medium text-muted-foreground/60 uppercase tracking-wider mb-1.5">
                Linked Issues
              </label>
              <div className="space-y-2">
                {issues.map((issue) => (
                  <IssueCard key={issue.number} issue={issue} gitRemote={project.gitRemote} />
                ))}
              </div>
            </div>
          )}

          {/* Loading state while fetching issue details */}
          {issues.length === 0 && fetching && (
            <div>
              <label className="block text-[11px] font-medium text-muted-foreground/60 uppercase tracking-wider mb-1.5">
                Linked Issues
              </label>
              <div className="flex items-center gap-2 text-[12px] text-muted-foreground/50">
                <Loader2 size={14} className="animate-spin" />
                Loading issue details...
              </div>
            </div>
          )}
        </div>
      </div>

      {/* Footer CTA */}
      <div
        className="flex-shrink-0 border-t border-border/60 px-6 py-3"
        style={{ background: 'hsl(var(--surface-1))' }}
      >
        <div className="max-w-2xl mx-auto flex items-center justify-between">
          <p className="text-[12px] text-muted-foreground/50">
            {task.description || issues.length > 0
              ? 'Context will be included in the agent prompt'
              : 'Add a description or notes to provide context to the agent'}
          </p>
          <button
            onClick={handleStartPlanning}
            disabled={starting}
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-primary text-primary-foreground text-[13px] font-medium hover:bg-primary/90 transition-colors disabled:opacity-50"
          >
            {starting ? (
              <Loader2 size={14} strokeWidth={2} className="animate-spin" />
            ) : (
              <Play size={14} strokeWidth={2} />
            )}
            Start Planning
          </button>
        </div>
      </div>

      {lightboxIndex !== null && artifacts.length > 0 && (
        <ArtifactLightbox
          artifacts={artifacts}
          currentIndex={lightboxIndex}
          onClose={() => setLightboxIndex(null)}
          onNavigate={setLightboxIndex}
        />
      )}
    </div>
  );
}
