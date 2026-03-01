import * as fs from 'fs';
import * as path from 'path';
import * as os from 'os';
import * as readline from 'readline';
import type { TranscriptMessage, SessionEntry } from '@shared/types';

/**
 * Claude Code stores projects at ~/.claude/projects/-{cwd-with-slashes-replaced}/.
 * Each project dir contains per-session JSONL files.
 */
function projectDir(cwd: string): string {
  const normalized = cwd.replace(/^\//, '').replace(/\//g, '-');
  return path.join(os.homedir(), '.claude', 'projects', `-${normalized}`);
}

export class TranscriptService {
  /**
   * Find sessions by scanning for JSONL files in the project directory.
   * Falls back to directory scanning since sessions-index.json may not exist.
   */
  static findSessions(cwd: string): SessionEntry[] {
    const dir = projectDir(cwd);

    if (!fs.existsSync(dir)) {
      return [];
    }

    try {
      const files = fs.readdirSync(dir);
      const jsonlFiles = files.filter((f) => f.endsWith('.jsonl'));

      const entries: SessionEntry[] = [];

      for (const file of jsonlFiles) {
        const sessionId = file.replace('.jsonl', '');
        const filePath = path.join(dir, file);
        try {
          const stat = fs.statSync(filePath);

          // Peek at first user message for summary
          let firstPrompt = '';
          const fd = fs.openSync(filePath, 'r');
          const buf = Buffer.alloc(8192);
          const bytesRead = fs.readSync(fd, buf, 0, 8192, 0);
          fs.closeSync(fd);
          const head = buf.toString('utf-8', 0, bytesRead);
          for (const line of head.split('\n')) {
            if (!line.trim()) continue;
            try {
              const obj = JSON.parse(line);
              if (obj.type === 'user') {
                firstPrompt = this.extractTextFromMessage(obj.message);
                if (firstPrompt.length > 100) firstPrompt = firstPrompt.slice(0, 100) + '...';
                break;
              }
            } catch {
              // Skip
            }
          }

          entries.push({
            sessionId,
            summary: firstPrompt,
            messageCount: 0,
            firstPrompt,
            modified: stat.mtime.toISOString(),
          });
        } catch {
          // Skip unreadable files
        }
      }

      // Sort by modified desc (newest first)
      entries.sort((a, b) => new Date(b.modified).getTime() - new Date(a.modified).getTime());

      return entries;
    } catch {
      return [];
    }
  }

  /**
   * Read transcript messages from a JSONL file.
   * Returns the last `limit` user/assistant text messages.
   */
  static async readTranscript(jsonlPath: string, limit = 50): Promise<TranscriptMessage[]> {
    if (!fs.existsSync(jsonlPath)) {
      return [];
    }

    const messages: TranscriptMessage[] = [];

    try {
      const stream = fs.createReadStream(jsonlPath, { encoding: 'utf-8' });
      const rl = readline.createInterface({ input: stream, crlfDelay: Infinity });

      for await (const line of rl) {
        if (!line.trim()) continue;
        try {
          const entry = JSON.parse(line);
          const msg = this.parseEntry(entry);
          if (msg) {
            messages.push(msg);
          }
        } catch {
          // Skip malformed lines
        }
      }
    } catch {
      return [];
    }

    // Return last N messages
    if (messages.length > limit) {
      return messages.slice(-limit);
    }
    return messages;
  }

  /**
   * Convenience: get the latest session's transcript for a cwd.
   */
  static async getLatestTranscript(
    cwd: string,
    limit = 50,
  ): Promise<{ session: SessionEntry | null; messages: TranscriptMessage[] }> {
    const sessions = this.findSessions(cwd);
    if (sessions.length === 0) {
      return { session: null, messages: [] };
    }

    const session = sessions[0];
    const jsonlPath = this.getSessionPath(cwd, session.sessionId);
    const messages = await this.readTranscript(jsonlPath, limit);

    return { session, messages };
  }

  /**
   * Parse a JSONL entry into a TranscriptMessage, or null if it should be skipped.
   *
   * Claude Code JSONL format:
   * { type: 'user'|'assistant', message: { role, content: [...blocks] }, timestamp, ... }
   */
  private static parseEntry(entry: Record<string, unknown>): TranscriptMessage | null {
    const type = entry.type as string | undefined;

    if (type !== 'user' && type !== 'assistant') {
      return null; // Skip system, progress, queue-operation, etc.
    }

    const text = this.extractTextFromMessage(entry.message);
    const toolUse = this.extractToolUseFromMessage(entry.message);

    // Skip entries with no text and no tool use (tool results, empty turns)
    if (!text && toolUse.length === 0) return null;

    // For tool-only entries (no text), show tool names as content
    const content = text || `Used: ${toolUse.join(', ')}`;

    return {
      role: type === 'user' ? 'user' : 'assistant',
      content,
      timestamp: (entry.timestamp as string) || '',
      toolUse: toolUse.length > 0 ? toolUse : undefined,
    };
  }

  /**
   * Extract text content from a Claude Code message.
   * Message format: { role: string, content: Array<{ type: 'text', text: string } | ...> }
   */
  private static extractTextFromMessage(msg: unknown): string {
    if (!msg || typeof msg !== 'object') return '';

    // message is { role, content: [...] }
    const obj = msg as Record<string, unknown>;
    const content = obj.content;

    if (typeof content === 'string') return content;

    if (Array.isArray(content)) {
      const textParts: string[] = [];
      for (const block of content) {
        if (typeof block === 'string') {
          textParts.push(block);
        } else if (block && typeof block === 'object') {
          const b = block as Record<string, unknown>;
          if (b.type === 'text' && typeof b.text === 'string' && b.text.trim()) {
            textParts.push(b.text);
          }
        }
      }
      return textParts.join('\n');
    }

    return '';
  }

  /** Extract tool_use names from a Claude Code message. */
  private static extractToolUseFromMessage(msg: unknown): string[] {
    if (!msg || typeof msg !== 'object') return [];

    const obj = msg as Record<string, unknown>;
    const content = obj.content;
    if (!Array.isArray(content)) return [];

    const tools: string[] = [];
    for (const block of content) {
      if (block && typeof block === 'object') {
        const b = block as Record<string, unknown>;
        if (b.type === 'tool_use' && typeof b.name === 'string') {
          if (!tools.includes(b.name)) {
            tools.push(b.name);
          }
        }
      }
    }
    return tools;
  }

  /** Get the JSONL path for a session. */
  static getSessionPath(cwd: string, sessionId: string): string {
    return path.join(projectDir(cwd), `${sessionId}.jsonl`);
  }

  /** Get the project directory path for a cwd. */
  static getProjectDir(cwd: string): string {
    return projectDir(cwd);
  }
}
