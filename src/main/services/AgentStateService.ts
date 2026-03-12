import * as fs from 'fs';
import * as path from 'path';
import type { Task, TaskStage } from '@shared/types';
import { hookServer } from './HookServer';

type AgentTask = Pick<
  Task,
  | 'id'
  | 'name'
  | 'path'
  | 'branch'
  | 'stage'
  | 'summary'
  | 'description'
  | 'linkedIssues'
  | 'linkedIssuesData'
>;

const STAGE_LABELS: Record<TaskStage, string> = {
  backlog: 'Backlog',
  planning: 'Planning',
  implementing: 'Implementing',
  review: 'Review',
  done: 'Done',
};

const BOARD_LABELS: Record<TaskStage, string> = {
  backlog: 'Backlog',
  planning: 'Working',
  implementing: 'Working',
  review: 'Review',
  done: 'Done',
};

function taskStateDir(cwd: string): string {
  return path.join(cwd, '.dash', 'tasks');
}

export class AgentStateService {
  static taskStateRelativePath(taskId: string): string {
    return `.dash/tasks/${taskId}.md`;
  }

  static taskStateAbsolutePath(cwd: string, taskId: string): string {
    return path.join(taskStateDir(cwd), `${taskId}.md`);
  }

  static writeTaskState(task: AgentTask, opts?: { gitRemote?: string | null }): void {
    if (!task.path) return;

    const dir = taskStateDir(task.path);
    const filePath = this.taskStateAbsolutePath(task.path, task.id);

    try {
      if (!fs.existsSync(dir)) {
        fs.mkdirSync(dir, { recursive: true });
      }
      fs.writeFileSync(filePath, this.buildTaskState(task, opts), 'utf-8');
    } catch (err) {
      console.error('[AgentStateService] Failed to write task state:', err);
    }
  }

  private static buildTaskState(task: AgentTask, opts?: { gitRemote?: string | null }): string {
    const port = hookServer.port;
    const promoteImplementing = `curl -s http://127.0.0.1:${port}/hook/stage?ptyId=${task.id}&stage=implementing`;
    const promoteReview = `curl -s http://127.0.0.1:${port}/hook/stage?ptyId=${task.id}&stage=review`;
    const updateSummary = `curl -s "http://127.0.0.1:${port}/hook/summary?ptyId=${task.id}&text=your+summary+here"`;
    const attachArtifact = `curl -s "http://127.0.0.1:${port}/hook/artifact?ptyId=${task.id}&path=/absolute/path/to/image.png&name=description&type=screenshot"`;

    const issueLines = (task.linkedIssuesData ?? []).map((issue) => {
      const url = opts?.gitRemote ? this.issueUrl(opts.gitRemote, issue.number) : null;
      return url
        ? `- #${issue.number} ${issue.title} (${url})`
        : `- #${issue.number} ${issue.title}`;
    });

    if (issueLines.length === 0 && task.linkedIssues?.length) {
      for (const issueNumber of task.linkedIssues) {
        const url = opts?.gitRemote ? this.issueUrl(opts.gitRemote, issueNumber) : null;
        issueLines.push(url ? `- #${issueNumber} (${url})` : `- #${issueNumber}`);
      }
    }

    const stageGuidance = this.stageGuidance(task.stage, {
      promoteImplementing,
      promoteReview,
      updateSummary,
      attachArtifact,
    });

    const lines = [
      '# Dash Agent State',
      '',
      'This file is the durable Dash task contract.',
      'If conversation context is compacted or reset, re-read this file before continuing.',
      '',
      '## Task',
      `- Task ID: ${task.id}`,
      `- Task Name: ${task.name}`,
      `- Internal Stage: ${STAGE_LABELS[task.stage]}`,
      `- Board Column: ${BOARD_LABELS[task.stage]}`,
      `- Branch: ${task.branch || '(none)'}`,
      '',
      '## Summary',
      task.summary ? task.summary : '(none yet)',
      '',
      '## Description',
      task.description ? task.description : '(none)',
      '',
      '## Linked Issues',
      ...(issueLines.length > 0 ? issueLines : ['(none)']),
      '',
      '## Durable Rules',
      '- Planning and Implementing both appear as Working on the board, but they are different internal stages.',
      '- Done is human-owned. Do not promote yourself to done.',
      '- Use the stage hook only when you genuinely intend to change Dash stage.',
      '- During implementation, create artifacts when they add value, especially for UI, flows, screenshots, and diagrams.',
      '- Before promoting to Review, update the task summary and complete verification.',
      '',
      '## Current Stage Guidance',
      ...stageGuidance,
      '',
      '## Hook Commands',
      `- Promote to Implementing: ${promoteImplementing}`,
      `- Promote to Review: ${promoteReview}`,
      `- Update Summary: ${updateSummary}`,
      `- Attach Artifact: ${attachArtifact}`,
      '',
    ];

    return lines.join('\n');
  }

  private static stageGuidance(
    stage: TaskStage,
    commands: {
      promoteImplementing: string;
      promoteReview: string;
      updateSummary: string;
      attachArtifact: string;
    },
  ): string[] {
    switch (stage) {
      case 'backlog':
        return [
          '- Wait for the human to move the task to Planning before starting work.',
          '- Read linked issues and description so you are ready when the session starts.',
        ];
      case 'planning':
        return [
          '- Produce a concrete implementation plan: files, approach, risks, and open questions.',
          '- Do not write code yet.',
          `- When the human approves the plan inside Claude, promote to Implementing with: ${commands.promoteImplementing}`,
        ];
      case 'implementing':
        return [
          '- Execute the approved plan and verify the changes with targeted tests/checks.',
          `- Create artifacts when useful with: ${commands.attachArtifact}`,
          `- Keep the board summary current with: ${commands.updateSummary}`,
          `- When implementation is complete and verified, promote to Review with: ${commands.promoteReview}`,
        ];
      case 'review':
        return [
          '- Summarize what changed and run final verification.',
          `- Update the board summary with: ${commands.updateSummary}`,
          '- Wait for human review. Do not promote to Done.',
        ];
      case 'done':
        return [
          '- This task is complete. Done is human-owned and terminal work should be finished.',
        ];
    }
  }

  private static issueUrl(gitRemote: string, issueNumber: number): string | null {
    const ssh = gitRemote.match(/git@github\.com:(.+?)(?:\.git)?$/);
    if (ssh) return `https://github.com/${ssh[1]}/issues/${issueNumber}`;
    const https = gitRemote.match(/https:\/\/github\.com\/(.+?)(?:\.git)?$/);
    if (https) return `https://github.com/${https[1]}/issues/${issueNumber}`;
    return null;
  }
}
