import React, { useState, useEffect } from 'react';
import { X, Search, Download, Check } from 'lucide-react';
import type { GithubIssue } from '../../../shared/types';

interface ImportIssuesModalProps {
  projectPath: string;
  existingLinkedIssues: Set<number>;
  onImport: (issues: GithubIssue[]) => void;
  onClose: () => void;
}

export function ImportIssuesModal({
  projectPath,
  existingLinkedIssues,
  onImport,
  onClose,
}: ImportIssuesModalProps) {
  const [issues, setIssues] = useState<GithubIssue[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [query, setQuery] = useState('');
  const [selected, setSelected] = useState<Set<number>>(new Set());
  const [importing, setImporting] = useState(false);

  useEffect(() => {
    fetchIssues('');
  }, []);

  async function fetchIssues(q: string) {
    setLoading(true);
    setError(null);
    try {
      const resp = await window.electronAPI.githubSearchIssues(projectPath, q);
      if (resp.success && resp.data) {
        setIssues(resp.data);
      } else {
        setError(resp.error || 'Failed to fetch issues');
      }
    } catch {
      setError('Failed to fetch issues');
    } finally {
      setLoading(false);
    }
  }

  function toggleIssue(num: number) {
    setSelected((prev) => {
      const next = new Set(prev);
      if (next.has(num)) {
        next.delete(num);
      } else {
        next.add(num);
      }
      return next;
    });
  }

  async function handleImport() {
    const toImport = issues.filter((i) => selected.has(i.number));
    if (toImport.length === 0) return;
    setImporting(true);
    onImport(toImport);
  }

  const debounceRef = React.useRef<ReturnType<typeof setTimeout>>();

  function handleSearch(q: string) {
    setQuery(q);
    clearTimeout(debounceRef.current);
    debounceRef.current = setTimeout(() => fetchIssues(q), 400);
  }

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center modal-backdrop animate-fade-in"
      onClick={onClose}
    >
      <div
        className="bg-card border border-border/60 rounded-xl shadow-2xl shadow-black/40 w-[480px] max-h-[70vh] flex flex-col animate-slide-up overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div
          className="flex items-center justify-between px-5 h-12 border-b border-border/60 flex-shrink-0"
          style={{ background: 'hsl(var(--surface-2))' }}
        >
          <h2 className="text-[14px] font-semibold text-foreground">Import GitHub Issues</h2>
          <button
            onClick={onClose}
            className="p-1.5 rounded-lg hover:bg-accent text-foreground/50 hover:text-foreground transition-all duration-150"
          >
            <X size={14} strokeWidth={2} />
          </button>
        </div>

        {/* Search */}
        <div className="px-5 py-3 border-b border-border/40">
          <div className="relative">
            <Search
              size={13}
              strokeWidth={1.8}
              className="absolute left-2.5 top-1/2 -translate-y-1/2 text-muted-foreground/40"
            />
            <input
              type="text"
              value={query}
              onChange={(e) => handleSearch(e.target.value)}
              placeholder="Search issues..."
              className="w-full h-[32px] pl-8 pr-3 rounded-md border border-border/60 bg-background text-[12px] text-foreground placeholder:text-muted-foreground/40 focus:outline-none focus:ring-1 focus:ring-primary/40"
              autoFocus
            />
          </div>
        </div>

        {/* Issue list */}
        <div className="flex-1 overflow-y-auto p-2">
          {loading && issues.length === 0 ? (
            <div className="flex items-center justify-center py-8">
              <p className="text-[12px] text-muted-foreground/50">Loading issues...</p>
            </div>
          ) : error ? (
            <div className="flex items-center justify-center py-8">
              <p className="text-[12px] text-destructive/70">{error}</p>
            </div>
          ) : issues.length === 0 ? (
            <div className="flex items-center justify-center py-8">
              <p className="text-[12px] text-muted-foreground/50">No issues found</p>
            </div>
          ) : (
            issues.map((issue) => {
              const alreadyImported = existingLinkedIssues.has(issue.number);
              const isSelected = selected.has(issue.number);

              return (
                <button
                  key={issue.number}
                  onClick={() => !alreadyImported && toggleIssue(issue.number)}
                  disabled={alreadyImported}
                  className={`w-full flex items-start gap-3 px-3 py-2.5 rounded-lg text-left transition-colors ${
                    alreadyImported
                      ? 'opacity-40 cursor-default'
                      : isSelected
                        ? 'bg-primary/8'
                        : 'hover:bg-accent/40'
                  }`}
                >
                  <div
                    className={`w-4 h-4 mt-0.5 rounded border flex-shrink-0 flex items-center justify-center transition-colors ${
                      alreadyImported
                        ? 'border-border/40 bg-accent/40'
                        : isSelected
                          ? 'border-primary bg-primary'
                          : 'border-border/60'
                    }`}
                  >
                    {(isSelected || alreadyImported) && (
                      <Check
                        size={10}
                        strokeWidth={3}
                        className={alreadyImported ? 'text-muted-foreground/40' : 'text-white'}
                      />
                    )}
                  </div>
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-1.5">
                      <span className="text-[11px] text-muted-foreground/50 font-mono">
                        #{issue.number}
                      </span>
                      {alreadyImported && (
                        <span className="text-[9px] text-muted-foreground/40">imported</span>
                      )}
                    </div>
                    <p className="text-[12px] text-foreground/80 truncate">{issue.title}</p>
                    {issue.labels.length > 0 && (
                      <div className="flex items-center gap-1 mt-1">
                        {issue.labels.slice(0, 3).map((label) => (
                          <span
                            key={label}
                            className="px-1.5 py-0.5 rounded-full bg-accent/60 text-[9px] text-muted-foreground/60"
                          >
                            {label}
                          </span>
                        ))}
                      </div>
                    )}
                  </div>
                </button>
              );
            })
          )}
        </div>

        {/* Footer */}
        <div className="flex items-center justify-between px-5 py-3 border-t border-border/40">
          <span className="text-[11px] text-muted-foreground/50">
            {selected.size > 0 ? `${selected.size} selected` : 'Select issues to import'}
          </span>
          <button
            onClick={handleImport}
            disabled={selected.size === 0 || importing}
            className="flex items-center gap-1.5 px-3 h-[30px] rounded-md bg-primary text-[hsl(var(--background))] text-[11px] font-medium hover:bg-primary/90 transition-colors disabled:opacity-40 disabled:pointer-events-none"
          >
            <Download size={12} strokeWidth={1.8} />
            {importing ? 'Importing...' : `Import ${selected.size > 0 ? selected.size : ''}`}
          </button>
        </div>
      </div>
    </div>
  );
}
