import React, { useState, useEffect, useCallback, useRef } from 'react';
import { X, RotateCcw } from 'lucide-react';
import type { TaskStage } from '../../../shared/types';

interface StageConfigPopoverProps {
  stage: TaskStage;
  label: string;
  projectPath: string;
  anchorRect: DOMRect;
  onClose: () => void;
}

export function StageConfigPopover({
  stage,
  label,
  projectPath,
  anchorRect,
  onClose,
}: StageConfigPopoverProps) {
  const [prompt, setPrompt] = useState('');
  const [isCustom, setIsCustom] = useState(false);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const popoverRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    (async () => {
      setLoading(true);
      try {
        const res = await window.electronAPI.stagePromptGet({ projectPath, stage });
        if (res.success && res.data) {
          setPrompt(res.data.prompt);
          setIsCustom(res.data.isCustom);
        }
      } catch {
        // Best effort
      } finally {
        setLoading(false);
      }
    })();
  }, [projectPath, stage]);

  // Close on click outside
  useEffect(() => {
    function handleClick(e: MouseEvent) {
      if (popoverRef.current && !popoverRef.current.contains(e.target as Node)) {
        onClose();
      }
    }
    document.addEventListener('mousedown', handleClick);
    return () => document.removeEventListener('mousedown', handleClick);
  }, [onClose]);

  // Close on Escape
  useEffect(() => {
    function handleKey(e: KeyboardEvent) {
      if (e.key === 'Escape') onClose();
    }
    document.addEventListener('keydown', handleKey);
    return () => document.removeEventListener('keydown', handleKey);
  }, [onClose]);

  const handleSave = useCallback(async () => {
    setSaving(true);
    try {
      await window.electronAPI.stagePromptSave({ projectPath, stage, content: prompt });
      setIsCustom(true);
    } catch {
      // Best effort
    } finally {
      setSaving(false);
    }
  }, [projectPath, stage, prompt]);

  const handleReset = useCallback(async () => {
    setSaving(true);
    try {
      await window.electronAPI.stagePromptDelete({ projectPath, stage });
      // Re-fetch default
      const res = await window.electronAPI.stagePromptGet({ projectPath, stage });
      if (res.success && res.data) {
        setPrompt(res.data.prompt);
        setIsCustom(false);
      }
    } catch {
      // Best effort
    } finally {
      setSaving(false);
    }
  }, [projectPath, stage]);

  // Position below anchor
  const top = anchorRect.bottom + 4;
  const left = Math.max(8, anchorRect.left);

  return (
    <div
      ref={popoverRef}
      className="fixed z-50 w-[400px] rounded-xl border border-border/60 bg-[hsl(var(--surface-0))] shadow-lg animate-fade-in"
      style={{ top, left }}
    >
      {/* Header */}
      <div className="flex items-center justify-between px-4 py-2.5 border-b border-border/40">
        <div className="flex items-center gap-2">
          <span className="text-[13px] font-semibold text-foreground">{label}</span>
          <span
            className={`px-1.5 py-0.5 rounded text-[9px] font-medium ${
              isCustom ? 'bg-primary/10 text-primary' : 'bg-accent/60 text-muted-foreground'
            }`}
          >
            {isCustom ? 'Custom' : 'Default'}
          </span>
        </div>
        <button
          onClick={onClose}
          className="p-1 rounded-md text-muted-foreground hover:text-foreground hover:bg-accent/60 transition-colors"
        >
          <X size={14} strokeWidth={1.8} />
        </button>
      </div>

      {/* Content */}
      <div className="p-4">
        <label className="text-[11px] text-muted-foreground/60 mb-1.5 block">
          Stage prompt (sent to agent when entering this stage)
        </label>
        {loading ? (
          <div className="h-[120px] flex items-center justify-center text-[12px] text-muted-foreground/40">
            Loading...
          </div>
        ) : (
          <textarea
            value={prompt}
            onChange={(e) => setPrompt(e.target.value)}
            rows={6}
            className="w-full rounded-md border border-border/60 bg-background px-3 py-2 text-[11px] font-mono text-foreground placeholder:text-muted-foreground/40 resize-y focus:outline-none focus:ring-1 focus:ring-primary/40 leading-relaxed"
          />
        )}

        <div className="text-[10px] text-muted-foreground/40 mt-1.5">
          Use <code className="px-1 rounded bg-accent/40 text-[9px]">{'{port}'}</code> and{' '}
          <code className="px-1 rounded bg-accent/40 text-[9px]">{'{taskId}'}</code>, and{' '}
          <code className="px-1 rounded bg-accent/40 text-[9px]">{'{taskStatePath}'}</code> as
          placeholders. Stored at{' '}
          <code className="px-1 rounded bg-accent/40 text-[9px]">
            .dash/stage-prompts/{stage}.md
          </code>
        </div>
      </div>

      {/* Footer */}
      <div className="flex items-center justify-between px-4 py-2.5 border-t border-border/40">
        {isCustom ? (
          <button
            onClick={handleReset}
            disabled={saving}
            className="flex items-center gap-1 px-2 py-1 rounded-md text-[11px] text-muted-foreground hover:text-foreground hover:bg-accent/60 transition-colors disabled:opacity-40"
          >
            <RotateCcw size={11} strokeWidth={1.8} />
            Reset to Default
          </button>
        ) : (
          <div />
        )}
        <button
          onClick={handleSave}
          disabled={saving || loading}
          className="px-3 py-1 rounded-md bg-primary text-[hsl(var(--background))] text-[11px] font-medium hover:bg-primary/90 transition-colors disabled:opacity-40"
        >
          {saving ? 'Saving...' : 'Save'}
        </button>
      </div>
    </div>
  );
}
