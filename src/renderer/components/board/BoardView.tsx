import React, { useMemo, useCallback, useEffect, useState } from 'react';
import { Terminal, Plus } from 'lucide-react';
import { BoardHeader } from './BoardHeader';
import { BoardColumn } from './BoardColumn';
import { StageConfigPopover } from './StageConfigPopover';
import { ImportIssuesModal } from './ImportIssuesModal';
import { useBoardDnd } from './useBoardDnd';
import type { Task, TaskStage, Project, GithubIssue } from '../../../shared/types';

type BoardColumnKey = 'backlog' | 'working' | 'review' | 'done';

const BOARD_COLUMNS: {
  key: BoardColumnKey;
  label: string;
  stages: TaskStage[];
  configOptions: { stage: TaskStage; label: string }[];
}[] = [
  {
    key: 'backlog',
    label: 'Backlog',
    stages: ['backlog'],
    configOptions: [{ stage: 'backlog', label: 'Backlog' }],
  },
  {
    key: 'working',
    label: 'Working',
    stages: ['planning', 'implementing'],
    configOptions: [
      { stage: 'planning', label: 'Plan' },
      { stage: 'implementing', label: 'Build' },
    ],
  },
  {
    key: 'review',
    label: 'Review',
    stages: ['review'],
    configOptions: [{ stage: 'review', label: 'Review' }],
  },
  {
    key: 'done',
    label: 'Done',
    stages: ['done'],
    configOptions: [{ stage: 'done', label: 'Done' }],
  },
];

interface BoardViewProps {
  projectName: string;
  project: Project | null;
  tasks: Task[];
  taskActivity: Record<string, 'busy' | 'idle' | 'waiting'>;
  activityChangedAt: Record<string, number>;
  artifactCounts?: Record<string, number>;
  onMoveTask: (taskId: string, stage: TaskStage, index: number) => void;
  onCardClick: (taskId: string) => void;
  onNewTask: () => void;
  onArchiveTask: (taskId: string) => void;
  onDeleteTask: (taskId: string) => void;
  onUpdateStage: (taskId: string, stage: TaskStage) => void;
  onImportIssues?: (issues: GithubIssue[]) => void;
  onQuickAddBacklog?: (name: string, description?: string) => void;
  ghAvailable?: boolean;
}

export function BoardView({
  projectName,
  project,
  tasks,
  taskActivity,
  activityChangedAt,
  onMoveTask,
  onCardClick,
  onNewTask,
  onArchiveTask,
  onDeleteTask,
  onImportIssues,
  artifactCounts = {},
  onQuickAddBacklog,
  ghAvailable = false,
}: BoardViewProps) {
  const [showImportModal, setShowImportModal] = useState(false);

  const existingLinkedIssues = useMemo(() => {
    const set = new Set<number>();
    for (const task of tasks) {
      if (task.linkedIssues) {
        for (const num of task.linkedIssues) {
          set.add(num);
        }
      }
    }
    return set;
  }, [tasks]);

  const [configStage, setConfigStage] = useState<{
    stage: TaskStage;
    label: string;
    rect: DOMRect;
  } | null>(null);

  // Re-render every 60s so relative timestamps stay fresh
  const [, setTick] = useState(0);
  useEffect(() => {
    const interval = setInterval(() => setTick((t) => t + 1), 60_000);
    return () => clearInterval(interval);
  }, []);

  const tasksByStage = useMemo(() => {
    const map: Record<TaskStage, Task[]> = {
      backlog: [],
      planning: [],
      implementing: [],
      review: [],
      done: [],
    };
    for (const task of tasks) {
      const stage = task.stage || 'backlog';
      if (map[stage]) {
        map[stage].push(task);
      } else {
        map.backlog.push(task);
      }
    }
    // Sort each column by stageOrder
    for (const key of Object.keys(map) as TaskStage[]) {
      map[key].sort((a, b) => a.stageOrder - b.stageOrder);
    }
    return map;
  }, [tasks]);

  const taskById = useMemo(() => new Map(tasks.map((task) => [task.id, task])), [tasks]);

  const tasksByColumn = useMemo(() => {
    return {
      backlog: tasksByStage.backlog,
      working: [...tasksByStage.planning, ...tasksByStage.implementing],
      review: tasksByStage.review,
      done: tasksByStage.done,
    } satisfies Record<BoardColumnKey, Task[]>;
  }, [tasksByStage]);

  const handleMove = useCallback(
    (taskId: string, column: BoardColumnKey, visibleIndex: number) => {
      const task = taskById.get(taskId);
      if (!task) return;

      const targetStage: TaskStage =
        column === 'working'
          ? task.stage === 'planning' || task.stage === 'implementing'
            ? task.stage
            : 'planning'
          : column;

      const columnTasks = tasksByColumn[column];
      const boundedIndex = Math.max(0, Math.min(visibleIndex, columnTasks.length));
      const targetIndex =
        column === 'working'
          ? columnTasks.slice(0, boundedIndex).filter((item) => item.stage === targetStage).length
          : boundedIndex;

      onMoveTask(taskId, targetStage, targetIndex);
    },
    [onMoveTask, taskById, tasksByColumn],
  );

  const handleConfigureStage = useCallback((stage: TaskStage, rect: DOMRect) => {
    const label =
      stage === 'planning'
        ? 'Planning'
        : stage === 'implementing'
          ? 'Implementing'
          : stage === 'review'
            ? 'Review'
            : stage === 'done'
              ? 'Done'
              : 'Backlog';
    setConfigStage({ stage, label, rect });
  }, []);

  const { drag, handleDragStart, handleDragOver, handleColumnDragOver, handleDrop, handleDragEnd } =
    useBoardDnd<BoardColumnKey>(handleMove);

  const getTaskSubLabel = useCallback((task: Task) => {
    if (task.stage === 'planning') return 'Planning';
    if (task.stage === 'implementing') return 'Implementing';
    return undefined;
  }, []);

  if (tasks.length === 0) {
    return (
      <div className="h-full flex flex-col bg-background">
        <BoardHeader
          projectName={projectName}
          onNewTask={onNewTask}
          onImportIssues={
            ghAvailable && onImportIssues && project?.path
              ? () => setShowImportModal(true)
              : undefined
          }
        />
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
      <BoardHeader
        projectName={projectName}
        onNewTask={onNewTask}
        onImportIssues={
          ghAvailable && onImportIssues && project?.path
            ? () => setShowImportModal(true)
            : undefined
        }
      />
      <div className="flex-1 overflow-x-auto overflow-y-hidden p-4">
        <div className="flex gap-3 h-full">
          {BOARD_COLUMNS.map(({ key, label, configOptions }) => (
            <BoardColumn
              key={key}
              columnKey={key}
              label={label}
              tasks={tasksByColumn[key]}
              taskActivity={taskActivity}
              activityChangedAt={activityChangedAt}
              artifactCounts={artifactCounts}
              gitRemote={project?.gitRemote}
              getTaskSubLabel={key === 'working' ? getTaskSubLabel : undefined}
              dragTaskId={drag.taskId}
              isDropTarget={drag.taskId !== null && drag.overColumn === key}
              onDragStart={handleDragStart}
              onDragEnd={handleDragEnd}
              onDragOverCard={(e, index) => handleDragOver(e, key, index)}
              onDragOverColumn={(e) => handleColumnDragOver(e, key)}
              onDrop={(e, index) => handleDrop(e, key, index)}
              onCardClick={onCardClick}
              onConfigureStage={project?.path ? handleConfigureStage : undefined}
              configOptions={configOptions}
              onQuickAdd={key === 'backlog' ? onQuickAddBacklog : undefined}
            />
          ))}
        </div>
      </div>

      {/* Stage config popover */}
      {configStage && project?.path && (
        <StageConfigPopover
          stage={configStage.stage}
          label={configStage.label}
          projectPath={project.path}
          anchorRect={configStage.rect}
          onClose={() => setConfigStage(null)}
        />
      )}

      {/* Import issues modal */}
      {showImportModal && project?.path && onImportIssues && (
        <ImportIssuesModal
          projectPath={project.path}
          existingLinkedIssues={existingLinkedIssues}
          onImport={(issues) => {
            onImportIssues(issues);
            setShowImportModal(false);
          }}
          onClose={() => setShowImportModal(false)}
        />
      )}
    </div>
  );
}
