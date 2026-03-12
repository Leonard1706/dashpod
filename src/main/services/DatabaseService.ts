import { eq, desc } from 'drizzle-orm';
import { randomUUID } from 'crypto';
import { initDb, getDb, getRawDb } from '../db/client';
import { runMigrations } from '../db/migrate';
import { projects, tasks, conversations, artifacts } from '../db/schema';
import type { Project, Task, Conversation, TaskStage, Artifact, ArtifactType } from '@shared/types';
import { AgentStateService } from './AgentStateService';

export class DatabaseService {
  private static initialized = false;

  static initialize(): void {
    if (this.initialized) return;

    initDb();
    runMigrations();
    this.initialized = true;
  }

  // ── Projects ─────────────────────────────────────────────

  static getProjects(): Project[] {
    const db = getDb();
    const rows = db.select().from(projects).all();
    return rows.map(this.mapProject);
  }

  static saveProject(data: Partial<Project> & { name: string; path: string }): Project {
    const db = getDb();
    const id = data.id || randomUUID();
    const now = new Date().toISOString();

    db.insert(projects)
      .values({
        id,
        name: data.name,
        path: data.path,
        gitRemote: data.gitRemote ?? null,
        gitBranch: data.gitBranch ?? null,
        baseRef: data.baseRef ?? null,
        createdAt: now,
        updatedAt: now,
      })
      .onConflictDoUpdate({
        target: projects.id,
        set: {
          name: data.name,
          path: data.path,
          gitRemote: data.gitRemote ?? null,
          gitBranch: data.gitBranch ?? null,
          baseRef: data.baseRef ?? null,
          updatedAt: now,
        },
      })
      .run();

    const rows = db.select().from(projects).where(eq(projects.id, id)).all();
    return this.mapProject(rows[0]);
  }

  static deleteProject(id: string): void {
    const db = getDb();
    db.delete(projects).where(eq(projects.id, id)).run();
  }

  // ── Tasks ────────────────────────────────────────────────

  static getTasks(projectId: string): Task[] {
    const db = getDb();
    const rows = db
      .select()
      .from(tasks)
      .where(eq(tasks.projectId, projectId))
      .orderBy(desc(tasks.createdAt))
      .all();
    return rows.map(this.mapTask);
  }

  static getTask(id: string): Task | null {
    const db = getDb();
    const row = db.select().from(tasks).where(eq(tasks.id, id)).get();
    return row ? this.mapTask(row) : null;
  }

  static saveTask(
    data: Partial<Task> & { projectId: string; name: string; branch: string; path: string },
  ): Task {
    const db = getDb();
    const id = data.id || randomUUID();
    const now = new Date().toISOString();

    const linkedIssuesJson = data.linkedIssues ? JSON.stringify(data.linkedIssues) : null;
    const linkedIssuesDataJson = data.linkedIssuesData
      ? JSON.stringify(data.linkedIssuesData)
      : null;

    db.insert(tasks)
      .values({
        id,
        projectId: data.projectId,
        name: data.name,
        branch: data.branch,
        path: data.path,
        status: data.status ?? 'idle',
        useWorktree: data.useWorktree ?? true,
        autoApprove: data.autoApprove ?? true,
        linkedIssues: linkedIssuesJson,
        linkedIssuesData: linkedIssuesDataJson,
        description: data.description ?? null,
        stage: data.stage ?? 'planning',
        stageOrder: data.stageOrder ?? 0,
        branchCreatedByDash: data.branchCreatedByDash ?? false,
        createdAt: now,
        updatedAt: now,
      })
      .onConflictDoUpdate({
        target: tasks.id,
        set: {
          projectId: data.projectId,
          name: data.name,
          branch: data.branch,
          path: data.path,
          status: data.status ?? 'idle',
          useWorktree: data.useWorktree ?? true,
          autoApprove: data.autoApprove ?? true,
          linkedIssues: linkedIssuesJson,
          linkedIssuesData: linkedIssuesDataJson,
          description: data.description ?? null,
          stage: data.stage ?? 'planning',
          stageOrder: data.stageOrder ?? 0,
          branchCreatedByDash: data.branchCreatedByDash ?? false,
          updatedAt: now,
        },
      })
      .run();

    const rows = db.select().from(tasks).where(eq(tasks.id, id)).all();
    const task = this.mapTask(rows[0]);
    this.syncAgentState(task);
    return task;
  }

  static deleteTask(id: string): void {
    const db = getDb();
    db.delete(tasks).where(eq(tasks.id, id)).run();
  }

  static archiveTask(id: string): void {
    const db = getDb();
    db.update(tasks)
      .set({ archivedAt: new Date().toISOString(), updatedAt: new Date().toISOString() })
      .where(eq(tasks.id, id))
      .run();
  }

  static restoreTask(id: string): void {
    const db = getDb();
    db.update(tasks)
      .set({ archivedAt: null, updatedAt: new Date().toISOString() })
      .where(eq(tasks.id, id))
      .run();
  }

  static updateTaskStage(id: string, stage: TaskStage, stageOrder: number): void {
    const db = getDb();
    db.update(tasks)
      .set({ stage, stageOrder, updatedAt: new Date().toISOString() })
      .where(eq(tasks.id, id))
      .run();
    this.syncAgentStateById(id);
  }

  static reorderTasksInStage(updates: { id: string; stageOrder: number }[]): void {
    const rawDb = getRawDb();
    if (!rawDb) throw new Error('Raw database not available');
    const stmt = rawDb.prepare('UPDATE tasks SET stage_order = ?, updated_at = ? WHERE id = ?');
    const now = new Date().toISOString();
    const run = rawDb.transaction(() => {
      for (const u of updates) {
        stmt.run(u.stageOrder, now, u.id);
      }
    });
    run();
  }

  // ── Conversations ────────────────────────────────────────

  static getConversations(taskId: string): Conversation[] {
    const db = getDb();
    const rows = db.select().from(conversations).where(eq(conversations.taskId, taskId)).all();
    return rows.map(this.mapConversation);
  }

  static getOrCreateDefaultConversation(taskId: string): Conversation {
    const db = getDb();

    // Check if main conversation exists
    const existing = db.select().from(conversations).where(eq(conversations.taskId, taskId)).all();

    const main = existing.find((c) => c.isMain);
    if (main) return this.mapConversation(main);

    // Create default conversation
    const id = randomUUID();
    const now = new Date().toISOString();
    db.insert(conversations)
      .values({
        id,
        taskId,
        title: 'Main',
        isActive: true,
        isMain: true,
        displayOrder: 0,
        createdAt: now,
        updatedAt: now,
      })
      .run();

    const rows = db.select().from(conversations).where(eq(conversations.id, id)).all();
    return this.mapConversation(rows[0]);
  }

  // ── Artifacts ──────────────────────────────────────────────

  static getArtifacts(taskId: string): Artifact[] {
    const db = getDb();
    const rows = db.select().from(artifacts).where(eq(artifacts.taskId, taskId)).all();
    return rows.map(this.mapArtifact);
  }

  static saveArtifact(data: {
    id: string;
    taskId: string;
    name: string;
    type: ArtifactType;
    filePath: string;
    thumbnailPath?: string | null;
    mimeType?: string | null;
    sizeBytes?: number | null;
  }): Artifact {
    const db = getDb();
    const now = new Date().toISOString();

    db.insert(artifacts)
      .values({
        id: data.id,
        taskId: data.taskId,
        name: data.name,
        type: data.type,
        filePath: data.filePath,
        thumbnailPath: data.thumbnailPath ?? null,
        mimeType: data.mimeType ?? null,
        sizeBytes: data.sizeBytes ?? null,
        createdAt: now,
      })
      .run();

    const rows = db.select().from(artifacts).where(eq(artifacts.id, data.id)).all();
    return this.mapArtifact(rows[0]);
  }

  static deleteArtifact(id: string): void {
    const db = getDb();
    db.delete(artifacts).where(eq(artifacts.id, id)).run();
  }

  static getArtifact(id: string): Artifact | null {
    const db = getDb();
    const row = db.select().from(artifacts).where(eq(artifacts.id, id)).get();
    return row ? this.mapArtifact(row) : null;
  }

  // ── Mappers ──────────────────────────────────────────────

  private static mapProject(row: typeof projects.$inferSelect): Project {
    return {
      id: row.id,
      name: row.name,
      path: row.path,
      gitRemote: row.gitRemote,
      gitBranch: row.gitBranch,
      baseRef: row.baseRef,
      createdAt: row.createdAt ?? '',
      updatedAt: row.updatedAt ?? '',
    };
  }

  static updateTaskDescription(id: string, description: string): void {
    const db = getDb();
    db.update(tasks)
      .set({ description, updatedAt: new Date().toISOString() })
      .where(eq(tasks.id, id))
      .run();
    this.syncAgentStateById(id);
  }

  static updateTaskName(id: string, name: string): void {
    const db = getDb();
    db.update(tasks)
      .set({ name, updatedAt: new Date().toISOString() })
      .where(eq(tasks.id, id))
      .run();
    this.syncAgentStateById(id);
  }

  static updateTaskSummary(id: string, summary: string): void {
    const db = getDb();
    db.update(tasks)
      .set({ summary, updatedAt: new Date().toISOString() })
      .where(eq(tasks.id, id))
      .run();
    this.syncAgentStateById(id);
  }

  private static mapTask(row: typeof tasks.$inferSelect): Task {
    let linkedIssues: number[] | null = null;
    if (row.linkedIssues) {
      try {
        linkedIssues = JSON.parse(row.linkedIssues);
      } catch {
        // Corrupted JSON — ignore
      }
    }

    let linkedIssuesData: import('@shared/types').GithubIssue[] | null = null;
    if (row.linkedIssuesData) {
      try {
        linkedIssuesData = JSON.parse(row.linkedIssuesData);
      } catch {
        // Corrupted JSON — ignore
      }
    }

    return {
      id: row.id,
      projectId: row.projectId,
      name: row.name,
      branch: row.branch,
      path: row.path,
      status: row.status,
      useWorktree: row.useWorktree ?? true,
      autoApprove: row.autoApprove ?? false,
      linkedIssues,
      stage: (row.stage as TaskStage) ?? 'planning',
      stageOrder: row.stageOrder ?? 0,
      summary: row.summary ?? null,
      description: row.description ?? null,
      linkedIssuesData,
      branchCreatedByDash: row.branchCreatedByDash ?? false,
      archivedAt: row.archivedAt,
      createdAt: row.createdAt ?? '',
      updatedAt: row.updatedAt ?? '',
    };
  }

  private static mapArtifact(row: typeof artifacts.$inferSelect): Artifact {
    return {
      id: row.id,
      taskId: row.taskId,
      name: row.name,
      type: row.type as ArtifactType,
      filePath: row.filePath,
      thumbnailPath: row.thumbnailPath,
      mimeType: row.mimeType,
      sizeBytes: row.sizeBytes,
      createdAt: row.createdAt ?? '',
    };
  }

  private static mapConversation(row: typeof conversations.$inferSelect): Conversation {
    return {
      id: row.id,
      taskId: row.taskId,
      title: row.title,
      isActive: row.isActive ?? false,
      isMain: row.isMain ?? false,
      displayOrder: row.displayOrder,
      createdAt: row.createdAt ?? '',
      updatedAt: row.updatedAt ?? '',
    };
  }

  private static syncAgentStateById(id: string): void {
    const task = this.getTask(id);
    if (task) {
      this.syncAgentState(task);
    }
  }

  private static syncAgentState(task: Task): void {
    const db = getDb();
    const project = db
      .select({ gitRemote: projects.gitRemote })
      .from(projects)
      .where(eq(projects.id, task.projectId))
      .get();
    AgentStateService.writeTaskState(task, { gitRemote: project?.gitRemote ?? null });
  }
}
