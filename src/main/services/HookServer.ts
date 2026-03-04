import * as http from 'http';
import { BrowserWindow, Notification } from 'electron';
import { eq } from 'drizzle-orm';
import { activityMonitor } from './ActivityMonitor';
import { getDb } from '../db/client';
import { tasks } from '../db/schema';
import { TASK_STAGES } from '@shared/types';
import type { TaskStage } from '@shared/types';
import { StagePromptService } from './StagePromptService';
import { ArtifactStorageService } from './ArtifactStorageService';
import { writePty } from './ptyManager';

class HookServerImpl {
  private server: http.Server | null = null;
  private _port: number = 0;
  private _desktopNotificationEnabled = false;

  get port(): number {
    return this._port;
  }

  setDesktopNotification(opts: { enabled: boolean }): void {
    this._desktopNotificationEnabled = opts.enabled;
  }

  private showDesktopNotification(ptyId: string, body?: string): void {
    if (!this._desktopNotificationEnabled) return;

    // Skip if the app window is focused — user is already looking at it
    const win = BrowserWindow.getAllWindows()[0];
    if (win && win.isFocused()) return;

    try {
      if (!body) {
        body = 'A task finished';
        try {
          const db = getDb();
          const task = db.select({ name: tasks.name }).from(tasks).where(eq(tasks.id, ptyId)).get();
          if (task?.name) {
            body = `${task.name} finished`;
          }
        } catch {
          // DB lookup failed — use fallback
        }
      }
      const n = new Notification({
        title: 'Dash',
        body,
      });
      n.on('click', () => {
        if (win) {
          if (win.isMinimized()) win.restore();
          win.focus();
          win.webContents.send('app:focusTask', ptyId);
        }
      });
      n.show();
    } catch (err) {
      console.error('[HookServer] Failed to show notification:', err);
    }
  }

  private getTaskName(ptyId: string): string {
    try {
      const db = getDb();
      const task = db.select({ name: tasks.name }).from(tasks).where(eq(tasks.id, ptyId)).get();
      return task?.name || 'A task';
    } catch {
      return 'A task';
    }
  }

  async start(): Promise<number> {
    if (this.server) return this._port;

    return new Promise((resolve, reject) => {
      this.server = http.createServer((req, res) => {
        const url = new URL(req.url || '', `http://127.0.0.1:${this._port}`);
        const ptyId = url.searchParams.get('ptyId');

        if (req.method === 'GET' && ptyId) {
          if (url.pathname === '/hook/stop') {
            console.error(`[HookServer] Stop hook fired for ptyId=${ptyId}`);
            activityMonitor.setIdle(ptyId);
            this.showDesktopNotification(ptyId);
            res.writeHead(200);
            res.end('ok');
            return;
          }
          if (url.pathname === '/hook/busy') {
            console.error(`[HookServer] Busy hook fired for ptyId=${ptyId}`);
            activityMonitor.setBusy(ptyId);
            res.writeHead(200);
            res.end('ok');
            return;
          }
          if (url.pathname === '/hook/stage') {
            const stage = url.searchParams.get('stage') as TaskStage | null;
            const validStages = TASK_STAGES.map((s) => s.key);
            if (!stage || !validStages.includes(stage)) {
              res.writeHead(400);
              res.end(`Invalid stage. Valid: ${validStages.join(', ')}`);
              return;
            }
            console.error(`[HookServer] Stage hook fired for ptyId=${ptyId} stage=${stage}`);
            try {
              const db = getDb();
              db.update(tasks)
                .set({ stage, updatedAt: new Date().toISOString() })
                .where(eq(tasks.id, ptyId))
                .run();
              // Look up the task's projectId and path to broadcast + inject prompt
              const task = db
                .select({ projectId: tasks.projectId, path: tasks.path })
                .from(tasks)
                .where(eq(tasks.id, ptyId))
                .get();
              // Broadcast to renderer so the board updates live
              const win = BrowserWindow.getAllWindows()[0];
              if (win && !win.isDestroyed()) {
                win.webContents.send('app:taskStageChanged', {
                  taskId: ptyId,
                  stage,
                  projectId: task?.projectId,
                });
              }
              // Inject the new stage's prompt into the PTY
              if (task?.path) {
                try {
                  const prompt = StagePromptService.getPrompt(task.path, stage);
                  const templated = StagePromptService.template(prompt, ptyId);
                  writePty(ptyId, templated + '\r');
                } catch (promptErr) {
                  console.error('[HookServer] Stage prompt injection failed:', promptErr);
                }
              }
              res.writeHead(200);
              res.end('ok');
            } catch (err) {
              console.error('[HookServer] Stage update failed:', err);
              res.writeHead(500);
              res.end('error');
            }
            return;
          }
          if (url.pathname === '/hook/summary') {
            const text = url.searchParams.get('text');
            if (!text) {
              res.writeHead(400);
              res.end('Missing text parameter');
              return;
            }
            const summary = decodeURIComponent(text).slice(0, 1000);
            console.error(
              `[HookServer] Summary hook fired for ptyId=${ptyId} text="${summary.slice(0, 50)}..."`,
            );
            try {
              const db = getDb();
              db.update(tasks)
                .set({ summary, updatedAt: new Date().toISOString() })
                .where(eq(tasks.id, ptyId))
                .run();
              const task = db
                .select({ projectId: tasks.projectId })
                .from(tasks)
                .where(eq(tasks.id, ptyId))
                .get();
              const win = BrowserWindow.getAllWindows()[0];
              if (win && !win.isDestroyed()) {
                win.webContents.send('app:taskSummaryChanged', {
                  taskId: ptyId,
                  summary,
                  projectId: task?.projectId,
                });
              }
              res.writeHead(200);
              res.end('ok');
            } catch (err) {
              console.error('[HookServer] Summary update failed:', err);
              res.writeHead(500);
              res.end('error');
            }
            return;
          }
          if (url.pathname === '/hook/artifact') {
            const filePath = url.searchParams.get('path');
            const name = url.searchParams.get('name') || undefined;
            const type = (url.searchParams.get('type') || 'image') as
              | 'screenshot'
              | 'image'
              | 'diagram';
            if (!filePath) {
              res.writeHead(400);
              res.end('Missing path parameter');
              return;
            }
            console.error(`[HookServer] Artifact hook fired for ptyId=${ptyId} path=${filePath}`);
            try {
              const artifact = ArtifactStorageService.storeFile(ptyId, filePath, name, type);
              const win = BrowserWindow.getAllWindows()[0];
              if (win && !win.isDestroyed()) {
                win.webContents.send('app:artifactAdded', {
                  taskId: ptyId,
                  artifact,
                });
              }
              res.writeHead(200);
              res.end(JSON.stringify({ ok: true, id: artifact.id }));
            } catch (err) {
              console.error('[HookServer] Artifact store failed:', err);
              res.writeHead(500);
              res.end(String(err));
            }
            return;
          }
        }

        // Notification hook — receives JSON on stdin with:
        //   notification_type: 'permission_prompt' | 'idle_prompt' | 'auth_success' | 'elicitation_dialog'
        //   message: string (e.g. "Claude needs your permission to use Bash")
        //   title: string | undefined (e.g. "Permission needed")
        //   session_id, transcript_path, cwd, permission_mode, hook_event_name
        if (req.method === 'POST' && ptyId && url.pathname === '/hook/notification') {
          let body = '';
          req.on('data', (chunk: Buffer) => {
            body += chunk.toString();
          });
          req.on('end', () => {
            try {
              const payload = JSON.parse(body);
              const notificationType: string = payload.notification_type;
              const message: string | undefined = payload.message;
              console.error(
                `[HookServer] Notification hook fired for ptyId=${ptyId} type=${notificationType}`,
              );

              if (notificationType === 'permission_prompt') {
                activityMonitor.setWaitingForPermission(ptyId);
                // Use the message from Claude Code when available (e.g. "Claude needs your
                // permission to use Bash"), otherwise fall back to a generic message.
                const taskName = this.getTaskName(ptyId);
                const notifBody = message
                  ? `${taskName}: ${message}`
                  : `${taskName} needs permission`;
                this.showDesktopNotification(ptyId, notifBody);
              } else if (notificationType === 'idle_prompt') {
                activityMonitor.setIdle(ptyId);
                this.showDesktopNotification(ptyId);
              }
            } catch (err) {
              console.error('[HookServer] Failed to parse notification body:', err);
            }
            res.writeHead(200);
            res.end('ok');
          });
          return;
        }

        res.writeHead(404);
        res.end();
      });

      this.server.listen(0, '127.0.0.1', () => {
        const addr = this.server!.address();
        if (addr && typeof addr === 'object') {
          this._port = addr.port;
          console.error(`[HookServer] Listening on 127.0.0.1:${this._port}`);
          resolve(this._port);
        } else {
          reject(new Error('Failed to get hook server address'));
        }
      });

      this.server.on('error', reject);
    });
  }

  stop(): void {
    if (this.server) {
      this.server.close();
      this.server = null;
      this._port = 0;
    }
  }
}

export const hookServer = new HookServerImpl();
