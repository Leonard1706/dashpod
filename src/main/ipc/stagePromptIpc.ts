import { ipcMain } from 'electron';
import { StagePromptService } from '../services/StagePromptService';
import { writePty } from '../services/ptyManager';
import type { TaskStage } from '@shared/types';

export function registerStagePromptIpc(): void {
  ipcMain.handle('stage-prompt:get', (_event, args: { projectPath: string; stage: string }) => {
    try {
      const stage = args.stage as TaskStage;
      const prompt = StagePromptService.getPrompt(args.projectPath, stage);
      const isCustom = StagePromptService.isCustom(args.projectPath, stage);
      return { success: true, data: { prompt, isCustom } };
    } catch (err) {
      return { success: false, error: String(err) };
    }
  });

  ipcMain.handle(
    'stage-prompt:save',
    (_event, args: { projectPath: string; stage: string; content: string }) => {
      try {
        StagePromptService.savePrompt(args.projectPath, args.stage as TaskStage, args.content);
        return { success: true };
      } catch (err) {
        return { success: false, error: String(err) };
      }
    },
  );

  ipcMain.handle('stage-prompt:delete', (_event, args: { projectPath: string; stage: string }) => {
    try {
      StagePromptService.deletePrompt(args.projectPath, args.stage as TaskStage);
      return { success: true };
    } catch (err) {
      return { success: false, error: String(err) };
    }
  });

  ipcMain.handle(
    'stage-prompt:inject',
    (_event, args: { taskId: string; stage: string; projectPath: string }) => {
      try {
        const prompt = StagePromptService.getPrompt(args.projectPath, args.stage as TaskStage);
        const templated = StagePromptService.template(prompt, args.taskId);
        writePty(args.taskId, templated + '\r');
        return { success: true };
      } catch (err) {
        return { success: false, error: String(err) };
      }
    },
  );
}
