import * as fs from 'fs';
import * as path from 'path';
import type { TaskStage } from '@shared/types';
import { AgentStateService } from './AgentStateService';
import { hookServer } from './HookServer';

const DEFAULT_PROMPTS: Record<TaskStage, string> = {
  backlog:
    'This task is in the backlog. Re-read {taskStatePath}. Wait for the human to move you to Planning before starting work.',
  planning:
    "You are in the Planning stage. Re-read {taskStatePath}; it is the durable Dash task contract if context is compacted. Create a detailed implementation plan: list the files you'll modify, the approach, any risks, and open questions. Present the plan clearly for human review. Do NOT write code yet. When the human approves your plan inside this Claude session, promote yourself to Implementing: curl -s http://127.0.0.1:{port}/hook/stage?ptyId={taskId}\\&stage=implementing",
  implementing:
    'You are in the Implementing stage. Re-read {taskStatePath}; it is the durable Dash task contract if context is compacted. Follow the approved plan. Write code, run targeted tests, and verify the change. Create artifacts when useful, especially for UI, flows, or diagrams. Keep the board summary current. When implementation is complete and verified, promote to Review: curl -s http://127.0.0.1:{port}/hook/stage?ptyId={taskId}\\&stage=review\n\nYou can attach screenshots or diagrams as artifacts visible on the board: curl -s "http://127.0.0.1:{port}/hook/artifact?ptyId={taskId}&path=/absolute/path/to/image.png&name=description&type=screenshot"\nYou can set a brief task summary visible on the board: curl -s "http://127.0.0.1:{port}/hook/summary?ptyId={taskId}&text=your+summary+here"',
  review:
    'You are in the Review stage. Re-read {taskStatePath}; it is the durable Dash task contract if context is compacted. Summarize what was changed: list all modified files with a one-line description. Run final verification (type-check, tests). Update the board summary: curl -s "http://127.0.0.1:{port}/hook/summary?ptyId={taskId}&text=your+summary+here". Wait for the human to review. Do not promote yourself from this stage or move to Done.',
  done: 'This task is complete. Done is human-owned.',
};

function promptDir(projectPath: string): string {
  return path.join(projectPath, '.dash', 'stage-prompts');
}

function promptFile(projectPath: string, stage: TaskStage): string {
  return path.join(promptDir(projectPath), `${stage}.md`);
}

export class StagePromptService {
  static getPrompt(projectPath: string, stage: TaskStage): string {
    const filePath = promptFile(projectPath, stage);
    try {
      if (fs.existsSync(filePath)) {
        return fs.readFileSync(filePath, 'utf-8');
      }
    } catch {
      // Fall through to default
    }
    return DEFAULT_PROMPTS[stage] || '';
  }

  static savePrompt(projectPath: string, stage: TaskStage, content: string): void {
    const dir = promptDir(projectPath);
    if (!fs.existsSync(dir)) {
      fs.mkdirSync(dir, { recursive: true });
    }
    fs.writeFileSync(promptFile(projectPath, stage), content, 'utf-8');
  }

  static isCustom(projectPath: string, stage: TaskStage): boolean {
    return fs.existsSync(promptFile(projectPath, stage));
  }

  static deletePrompt(projectPath: string, stage: TaskStage): void {
    const filePath = promptFile(projectPath, stage);
    try {
      if (fs.existsSync(filePath)) {
        fs.unlinkSync(filePath);
      }
    } catch {
      // Best effort
    }
  }

  static getDefault(stage: TaskStage): string {
    return DEFAULT_PROMPTS[stage] || '';
  }

  /** Template {port} and {taskId} placeholders in a stage prompt. */
  static template(prompt: string, taskId: string): string {
    const port = hookServer.port;
    return prompt
      .replace(/\{port\}/g, String(port))
      .replace(/\{taskId\}/g, taskId)
      .replace(/\{taskStatePath\}/g, AgentStateService.taskStateRelativePath(taskId));
  }
}
