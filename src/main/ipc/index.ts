import { registerAppIpc } from './appIpc';
import { registerDbIpc } from './dbIpc';
import { registerWorktreeIpc } from './worktreeIpc';
import { registerPtyIpc } from './ptyIpc';
import { registerGitIpc } from './gitIpc';
import { registerGithubIpc } from './githubIpc';
import { registerStagePromptIpc } from './stagePromptIpc';
import { registerTranscriptIpc } from './transcriptIpc';
import { registerArtifactIpc } from './artifactIpc';
import { registerAutoUpdateIpc } from './autoUpdateIpc';

export function registerAllIpc(): void {
  registerAppIpc();
  registerDbIpc();
  registerWorktreeIpc();
  registerPtyIpc();
  registerGitIpc();
  registerGithubIpc();
  registerStagePromptIpc();
  registerTranscriptIpc();
  registerArtifactIpc();
  registerAutoUpdateIpc();
}
