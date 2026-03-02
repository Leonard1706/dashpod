import { ipcMain } from 'electron';
import { DatabaseService } from '../services/DatabaseService';

export function registerDbIpc(): void {
  // ── Projects ─────────────────────────────────────────────

  ipcMain.handle('db:getProjects', () => {
    try {
      const data = DatabaseService.getProjects();
      return { success: true, data };
    } catch (error) {
      return { success: false, error: String(error) };
    }
  });

  ipcMain.handle('db:saveProject', (_event, project) => {
    try {
      const data = DatabaseService.saveProject(project);
      return { success: true, data };
    } catch (error) {
      return { success: false, error: String(error) };
    }
  });

  ipcMain.handle('db:deleteProject', (_event, id: string) => {
    try {
      DatabaseService.deleteProject(id);
      return { success: true };
    } catch (error) {
      return { success: false, error: String(error) };
    }
  });

  // ── Tasks ────────────────────────────────────────────────

  ipcMain.handle('db:getTasks', (_event, projectId: string) => {
    try {
      const data = DatabaseService.getTasks(projectId);
      return { success: true, data };
    } catch (error) {
      return { success: false, error: String(error) };
    }
  });

  ipcMain.handle('db:saveTask', (_event, task) => {
    try {
      const data = DatabaseService.saveTask(task);
      return { success: true, data };
    } catch (error) {
      return { success: false, error: String(error) };
    }
  });

  ipcMain.handle('db:deleteTask', (_event, id: string) => {
    try {
      DatabaseService.deleteTask(id);
      return { success: true };
    } catch (error) {
      return { success: false, error: String(error) };
    }
  });

  ipcMain.handle('db:archiveTask', (_event, id: string) => {
    try {
      DatabaseService.archiveTask(id);
      return { success: true };
    } catch (error) {
      return { success: false, error: String(error) };
    }
  });

  ipcMain.handle('db:restoreTask', (_event, id: string) => {
    try {
      DatabaseService.restoreTask(id);
      return { success: true };
    } catch (error) {
      return { success: false, error: String(error) };
    }
  });

  ipcMain.handle(
    'db:updateTaskStage',
    (_event, args: { id: string; stage: string; stageOrder: number }) => {
      try {
        DatabaseService.updateTaskStage(
          args.id,
          args.stage as import('@shared/types').TaskStage,
          args.stageOrder,
        );
        return { success: true };
      } catch (error) {
        return { success: false, error: String(error) };
      }
    },
  );

  ipcMain.handle(
    'db:reorderTasksInStage',
    (_event, updates: { id: string; stageOrder: number }[]) => {
      try {
        DatabaseService.reorderTasksInStage(updates);
        return { success: true };
      } catch (error) {
        return { success: false, error: String(error) };
      }
    },
  );

  ipcMain.handle(
    'db:updateTaskDescription',
    (_event, args: { id: string; description: string }) => {
      try {
        DatabaseService.updateTaskDescription(args.id, args.description);
        return { success: true };
      } catch (error) {
        return { success: false, error: String(error) };
      }
    },
  );

  ipcMain.handle('db:updateTaskName', (_event, args: { id: string; name: string }) => {
    try {
      DatabaseService.updateTaskName(args.id, args.name);
      return { success: true };
    } catch (error) {
      return { success: false, error: String(error) };
    }
  });

  // ── Conversations ────────────────────────────────────────

  ipcMain.handle('db:getConversations', (_event, taskId: string) => {
    try {
      const data = DatabaseService.getConversations(taskId);
      return { success: true, data };
    } catch (error) {
      return { success: false, error: String(error) };
    }
  });

  ipcMain.handle('db:getOrCreateDefaultConversation', (_event, taskId: string) => {
    try {
      const data = DatabaseService.getOrCreateDefaultConversation(taskId);
      return { success: true, data };
    } catch (error) {
      return { success: false, error: String(error) };
    }
  });
}
