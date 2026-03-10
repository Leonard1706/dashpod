import React, { useState, useEffect, useCallback, useRef } from 'react';
import {
  PanelGroup,
  Panel,
  PanelResizeHandle,
  type ImperativePanelHandle,
} from 'react-resizable-panels';
import { LeftSidebar } from './components/LeftSidebar';
import { MainContent } from './components/MainContent';
import { FileChangesPanel } from './components/FileChangesPanel';
import { ShellDrawerWrapper } from './components/ShellDrawerWrapper';
import { DiffViewer } from './components/DiffViewer';
import { CommitGraphModal } from './components/CommitGraph/CommitGraphModal';
import { TaskModal } from './components/TaskModal';
import { AddProjectModal } from './components/AddProjectModal';
import { DeleteTaskModal } from './components/DeleteTaskModal';
import { RemoteControlModal } from './components/RemoteControlModal';
import { SettingsModal } from './components/SettingsModal';
import { BoardView } from './components/board/BoardView';
import { ToastContainer } from './components/Toast';
import type {
  Project,
  Task,
  TaskStage,
  GitStatus,
  DiffResult,
  GithubIssue,
  RemoteControlState,
  Artifact,
} from '../shared/types';
import { loadKeybindings, saveKeybindings, matchesBinding } from './keybindings';
import type { KeyBindingMap } from './keybindings';
import { sessionRegistry } from './terminal/SessionRegistry';
import { playNotificationSound, playPeonSound } from './sounds';
import type { NotificationSound } from './sounds';

const GIT_POLL_INTERVAL = 5000;

export function App() {
  const [projects, setProjects] = useState<Project[]>([]);
  const [activeProjectId, setActiveProjectId] = useState<string | null>(() =>
    localStorage.getItem('activeProjectId'),
  );
  const [tasksByProject, setTasksByProject] = useState<Record<string, Task[]>>({});
  const [activeTaskId, setActiveTaskId] = useState<string | null>(() =>
    localStorage.getItem('activeTaskId'),
  );
  const [activityChangedAt, setActivityChangedAt] = useState<Record<string, number>>({});
  const [showTaskModal, setShowTaskModal] = useState(false);
  const [taskModalProjectId, setTaskModalProjectId] = useState<string | null>(null);
  const [showAddProjectModal, setShowAddProjectModal] = useState(false);
  const [cloneStatus, setCloneStatus] = useState<{ loading: boolean; error: string | null }>({
    loading: false,
    error: null,
  });
  const [deleteTaskTarget, setDeleteTaskTarget] = useState<Task | null>(null);
  const [showSettings, setShowSettings] = useState(false);
  const [theme, setTheme] = useState<'light' | 'dark'>(() => {
    return (localStorage.getItem('theme') as 'light' | 'dark') || 'dark';
  });
  const [diffContextLines, setDiffContextLines] = useState<number | null>(() => {
    const stored = localStorage.getItem('diffContextLines');
    if (stored === null || stored === 'null') return null; // null = full file
    return parseInt(stored, 10) || 3;
  });
  const [keybindings, setKeybindings] = useState<KeyBindingMap>(loadKeybindings);
  const [notificationSound, setNotificationSound] = useState<NotificationSound>(() => {
    return (localStorage.getItem('notificationSound') as NotificationSound) || 'off';
  });
  const [desktopNotification, setDesktopNotification] = useState(() => {
    return localStorage.getItem('desktopNotification') === 'true';
  });
  const [shellDrawerEnabled, setShellDrawerEnabled] = useState(() => {
    const stored = localStorage.getItem('shellDrawerEnabled');
    return stored === null ? true : stored === 'true';
  });
  const [shellDrawerCollapsed, setShellDrawerCollapsed] = useState(() => {
    return localStorage.getItem('shellDrawerCollapsed') === 'true';
  });
  const [shellDrawerPosition, setShellDrawerPosition] = useState<'left' | 'main' | 'right'>(() => {
    return (localStorage.getItem('shellDrawerPosition') as 'left' | 'main' | 'right') || 'right';
  });
  const [terminalTheme, setTerminalTheme] = useState(() => {
    return localStorage.getItem('terminalTheme') || 'default';
  });
  const [commitAttribution, setCommitAttribution] = useState<string | undefined>(() => {
    const stored = localStorage.getItem('commitAttribution');
    if (stored === null) return undefined; // "default" — key absent
    return stored; // '' for "none", or custom text
  });
  // Sync desktop notification settings to main process
  useEffect(() => {
    window.electronAPI.setDesktopNotification?.({
      enabled: desktopNotification,
    });
  }, [desktopNotification]);
  // Sync commit attribution to main process
  useEffect(() => {
    window.electronAPI.setCommitAttribution?.(commitAttribution);
  }, [commitAttribution]);

  // GitHub availability — checked once on mount
  const [ghAvailable, setGhAvailable] = useState(false);
  useEffect(() => {
    window.electronAPI.githubCheckAvailable().then((resp) => {
      if (resp.success && resp.data) setGhAvailable(true);
    });
  }, []);

  // Activity state — keys are PTY IDs that have active sessions
  const [taskActivity, setTaskActivity] = useState<Record<string, 'busy' | 'idle' | 'waiting'>>({});

  // Remote control state
  const [remoteControlStates, setRemoteControlStates] = useState<
    Record<string, RemoteControlState>
  >({});
  const [remoteControlModalPtyId, setRemoteControlModalPtyId] = useState<string | null>(null);

  // Artifact state — keyed by task ID
  const [taskArtifacts, setTaskArtifacts] = useState<Record<string, Artifact[]>>({});
  // Track artifact counts per task for board card badges
  const [artifactCounts, setArtifactCounts] = useState<Record<string, number>>({});

  const notificationSoundRef = useRef(notificationSound);
  useEffect(() => {
    notificationSoundRef.current = notificationSound;
  }, [notificationSound]);

  // Git state
  const [gitStatus, setGitStatus] = useState<GitStatus | null>(null);
  const [gitLoading, setGitLoading] = useState(false);
  const [diffResult, setDiffResult] = useState<DiffResult | null>(null);
  const [diffLoading, setDiffLoading] = useState(false);
  const [showDiff, setShowDiff] = useState(false);
  const [showCommitGraph, setShowCommitGraph] = useState(false);

  const [sidebarCollapsed, setSidebarCollapsed] = useState(() => {
    return localStorage.getItem('sidebarCollapsed') === 'true';
  });
  const [changesPanelCollapsed, setChangesPanelCollapsed] = useState(() => {
    return localStorage.getItem('changesPanelCollapsed') === 'true';
  });

  const sidebarPanelRef = useRef<ImperativePanelHandle>(null);
  const changesPanelRef = useRef<ImperativePanelHandle>(null);
  const shellDrawerPanelRef = useRef<ImperativePanelHandle>(null);
  const [sidebarAnimating, setSidebarAnimating] = useState(false);
  const [changesAnimating, setChangesAnimating] = useState(false);
  const [shellDrawerAnimating, setShellDrawerAnimating] = useState(false);
  const fileWatcherCleanup = useRef<(() => void) | null>(null);
  const gitPollTimer = useRef<ReturnType<typeof setInterval> | null>(null);
  const activeProject = projects.find((p) => p.id === activeProjectId) ?? null;

  // Find activeTask across all projects
  const activeTask = (() => {
    for (const tasks of Object.values(tasksByProject)) {
      const found = tasks.find((t) => t.id === activeTaskId);
      if (found) return found;
    }
    return null;
  })();

  // All non-archived tasks for the active project (for cycling)
  const activeProjectTasks = activeProjectId
    ? (tasksByProject[activeProjectId] || []).filter((t) => !t.archivedAt)
    : [];

  // Load projects on mount
  useEffect(() => {
    loadProjects();
  }, []);

  // Save all terminal snapshots when app is about to quit
  useEffect(() => {
    return window.electronAPI.onBeforeQuit(() => {
      sessionRegistry.saveAllSnapshots();
    });
  }, []);

  // Focus a specific task when notification is clicked
  useEffect(() => {
    return window.electronAPI.onFocusTask((taskId) => {
      setActiveTaskId(taskId);
    });
  }, []);

  // Reload tasks when agent auto-promotes stage via hook
  useEffect(() => {
    return window.electronAPI.onTaskStageChanged((data) => {
      if (data.projectId) {
        loadTasksForProject(data.projectId);
      }
    });
  }, []);

  // Update task summary when agent writes via hook
  useEffect(() => {
    return window.electronAPI.onTaskSummaryChanged((data) => {
      if (data.projectId) {
        loadTasksForProject(data.projectId);
      }
    });
  }, []);

  // Load artifacts for active task
  useEffect(() => {
    if (!activeTaskId) return;
    window.electronAPI.artifactGetAll(activeTaskId).then((resp) => {
      if (resp.success && resp.data) {
        setTaskArtifacts((prev) => ({ ...prev, [activeTaskId]: resp.data! }));
        setArtifactCounts((prev) => ({ ...prev, [activeTaskId]: resp.data!.length }));
      }
    });
  }, [activeTaskId]);

  // Load artifact counts for all tasks in the active project (for board badges)
  useEffect(() => {
    if (!activeProjectId) return;
    const projectTasks = tasksByProject[activeProjectId] ?? [];
    for (const task of projectTasks) {
      window.electronAPI.artifactGetAll(task.id).then((resp) => {
        if (resp.success && resp.data) {
          setArtifactCounts((prev) => {
            if (prev[task.id] === resp.data!.length) return prev;
            return { ...prev, [task.id]: resp.data!.length };
          });
        }
      });
    }
  }, [activeProjectId, tasksByProject]);

  // Listen for new artifacts from agent hooks
  useEffect(() => {
    return window.electronAPI.onArtifactAdded((data) => {
      const { taskId, artifact } = data as { taskId: string; artifact: Artifact };
      setTaskArtifacts((prev) => ({
        ...prev,
        [taskId]: [...(prev[taskId] ?? []), artifact],
      }));
      setArtifactCounts((prev) => ({
        ...prev,
        [taskId]: (prev[taskId] ?? 0) + 1,
      }));
    });
  }, []);

  // Activity monitor — subscribe first, then query to avoid race
  useEffect(() => {
    const prevActivity: Record<string, 'busy' | 'idle' | 'waiting'> = {};
    // Track PTYs that have been idle at least once, so we skip the initial
    // busy→idle transition that fires when a direct-spawn PTY first registers.
    const hasBeenIdle = new Set<string>();

    const unsubscribe = window.electronAPI.onPtyActivity((newActivity) => {
      // Peon mode: detect idle→busy transitions (user submits query)
      if (notificationSoundRef.current === 'peon') {
        for (const [id, state] of Object.entries(newActivity)) {
          if (prevActivity[id] === 'idle' && state === 'busy' && hasBeenIdle.has(id)) {
            playPeonSound('yes');
            break;
          }
        }
      }
      // Detect any busy→idle transition (only for PTYs that completed a full work cycle)
      // Skip transitions from 'waiting' — those are not task completions
      for (const [id, state] of Object.entries(newActivity)) {
        if (prevActivity[id] === 'busy' && state === 'idle' && hasBeenIdle.has(id)) {
          playNotificationSound(notificationSoundRef.current);
          break; // one sound per update, even if multiple tasks transition
        }
      }
      // Mark PTYs that have reached idle (so the *next* busy→idle triggers)
      for (const [id, state] of Object.entries(newActivity)) {
        if (state === 'idle') hasBeenIdle.add(id);
      }
      // Clean up removed PTYs
      for (const id of hasBeenIdle) {
        if (!(id in newActivity)) hasBeenIdle.delete(id);
      }
      // Update previous state (shallow copy)
      Object.keys(prevActivity).forEach((k) => delete prevActivity[k]);
      Object.assign(prevActivity, newActivity);

      setTaskActivity(newActivity);

      // Track when activity state changes for each task
      const now = Date.now();
      setActivityChangedAt((prev) => {
        const next = { ...prev };
        for (const [id, state] of Object.entries(newActivity)) {
          if (prevActivity[id] !== state) {
            next[id] = now;
          }
        }
        return next;
      });
    });

    window.electronAPI.ptyGetAllActivity().then((resp) => {
      if (resp.success && resp.data) {
        Object.assign(prevActivity, resp.data);
        const now = Date.now();
        const timestamps: Record<string, number> = {};
        for (const [id, state] of Object.entries(resp.data)) {
          if (state === 'idle') hasBeenIdle.add(id);
          timestamps[id] = now;
        }
        setTaskActivity(resp.data);
        setActivityChangedAt((prev) => ({ ...prev, ...timestamps }));
      }
    });

    return unsubscribe;
  }, []);

  // Remote control — subscribe to state changes
  useEffect(() => {
    const unsubscribe = window.electronAPI.onRemoteControlStateChanged(({ ptyId, state }) => {
      setRemoteControlStates((prev) => {
        if (!state) {
          const next = { ...prev };
          delete next[ptyId];
          return next;
        }
        return { ...prev, [ptyId]: state };
      });
    });

    window.electronAPI.ptyRemoteControlGetAllStates().then((resp) => {
      if (resp.success && resp.data) {
        setRemoteControlStates(resp.data);
      }
    });

    return unsubscribe;
  }, []);

  // Persist selection to localStorage (survives CMD+R reload)
  useEffect(() => {
    if (activeProjectId) localStorage.setItem('activeProjectId', activeProjectId);
    else localStorage.removeItem('activeProjectId');
  }, [activeProjectId]);

  useEffect(() => {
    if (activeTaskId) localStorage.setItem('activeTaskId', activeTaskId);
    else localStorage.removeItem('activeTaskId');
  }, [activeTaskId]);

  // Clear stale activeTaskId if it no longer exists in loaded tasks.
  // Wait until all projects have had their tasks loaded to avoid clearing
  // prematurely when tasks load out of order across projects.
  useEffect(() => {
    if (!activeTaskId || projects.length === 0) return;
    if (Object.keys(tasksByProject).length < projects.length) return;
    for (const tasks of Object.values(tasksByProject)) {
      if (tasks.some((t) => t.id === activeTaskId && !t.archivedAt)) return;
    }
    setActiveTaskId(null);
  }, [tasksByProject, activeTaskId, projects.length]);

  // Load tasks for all projects when projects change
  useEffect(() => {
    for (const project of projects) {
      loadTasksForProject(project.id);
    }
    // Ensure reserve worktree for active project
    if (activeProjectId) {
      const project = projects.find((p) => p.id === activeProjectId);
      if (project) {
        window.electronAPI.worktreeEnsureReserve({
          projectId: activeProjectId,
          projectPath: project.path,
        });
      }
    }
  }, [projects, activeProjectId]);

  // Theme
  useEffect(() => {
    document.documentElement.classList.toggle('dark', theme === 'dark');
    document.documentElement.classList.toggle('light', theme === 'light');
    sessionRegistry.setAllTerminalThemes(terminalTheme, theme === 'dark');
  }, [theme, terminalTheme]);

  // Git: watch active task directory + poll
  useEffect(() => {
    if (fileWatcherCleanup.current) {
      fileWatcherCleanup.current();
      fileWatcherCleanup.current = null;
    }
    if (gitPollTimer.current) {
      clearInterval(gitPollTimer.current);
      gitPollTimer.current = null;
    }

    if (!activeTask) {
      setGitStatus(null);
      return;
    }

    const taskCwd = activeTask.path;
    refreshGitStatus(taskCwd);

    window.electronAPI.gitWatch({ id: activeTask.id, cwd: taskCwd });
    const unsubscribe = window.electronAPI.onGitFileChanged((id) => {
      if (id === activeTask.id) {
        refreshGitStatus(taskCwd);
      }
    });

    gitPollTimer.current = setInterval(() => {
      refreshGitStatus(taskCwd);
    }, GIT_POLL_INTERVAL);

    fileWatcherCleanup.current = () => {
      unsubscribe();
      window.electronAPI.gitUnwatch(activeTask.id);
      if (gitPollTimer.current) {
        clearInterval(gitPollTimer.current);
        gitPollTimer.current = null;
      }
    };

    return () => {
      if (fileWatcherCleanup.current) {
        fileWatcherCleanup.current();
        fileWatcherCleanup.current = null;
      }
    };
  }, [activeTask?.id, activeTask?.path]);

  // Keyboard shortcuts
  useEffect(() => {
    const handler = (e: KeyboardEvent) => {
      // Skip global shortcuts when typing in text inputs
      const tag = (e.target as HTMLElement)?.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA') return;

      // Tasks
      if (keybindings.newTask && matchesBinding(e, keybindings.newTask)) {
        e.preventDefault();
        if (activeProjectId) {
          setTaskModalProjectId(activeProjectId);
          setShowTaskModal(true);
        }
      }
      if (keybindings.nextTask && matchesBinding(e, keybindings.nextTask)) {
        e.preventDefault();
        cycleTask(1);
      }
      if (keybindings.prevTask && matchesBinding(e, keybindings.prevTask)) {
        e.preventDefault();
        cycleTask(-1);
      }
      // Git
      if (keybindings.stageAll && matchesBinding(e, keybindings.stageAll)) {
        e.preventDefault();
        handleStageAll();
      }
      if (keybindings.unstageAll && matchesBinding(e, keybindings.unstageAll)) {
        e.preventDefault();
        handleUnstageAll();
      }
      if (keybindings.commitGraph && matchesBinding(e, keybindings.commitGraph)) {
        e.preventDefault();
        setShowCommitGraph((v) => !v);
      }
      // Navigation
      if (keybindings.openSettings && matchesBinding(e, keybindings.openSettings)) {
        e.preventDefault();
        setShowSettings((v) => !v);
      }
      if (keybindings.openFolder && matchesBinding(e, keybindings.openFolder)) {
        e.preventDefault();
        setCloneStatus({ loading: false, error: null });
        setShowAddProjectModal(true);
      }
      if (keybindings.closeDiff && matchesBinding(e, keybindings.closeDiff)) {
        if (remoteControlModalPtyId) {
          e.preventDefault();
          setRemoteControlModalPtyId(null);
        } else if (deleteTaskTarget) {
          e.preventDefault();
          setDeleteTaskTarget(null);
        } else if (showDiff) {
          e.preventDefault();
          setShowDiff(false);
          setDiffResult(null);
        } else if (showCommitGraph) {
          e.preventDefault();
          setShowCommitGraph(false);
        } else if (showSettings) {
          e.preventDefault();
          setShowSettings(false);
        } else if (showTaskModal) {
          e.preventDefault();
          setShowTaskModal(false);
        } else if (showAddProjectModal) {
          e.preventDefault();
          setShowAddProjectModal(false);
        }
      }
      // Cmd+Shift+1..9 to jump to project by index
      if (e.metaKey && e.shiftKey && !e.ctrlKey && !e.altKey) {
        const digit = e.code >= 'Digit1' && e.code <= 'Digit9' ? parseInt(e.code[5], 10) : 0;
        if (digit > 0 && digit <= projects.length) {
          e.preventDefault();
          const projectId = projects[digit - 1].id;
          setActiveProjectId(projectId);
          const tasks = (tasksByProject[projectId] || []).filter((t) => !t.archivedAt);
          if (tasks.length > 0) setActiveTaskId(tasks[0].id);
        }
      }
      // Cmd+1..9 to jump to task by index
      if (e.metaKey && !e.ctrlKey && !e.altKey && !e.shiftKey) {
        const digit = e.key >= '1' && e.key <= '9' ? parseInt(e.key, 10) : 0;
        if (digit > 0 && digit <= activeProjectTasks.length) {
          e.preventDefault();
          setActiveTaskId(activeProjectTasks[digit - 1].id);
        }
      }
      if (keybindings.focusTerminal && matchesBinding(e, keybindings.focusTerminal)) {
        e.preventDefault();
        const term = document.querySelector(
          '.terminal-container .xterm-helper-textarea',
        ) as HTMLTextAreaElement | null;
        term?.focus();
      }
      if (keybindings.toggleShellDrawer && matchesBinding(e, keybindings.toggleShellDrawer)) {
        e.preventDefault();
        toggleShellDrawer();
      }
    };
    window.addEventListener('keydown', handler);
    return () => window.removeEventListener('keydown', handler);
  }, [
    activeProjectTasks,
    activeTaskId,
    activeProjectId,
    projects,
    tasksByProject,
    remoteControlModalPtyId,
    deleteTaskTarget,
    showDiff,
    showCommitGraph,
    showSettings,
    showTaskModal,
    showAddProjectModal,
    keybindings,
  ]);

  const cycleTask = useCallback(
    (direction: 1 | -1) => {
      if (activeProjectTasks.length === 0) return;
      const currentIdx = activeProjectTasks.findIndex((t) => t.id === activeTaskId);
      const nextIdx =
        (currentIdx + direction + activeProjectTasks.length) % activeProjectTasks.length;
      setActiveTaskId(activeProjectTasks[nextIdx].id);
    },
    [activeProjectTasks, activeTaskId],
  );

  const toggleSidebar = useCallback(() => {
    const panel = sidebarPanelRef.current;
    if (!panel) return;
    setSidebarAnimating(true);
    if (sidebarCollapsed) {
      panel.expand();
    } else {
      panel.collapse();
    }
  }, [sidebarCollapsed]);

  const toggleChangesPanel = useCallback(() => {
    const panel = changesPanelRef.current;
    if (!panel) return;
    setChangesAnimating(true);
    if (changesPanelCollapsed) {
      panel.expand();
    } else {
      panel.collapse();
    }
  }, [changesPanelCollapsed]);

  const toggleShellDrawer = useCallback(() => {
    if (!shellDrawerEnabled) return;
    const panel = shellDrawerPanelRef.current;
    if (!panel) return;
    setShellDrawerAnimating(true);
    if (shellDrawerCollapsed) {
      panel.expand();
    } else {
      panel.collapse();
    }
  }, [shellDrawerEnabled, shellDrawerCollapsed]);

  // ── Data Loading ─────────────────────────────────────────

  async function loadProjects() {
    const resp = await window.electronAPI.getProjects();
    if (resp.success && resp.data) {
      setProjects(resp.data);
      if (resp.data.length > 0) {
        // Only default to first project if no valid selection exists
        setActiveProjectId((prev) => {
          if (prev && resp.data!.some((p) => p.id === prev)) return prev;
          return resp.data![0].id;
        });
      }
    }
  }

  async function loadTasksForProject(projectId: string) {
    const resp = await window.electronAPI.getTasks(projectId);
    if (resp.success && resp.data) {
      setTasksByProject((prev) => ({ ...prev, [projectId]: resp.data! }));
    }
  }

  async function refreshGitStatus(cwd: string) {
    setGitLoading(true);
    try {
      const resp = await window.electronAPI.gitGetStatus(cwd);
      if (resp.success && resp.data) {
        setGitStatus(resp.data);
      }
    } catch {
      // Ignore
    } finally {
      setGitLoading(false);
    }
  }

  // ── Handlers ─────────────────────────────────────────────

  async function handleOpenFolder() {
    setShowAddProjectModal(false);
    const resp = await window.electronAPI.showOpenDialog();
    if (resp.success && resp.data && resp.data.length > 0) {
      const folderPath = resp.data[0];
      const name = folderPath.split('/').pop() || 'Untitled';

      const gitResp = await window.electronAPI.detectGit(folderPath);
      const gitInfo = gitResp.success ? gitResp.data : null;

      const saveResp = await window.electronAPI.saveProject({
        name,
        path: folderPath,
        gitRemote: gitInfo?.remote ?? null,
        gitBranch: gitInfo?.branch ?? null,
      });

      if (saveResp.success && saveResp.data) {
        await loadProjects();
        setActiveProjectId(saveResp.data.id);
      }
    }
  }

  async function handleCloneRepo(url: string) {
    setCloneStatus({ loading: true, error: null });
    try {
      const cloneResp = await window.electronAPI.gitClone({ url });
      if (!cloneResp.success) {
        setCloneStatus({ loading: false, error: cloneResp.error || 'Clone failed' });
        return;
      }

      const { path: clonedPath, name } = cloneResp.data!;

      const gitResp = await window.electronAPI.detectGit(clonedPath);
      const gitInfo = gitResp.success ? gitResp.data : null;

      const saveResp = await window.electronAPI.saveProject({
        name,
        path: clonedPath,
        gitRemote: gitInfo?.remote ?? null,
        gitBranch: gitInfo?.branch ?? null,
      });

      if (saveResp.success && saveResp.data) {
        await loadProjects();
        setActiveProjectId(saveResp.data.id);
      }

      setCloneStatus({ loading: false, error: null });
      setShowAddProjectModal(false);
    } catch (err) {
      setCloneStatus({ loading: false, error: String(err) });
    }
  }

  async function handleDeleteProject(id: string) {
    await window.electronAPI.deleteProject(id);
    if (activeProjectId === id) {
      setActiveProjectId(null);
      setActiveTaskId(null);
    }
    setTasksByProject((prev) => {
      const next = { ...prev };
      delete next[id];
      return next;
    });
    await loadProjects();
  }

  function handleSelectTask(projectId: string, taskId: string) {
    setActiveProjectId(projectId);
    setActiveTaskId(taskId);
  }

  function handleNewTask(projectId: string) {
    setActiveProjectId(projectId);
    setTaskModalProjectId(projectId);
    setShowTaskModal(true);
  }

  function buildTaskLaunchPrompt(
    taskName: string,
    description?: string | null,
    issues: GithubIssue[] = [],
  ) {
    let prompt = `Task: ${taskName}\n\n`;

    if (description?.trim()) {
      prompt += `## Task Description\n${description.trim()}\n\n`;
    }

    if (issues.length > 0) {
      const issueBlocks = issues.map((issue) => {
        const labels = issue.labels.length > 0 ? `Labels: ${issue.labels.join(', ')}\n` : '';
        const bodyExcerpt = issue.body
          ? issue.body.slice(0, 2000) + (issue.body.length > 2000 ? '...' : '')
          : '';
        return `## Issue #${issue.number}: ${issue.title}\n${labels}${bodyExcerpt}`;
      });
      prompt += `I'm working on the following GitHub issue(s):\n\n${issueBlocks.join('\n\n')}\n\n`;
    }

    prompt += 'Please help me plan and implement a solution for this.';
    return prompt;
  }

  async function handleCreateTask(
    name: string,
    useWorktree: boolean,
    autoApprove: boolean,
    baseRef?: string,
    linkedIssues?: GithubIssue[],
    description?: string,
    pushRemote?: boolean,
  ) {
    const targetProjectId = taskModalProjectId || activeProjectId;
    const targetProject = projects.find((p) => p.id === targetProjectId);
    if (!targetProject) return;

    let worktreeInfo: { branch: string; path: string } | null = null;

    const linkedIssueNumbers = linkedIssues?.map((i) => i.number);

    if (useWorktree) {
      const claimResp = await window.electronAPI.worktreeClaimReserve({
        projectId: targetProject.id,
        taskName: name,
        baseRef,
        linkedIssueNumbers,
        pushRemote,
      });

      if (claimResp.success && claimResp.data) {
        worktreeInfo = { branch: claimResp.data.branch, path: claimResp.data.path };
      } else {
        const createResp = await window.electronAPI.worktreeCreate({
          projectPath: targetProject.path,
          taskName: name,
          baseRef,
          projectId: targetProject.id,
          linkedIssueNumbers,
          pushRemote,
        });
        if (createResp.success && createResp.data) {
          worktreeInfo = { branch: createResp.data.branch, path: createResp.data.path };
        }
      }
    }

    const branch = worktreeInfo?.branch ?? 'main';
    const taskPath = worktreeInfo?.path ?? targetProject.path;

    const saveResp = await window.electronAPI.saveTask({
      projectId: targetProject.id,
      name,
      branch,
      path: taskPath,
      useWorktree,
      autoApprove,
      linkedIssues: linkedIssueNumbers,
      linkedIssuesData: linkedIssues ?? null,
      description: description ?? null,
      stage: 'planning' as TaskStage,
      branchCreatedByDash: useWorktree && !!worktreeInfo,
    });

    if (saveResp.success && saveResp.data) {
      const taskId = saveResp.data.id;
      const kickoffPrompt = buildTaskLaunchPrompt(name, description, linkedIssues ?? []);

      await window.electronAPI.ptyWriteTaskContext({
        cwd: taskPath,
        prompt: kickoffPrompt,
        meta:
          linkedIssues && linkedIssues.length > 0
            ? {
                issueNumbers: linkedIssues.map((i) => i.number),
                gitRemote: targetProject.gitRemote ?? undefined,
              }
            : undefined,
        stageMeta: { taskId, currentStage: 'planning' },
        launchPrompt: kickoffPrompt,
      });

      await window.electronAPI.getOrCreateDefaultConversation(taskId);
      await loadTasksForProject(targetProject.id);
      setActiveProjectId(targetProject.id);
      setActiveTaskId(taskId);

      if (notificationSoundRef.current === 'peon') {
        playPeonSound('what');
      }

      window.electronAPI.worktreeEnsureReserve({
        projectId: targetProject.id,
        projectPath: targetProject.path,
      });

      // Fire-and-forget: post branch comment on each linked issue
      // (branch linking happens in the worktree service before push)
      if (linkedIssues && linkedIssues.length > 0) {
        for (const issue of linkedIssues) {
          window.electronAPI
            .githubPostBranchComment(targetProject.path, issue.number, branch)
            .catch(() => {
              // Best effort
            });
        }
      }
    }
  }

  async function handleImportIssues(issues: GithubIssue[]) {
    if (!activeProjectId) return;
    const targetProject = projects.find((p) => p.id === activeProjectId);
    if (!targetProject) return;

    for (const issue of issues) {
      await window.electronAPI.saveTask({
        projectId: targetProject.id,
        name: issue.title,
        branch: '',
        path: targetProject.path,
        useWorktree: true,
        autoApprove: true,
        linkedIssues: [issue.number],
        linkedIssuesData: [issue],
        stage: 'backlog' as TaskStage,
      });
    }
    await loadTasksForProject(targetProject.id);
  }

  function handleDeleteTask(id: string) {
    // Find task across all projects
    for (const tasks of Object.values(tasksByProject)) {
      const found = tasks.find((t) => t.id === id);
      if (found) {
        setDeleteTaskTarget(found);
        return;
      }
    }
  }

  async function handleDeleteTaskConfirm(options?: {
    deleteWorktreeDir: boolean;
    deleteLocalBranch: boolean;
    deleteRemoteBranch: boolean;
  }) {
    const task = deleteTaskTarget;
    if (!task) return;

    const taskProjectId = task.projectId;

    try {
      if (task.useWorktree) {
        const project = projects.find((p) => p.id === taskProjectId);
        if (project) {
          await window.electronAPI.worktreeRemove({
            projectPath: project.path,
            worktreePath: task.path,
            branch: task.branch,
            options,
          });
        }
      }

      // Clean up shell terminal session
      sessionRegistry.dispose(`shell:${task.id}`);

      await window.electronAPI.deleteTask(task.id);
      if (activeTaskId === task.id) {
        setActiveTaskId(null);
      }
      await loadTasksForProject(taskProjectId);
    } finally {
      setDeleteTaskTarget(null);
    }
  }

  async function handleArchiveTask(id: string) {
    await window.electronAPI.archiveTask(id);
    // Find which project this task belongs to and reload
    for (const [projectId, tasks] of Object.entries(tasksByProject)) {
      if (tasks.some((t) => t.id === id)) {
        await loadTasksForProject(projectId);
        break;
      }
    }
  }

  async function handleRestoreTask(id: string) {
    await window.electronAPI.restoreTask(id);
    for (const [projectId, tasks] of Object.entries(tasksByProject)) {
      if (tasks.some((t) => t.id === id)) {
        await loadTasksForProject(projectId);
        break;
      }
    }
  }

  // ── Board Navigation ────────────────────────────────────

  function handleBackToBoard() {
    setActiveTaskId(null);
  }

  async function handleMoveTask(taskId: string, stage: TaskStage, dropIndex: number) {
    // Find the task's project
    let projectId: string | null = null;
    for (const [pid, projectTasks] of Object.entries(tasksByProject)) {
      if (projectTasks.some((t) => t.id === taskId)) {
        projectId = pid;
        break;
      }
    }
    if (!projectId) return;

    // Optimistic update: move the task in local state
    setTasksByProject((prev) => {
      const projectTasks = prev[projectId!];
      if (!projectTasks) return prev;

      const updated = projectTasks.map((t) => {
        if (t.id === taskId) {
          return { ...t, stage, stageOrder: dropIndex };
        }
        return t;
      });

      // Recalculate stageOrder for all tasks in the target stage
      const inStage = updated
        .filter((t) => t.stage === stage && !t.archivedAt)
        .sort((a, b) => a.stageOrder - b.stageOrder);

      // Move the dragged task to the target position
      const draggedIdx = inStage.findIndex((t) => t.id === taskId);
      if (draggedIdx !== -1) {
        const [moved] = inStage.splice(draggedIdx, 1);
        const insertAt = Math.min(dropIndex, inStage.length);
        inStage.splice(insertAt, 0, moved);
      }

      // Assign sequential stageOrder
      const orderMap = new Map<string, number>();
      inStage.forEach((t, i) => orderMap.set(t.id, i));

      const result = updated.map((t) => {
        const order = orderMap.get(t.id);
        if (order !== undefined) {
          return { ...t, stageOrder: order };
        }
        return t;
      });

      return { ...prev, [projectId!]: result };
    });

    // Persist to DB
    await window.electronAPI.updateTaskStage({ id: taskId, stage, stageOrder: dropIndex });

    // Reload to get consistent ordering
    if (projectId) {
      await loadTasksForProject(projectId);
    }
  }

  async function handleUpdateStage(taskId: string, stage: TaskStage) {
    // Find the task and its project
    let projectId: string | null = null;
    let taskPath: string | null = null;
    for (const [pid, projectTasks] of Object.entries(tasksByProject)) {
      const task = projectTasks.find((t) => t.id === taskId);
      if (task) {
        projectId = pid;
        taskPath = task.path;
        break;
      }
    }
    if (!projectId) return;

    // Optimistic update
    setTasksByProject((prev) => {
      const projectTasks = prev[projectId!];
      if (!projectTasks) return prev;
      return {
        ...prev,
        [projectId!]: projectTasks.map((t) => (t.id === taskId ? { ...t, stage } : t)),
      };
    });

    await window.electronAPI.updateTaskStage({ id: taskId, stage, stageOrder: 0 });

    // Inject stage prompt into PTY
    if (taskPath) {
      window.electronAPI.stagePromptInject({ taskId, stage, projectPath: taskPath });
    }

    if (projectId) {
      await loadTasksForProject(projectId);
    }
  }

  async function handleUpdateTaskName(taskId: string, name: string) {
    setTasksByProject((prev) => {
      const updated: typeof prev = {};
      for (const [pid, projectTasks] of Object.entries(prev)) {
        updated[pid] = projectTasks.map((t) => (t.id === taskId ? { ...t, name } : t));
      }
      return updated;
    });
    await window.electronAPI.updateTaskName({ id: taskId, name });
  }

  async function handleStartPlanning(taskId: string) {
    // Find the task's project from local state
    let projectId: string | null = null;
    for (const [pid, projectTasks] of Object.entries(tasksByProject)) {
      if (projectTasks.some((t) => t.id === taskId)) {
        projectId = pid;
        break;
      }
    }
    if (!projectId) return;
    const project = projects.find((p) => p.id === projectId);
    if (!project) return;

    // Fetch fresh task data from DB to avoid stale state (e.g. branch already set
    // from a previous Start Planning that was followed by moving back to backlog)
    await loadTasksForProject(projectId);
    const freshTasks = (await window.electronAPI.getTasks(projectId)).data ?? [];
    let task = freshTasks.find((t) => t.id === taskId);
    if (!task) return;

    let worktreeBranch = task.branch;
    let worktreePath = task.path;

    // Create worktree only if task has no branch yet (deferred backlog items have branch === '')
    if (task.useWorktree && !task.branch) {
      const claimResp = await window.electronAPI.worktreeClaimReserve({
        projectId: project.id,
        taskName: task.name,
        linkedIssueNumbers: task.linkedIssues ?? undefined,
      });

      if (claimResp.success && claimResp.data) {
        worktreeBranch = claimResp.data.branch;
        worktreePath = claimResp.data.path;
      } else {
        const createResp = await window.electronAPI.worktreeCreate({
          projectPath: project.path,
          taskName: task.name,
          projectId: project.id,
          linkedIssueNumbers: task.linkedIssues ?? undefined,
        });
        if (createResp.success && createResp.data) {
          worktreeBranch = createResp.data.branch;
          worktreePath = createResp.data.path;
        }
      }

      // Update task with branch and path
      const saveTaskResp = await window.electronAPI.saveTask({
        ...task,
        branch: worktreeBranch,
        path: worktreePath,
        autoApprove: true,
      });
      if (saveTaskResp.success && saveTaskResp.data) {
        task = saveTaskResp.data;
      } else {
        task = { ...task, branch: worktreeBranch, path: worktreePath, autoApprove: true };
      }

      // Replenish reserve pool
      window.electronAPI.worktreeEnsureReserve({
        projectId: project.id,
        projectPath: project.path,
      });

      // Fire-and-forget: post branch comments on linked issues
      if (task.linkedIssues && task.linkedIssues.length > 0) {
        for (const num of task.linkedIssues) {
          window.electronAPI
            .githubPostBranchComment(project.path, num, worktreeBranch)
            .catch(() => {});
        }
      }
    }

    if (!task.autoApprove) {
      const saveTaskResp = await window.electronAPI.saveTask({
        ...task,
        branch: worktreeBranch,
        path: worktreePath,
        autoApprove: true,
      });
      if (saveTaskResp.success && saveTaskResp.data) {
        task = saveTaskResp.data;
      } else {
        task = { ...task, branch: worktreeBranch, path: worktreePath, autoApprove: true };
      }
    }

    const issueData = task.linkedIssuesData ?? [];
    const prompt = buildTaskLaunchPrompt(task.name, task.description, issueData);

    // Write task-context.json
    await window.electronAPI.ptyWriteTaskContext({
      cwd: worktreePath,
      prompt,
      meta: issueData.length
        ? {
            issueNumbers: issueData.map((i) => i.number),
            gitRemote: project.gitRemote ?? undefined,
          }
        : undefined,
      stageMeta: { taskId, currentStage: 'planning' },
      launchPrompt: prompt,
    });

    // Update stage to planning
    await window.electronAPI.updateTaskStage({ id: taskId, stage: 'planning', stageOrder: 0 });

    // Create default conversation
    await window.electronAPI.getOrCreateDefaultConversation(taskId);

    // Reload and navigate to the task — TerminalPane auto-mounts
    await loadTasksForProject(projectId);
    setActiveTaskId(taskId);
  }

  async function handleQuickAddBacklog(name: string, description?: string) {
    const targetProjectId = activeProjectId;
    const targetProject = projects.find((p) => p.id === targetProjectId);
    if (!targetProject) return;

    await window.electronAPI.saveTask({
      projectId: targetProject.id,
      name,
      branch: '',
      path: targetProject.path,
      useWorktree: true,
      autoApprove: true,
      stage: 'backlog' as TaskStage,
      description: description ?? null,
    });
    await loadTasksForProject(targetProject.id);
  }

  async function handleUpdateTaskDescription(taskId: string, description: string) {
    setTasksByProject((prev) => {
      const updated: typeof prev = {};
      for (const [pid, projectTasks] of Object.entries(prev)) {
        updated[pid] = projectTasks.map((t) => (t.id === taskId ? { ...t, description } : t));
      }
      return updated;
    });
    await window.electronAPI.updateTaskDescription({ id: taskId, description });
  }

  async function handleDeleteArtifact(artifactId: string) {
    const resp = await window.electronAPI.artifactDelete(artifactId);
    if (resp.success) {
      setTaskArtifacts((prev) => {
        const updated: typeof prev = {};
        for (const [tid, arts] of Object.entries(prev)) {
          updated[tid] = arts.filter((a) => a.id !== artifactId);
        }
        return updated;
      });
      setArtifactCounts((prev) => {
        const updated: typeof prev = {};
        for (const [tid, count] of Object.entries(prev)) {
          const remaining = (taskArtifacts[tid] ?? []).filter((a) => a.id !== artifactId).length;
          updated[tid] = remaining;
        }
        return updated;
      });
    }
  }

  function handleBoardCardClick(taskId: string) {
    setActiveTaskId(taskId);
  }

  // ── Git Handlers ─────────────────────────────────────────

  async function handleStageFile(filePath: string) {
    if (!activeTask) return;
    await window.electronAPI.gitStageFile({ cwd: activeTask.path, filePath });
    refreshGitStatus(activeTask.path);
  }

  async function handleUnstageFile(filePath: string) {
    if (!activeTask) return;
    await window.electronAPI.gitUnstageFile({ cwd: activeTask.path, filePath });
    refreshGitStatus(activeTask.path);
  }

  async function handleStageAll() {
    if (!activeTask) return;
    await window.electronAPI.gitStageAll(activeTask.path);
    refreshGitStatus(activeTask.path);
  }

  async function handleUnstageAll() {
    if (!activeTask) return;
    await window.electronAPI.gitUnstageAll(activeTask.path);
    refreshGitStatus(activeTask.path);
  }

  async function handleCommit(message: string) {
    if (!activeTask) return;
    const res = await window.electronAPI.gitCommit({ cwd: activeTask.path, message });
    if (!res.success) throw new Error(res.error || 'Commit failed');
    refreshGitStatus(activeTask.path);
  }

  async function handlePush() {
    if (!activeTask) return;
    const res = await window.electronAPI.gitPush(activeTask.path);
    if (!res.success) throw new Error(res.error || 'Push failed');
    refreshGitStatus(activeTask.path);
  }

  async function handleDiscardFile(filePath: string) {
    if (!activeTask) return;
    await window.electronAPI.gitDiscardFile({ cwd: activeTask.path, filePath });
    refreshGitStatus(activeTask.path);
  }

  async function handleViewDiff(filePath: string, staged: boolean) {
    if (!activeTask) return;
    setShowDiff(true);
    setDiffLoading(true);
    setDiffResult(null);

    try {
      const file = gitStatus?.files.find((f) => f.path === filePath && !f.staged);
      let resp;
      const ctx = diffContextLines ?? undefined;
      if (file?.status === 'untracked') {
        resp = await window.electronAPI.gitGetDiffUntracked({
          cwd: activeTask.path,
          filePath,
          contextLines: ctx,
        });
      } else {
        resp = await window.electronAPI.gitGetDiff({
          cwd: activeTask.path,
          filePath,
          staged,
          contextLines: ctx,
        });
      }
      if (resp.success && resp.data) {
        setDiffResult(resp.data);
      }
    } catch {
      // Ignore
    } finally {
      setDiffLoading(false);
    }
  }

  return (
    <div className="h-screen w-screen flex flex-col overflow-hidden">
      <div
        className="titlebar-drag h-[38px] flex-shrink-0 border-b border-border/40"
        style={{ background: 'hsl(var(--surface-1))' }}
      />

      <PanelGroup direction="horizontal" className="flex-1">
        <Panel
          ref={sidebarPanelRef}
          className={sidebarAnimating ? 'panel-transition' : ''}
          defaultSize={sidebarCollapsed ? 3 : 18}
          minSize={12}
          maxSize={28}
          collapsible
          collapsedSize={3}
          onCollapse={() => {
            setSidebarCollapsed(true);
            localStorage.setItem('sidebarCollapsed', 'true');
            setTimeout(() => setSidebarAnimating(false), 200);
          }}
          onExpand={() => {
            setSidebarCollapsed(false);
            localStorage.setItem('sidebarCollapsed', 'false');
            setTimeout(() => setSidebarAnimating(false), 200);
          }}
        >
          <ShellDrawerWrapper
            enabled={shellDrawerEnabled && shellDrawerPosition === 'left' && !sidebarCollapsed}
            taskId={activeTask?.id ?? null}
            cwd={activeTask?.path ?? null}
            collapsed={shellDrawerCollapsed}
            label={activeTask?.useWorktree ? 'Worktree' : 'Terminal'}
            panelRef={shellDrawerPanelRef}
            animating={shellDrawerAnimating}
            onAnimate={() => setShellDrawerAnimating(true)}
            onCollapse={() => {
              setShellDrawerCollapsed(true);
              localStorage.setItem('shellDrawerCollapsed', 'true');
              setTimeout(() => setShellDrawerAnimating(false), 200);
            }}
            onExpand={() => {
              setShellDrawerCollapsed(false);
              localStorage.setItem('shellDrawerCollapsed', 'false');
              setTimeout(() => setShellDrawerAnimating(false), 200);
            }}
          >
            <LeftSidebar
              projects={projects}
              activeProjectId={activeProjectId}
              onSelectProject={setActiveProjectId}
              onOpenFolder={() => {
                setCloneStatus({ loading: false, error: null });
                setShowAddProjectModal(true);
              }}
              onDeleteProject={handleDeleteProject}
              tasksByProject={tasksByProject}
              activeTaskId={activeTaskId}
              onSelectTask={handleSelectTask}
              onNewTask={handleNewTask}
              onDeleteTask={handleDeleteTask}
              onArchiveTask={handleArchiveTask}
              onRestoreTask={handleRestoreTask}
              onOpenSettings={() => setShowSettings(true)}
              onShowCommitGraph={(projectId) => {
                setActiveProjectId(projectId);
                setShowCommitGraph(true);
              }}
              collapsed={sidebarCollapsed}
              onToggleCollapse={toggleSidebar}
              taskActivity={taskActivity}
              remoteControlStates={remoteControlStates}
            />
          </ShellDrawerWrapper>
        </Panel>
        <PanelResizeHandle disabled={sidebarCollapsed} className="w-[1px] bg-border/40" />

        <Panel
          className={sidebarAnimating || changesAnimating ? 'panel-transition' : ''}
          minSize={35}
        >
          {activeProject && !activeTaskId ? (
            <BoardView
              projectName={activeProject.name}
              project={activeProject}
              tasks={activeProjectTasks}
              taskActivity={taskActivity}
              activityChangedAt={activityChangedAt}
              artifactCounts={artifactCounts}
              onMoveTask={handleMoveTask}
              onCardClick={handleBoardCardClick}
              onNewTask={() => {
                setTaskModalProjectId(activeProjectId);
                setShowTaskModal(true);
              }}
              onArchiveTask={handleArchiveTask}
              onDeleteTask={handleDeleteTask}
              onUpdateStage={handleUpdateStage}
              onImportIssues={handleImportIssues}
              onQuickAddBacklog={handleQuickAddBacklog}
              ghAvailable={ghAvailable}
            />
          ) : (
            <ShellDrawerWrapper
              enabled={shellDrawerEnabled && shellDrawerPosition === 'main'}
              taskId={activeTask?.id ?? null}
              cwd={activeTask?.path ?? null}
              collapsed={shellDrawerCollapsed}
              label={activeTask?.useWorktree ? 'Worktree' : 'Terminal'}
              panelRef={shellDrawerPanelRef}
              animating={shellDrawerAnimating}
              onAnimate={() => setShellDrawerAnimating(true)}
              onCollapse={() => {
                setShellDrawerCollapsed(true);
                localStorage.setItem('shellDrawerCollapsed', 'true');
                setTimeout(() => setShellDrawerAnimating(false), 200);
              }}
              onExpand={() => {
                setShellDrawerCollapsed(false);
                localStorage.setItem('shellDrawerCollapsed', 'false');
                setTimeout(() => setShellDrawerAnimating(false), 200);
              }}
            >
              <MainContent
                activeTask={activeTask}
                activeProject={activeProject}
                sidebarCollapsed={sidebarCollapsed}
                tasks={activeProjectTasks}
                activeTaskId={activeTaskId}
                taskActivity={taskActivity}
                remoteControlStates={remoteControlStates}
                artifacts={activeTaskId ? (taskArtifacts[activeTaskId] ?? []) : []}
                onSelectTask={setActiveTaskId}
                onEnableRemoteControl={(taskId) => setRemoteControlModalPtyId(taskId)}
                onBackToBoard={handleBackToBoard}
                onUpdateStage={handleUpdateStage}
                onStartPlanning={handleStartPlanning}
                onUpdateTaskName={handleUpdateTaskName}
                onUpdateTaskDescription={handleUpdateTaskDescription}
                onDeleteArtifact={handleDeleteArtifact}
              />
            </ShellDrawerWrapper>
          )}
        </Panel>

        {activeTask && (
          <>
            <PanelResizeHandle disabled={changesPanelCollapsed} className="w-[1px] bg-border/40" />
            <Panel
              ref={changesPanelRef}
              className={changesAnimating ? 'panel-transition' : ''}
              defaultSize={changesPanelCollapsed ? 3 : 22}
              minSize={12}
              maxSize={40}
              collapsible
              collapsedSize={3}
              onCollapse={() => {
                setChangesPanelCollapsed(true);
                localStorage.setItem('changesPanelCollapsed', 'true');
                setTimeout(() => setChangesAnimating(false), 200);
              }}
              onExpand={() => {
                setChangesPanelCollapsed(false);
                localStorage.setItem('changesPanelCollapsed', 'false');
                setTimeout(() => setChangesAnimating(false), 200);
              }}
            >
              <ShellDrawerWrapper
                enabled={
                  shellDrawerEnabled && shellDrawerPosition === 'right' && !changesPanelCollapsed
                }
                taskId={activeTask?.id ?? null}
                cwd={activeTask?.path ?? null}
                collapsed={shellDrawerCollapsed}
                panelRef={shellDrawerPanelRef}
                animating={shellDrawerAnimating}
                onAnimate={() => setShellDrawerAnimating(true)}
                onCollapse={() => {
                  setShellDrawerCollapsed(true);
                  localStorage.setItem('shellDrawerCollapsed', 'true');
                  setTimeout(() => setShellDrawerAnimating(false), 200);
                }}
                onExpand={() => {
                  setShellDrawerCollapsed(false);
                  localStorage.setItem('shellDrawerCollapsed', 'false');
                  setTimeout(() => setShellDrawerAnimating(false), 200);
                }}
              >
                <FileChangesPanel
                  gitStatus={gitStatus}
                  loading={gitLoading}
                  onStageFile={handleStageFile}
                  onUnstageFile={handleUnstageFile}
                  onStageAll={handleStageAll}
                  onUnstageAll={handleUnstageAll}
                  onDiscardFile={handleDiscardFile}
                  onViewDiff={handleViewDiff}
                  onCommit={handleCommit}
                  onPush={handlePush}
                  collapsed={changesPanelCollapsed}
                  onToggleCollapse={toggleChangesPanel}
                  onShowCommitGraph={() => setShowCommitGraph(true)}
                />
              </ShellDrawerWrapper>
            </Panel>
          </>
        )}
      </PanelGroup>

      {showAddProjectModal && (
        <AddProjectModal
          onClose={() => setShowAddProjectModal(false)}
          onOpenFolder={handleOpenFolder}
          onCloneRepo={handleCloneRepo}
          cloneStatus={cloneStatus}
        />
      )}

      {showTaskModal && (
        <TaskModal
          projectPath={
            projects.find((p) => p.id === (taskModalProjectId || activeProjectId))?.path ?? ''
          }
          onClose={() => setShowTaskModal(false)}
          onCreate={handleCreateTask}
          ghAvailable={ghAvailable}
        />
      )}

      {showSettings && (
        <SettingsModal
          theme={theme}
          onThemeChange={(t) => {
            setTheme(t);
            localStorage.setItem('theme', t);
            sessionRegistry.setAllTerminalThemes(terminalTheme, t === 'dark');
          }}
          shellDrawerEnabled={shellDrawerEnabled}
          onShellDrawerEnabledChange={(v) => {
            setShellDrawerEnabled(v);
            localStorage.setItem('shellDrawerEnabled', String(v));
          }}
          shellDrawerPosition={shellDrawerPosition}
          onShellDrawerPositionChange={(v) => {
            setShellDrawerPosition(v);
            localStorage.setItem('shellDrawerPosition', v);
          }}
          terminalTheme={terminalTheme}
          onTerminalThemeChange={(id) => {
            setTerminalTheme(id);
            localStorage.setItem('terminalTheme', id);
            sessionRegistry.setAllTerminalThemes(id, theme === 'dark');
          }}
          diffContextLines={diffContextLines}
          onDiffContextLinesChange={(v) => {
            setDiffContextLines(v);
            localStorage.setItem('diffContextLines', String(v));
          }}
          notificationSound={notificationSound}
          onNotificationSoundChange={(v) => {
            setNotificationSound(v);
            localStorage.setItem('notificationSound', v);
            if (v !== 'off') playNotificationSound(v);
          }}
          desktopNotification={desktopNotification}
          onDesktopNotificationChange={(v) => {
            setDesktopNotification(v);
            localStorage.setItem('desktopNotification', String(v));
          }}
          activeProjectPath={activeProject?.path}
          commitAttribution={commitAttribution}
          onCommitAttributionChange={(v) => {
            setCommitAttribution(v);
            if (v === undefined) {
              localStorage.removeItem('commitAttribution');
            } else {
              localStorage.setItem('commitAttribution', v);
            }
          }}
          keybindings={keybindings}
          onKeybindingsChange={(b) => {
            setKeybindings(b);
            saveKeybindings(b);
          }}
          onClose={() => setShowSettings(false)}
        />
      )}

      {deleteTaskTarget && (
        <DeleteTaskModal
          task={deleteTaskTarget}
          onClose={() => setDeleteTaskTarget(null)}
          onConfirm={handleDeleteTaskConfirm}
        />
      )}

      {remoteControlModalPtyId && (
        <RemoteControlModal
          ptyId={remoteControlModalPtyId}
          state={remoteControlStates[remoteControlModalPtyId] ?? null}
          onClose={() => setRemoteControlModalPtyId(null)}
        />
      )}

      {showCommitGraph && activeProject && (
        <CommitGraphModal
          projectPath={activeProject.path}
          projectName={activeProject.name}
          gitRemote={activeProject.gitRemote}
          taskBranches={
            new Map(
              (tasksByProject[activeProject.id] || [])
                .filter((t) => !t.archivedAt && t.branch)
                .map((t) => [t.branch, { id: t.id, name: t.name, useWorktree: t.useWorktree }]),
            )
          }
          onClose={() => setShowCommitGraph(false)}
          onSelectTask={(taskId) => {
            setActiveTaskId(taskId);
            setShowCommitGraph(false);
          }}
        />
      )}

      {showDiff && (
        <DiffViewer
          diff={diffResult}
          loading={diffLoading}
          activeTaskId={activeTaskId}
          onClose={() => {
            setShowDiff(false);
            setDiffResult(null);
          }}
        />
      )}

      <ToastContainer />
    </div>
  );
}
