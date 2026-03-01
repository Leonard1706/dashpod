import { ipcMain } from 'electron';
import { TranscriptService } from '../services/TranscriptService';

export function registerTranscriptIpc(): void {
  ipcMain.handle('transcript:getSessions', (_event, cwd: string) => {
    try {
      const sessions = TranscriptService.findSessions(cwd);
      return { success: true, data: sessions };
    } catch (err) {
      return { success: false, error: String(err) };
    }
  });

  ipcMain.handle('transcript:read', async (_event, args: { jsonlPath: string; limit?: number }) => {
    try {
      const messages = await TranscriptService.readTranscript(args.jsonlPath, args.limit);
      return { success: true, data: messages };
    } catch (err) {
      return { success: false, error: String(err) };
    }
  });

  ipcMain.handle('transcript:getLatest', async (_event, args: { cwd: string; limit?: number }) => {
    try {
      const result = await TranscriptService.getLatestTranscript(args.cwd, args.limit);
      return { success: true, data: result };
    } catch (err) {
      return { success: false, error: String(err) };
    }
  });

  ipcMain.handle(
    'transcript:getSessionPath',
    (_event, args: { cwd: string; sessionId: string }) => {
      try {
        const path = TranscriptService.getSessionPath(args.cwd, args.sessionId);
        return { success: true, data: path };
      } catch (err) {
        return { success: false, error: String(err) };
      }
    },
  );
}
