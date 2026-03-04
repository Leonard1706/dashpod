import { ipcMain } from 'electron';
import { ArtifactStorageService } from '../services/ArtifactStorageService';

export function registerArtifactIpc(): void {
  ipcMain.handle('artifact:getAll', (_event, taskId: string) => {
    try {
      const data = ArtifactStorageService.getArtifacts(taskId);
      return { success: true, data };
    } catch (error) {
      return { success: false, error: String(error) };
    }
  });

  ipcMain.handle('artifact:delete', (_event, id: string) => {
    try {
      ArtifactStorageService.deleteArtifact(id);
      return { success: true };
    } catch (error) {
      return { success: false, error: String(error) };
    }
  });
}
