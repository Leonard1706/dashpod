import React, { useEffect, useCallback } from 'react';
import { X, ChevronLeft, ChevronRight, Image } from 'lucide-react';
import type { Artifact } from '../../shared/types';

interface ArtifactLightboxProps {
  artifacts: Artifact[];
  currentIndex: number;
  onClose: () => void;
  onNavigate: (index: number) => void;
}

export function ArtifactLightbox({
  artifacts,
  currentIndex,
  onClose,
  onNavigate,
}: ArtifactLightboxProps) {
  const artifact = artifacts[currentIndex];
  const hasPrev = currentIndex > 0;
  const hasNext = currentIndex < artifacts.length - 1;

  const handleKeyDown = useCallback(
    (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
      if (e.key === 'ArrowLeft' && hasPrev) onNavigate(currentIndex - 1);
      if (e.key === 'ArrowRight' && hasNext) onNavigate(currentIndex + 1);
    },
    [onClose, onNavigate, currentIndex, hasPrev, hasNext],
  );

  useEffect(() => {
    document.addEventListener('keydown', handleKeyDown);
    return () => document.removeEventListener('keydown', handleKeyDown);
  }, [handleKeyDown]);

  if (!artifact) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 backdrop-blur-sm"
      onClick={onClose}
    >
      {/* Close button */}
      <button
        onClick={onClose}
        className="absolute top-4 right-4 p-2 rounded-lg bg-white/10 text-white/70 hover:text-white hover:bg-white/20 transition-colors z-10"
      >
        <X size={18} />
      </button>

      {/* Navigation arrows */}
      {hasPrev && (
        <button
          onClick={(e) => {
            e.stopPropagation();
            onNavigate(currentIndex - 1);
          }}
          className="absolute left-4 top-1/2 -translate-y-1/2 p-2 rounded-lg bg-white/10 text-white/70 hover:text-white hover:bg-white/20 transition-colors z-10"
        >
          <ChevronLeft size={20} />
        </button>
      )}
      {hasNext && (
        <button
          onClick={(e) => {
            e.stopPropagation();
            onNavigate(currentIndex + 1);
          }}
          className="absolute right-4 top-1/2 -translate-y-1/2 p-2 rounded-lg bg-white/10 text-white/70 hover:text-white hover:bg-white/20 transition-colors z-10"
        >
          <ChevronRight size={20} />
        </button>
      )}

      {/* Image */}
      <div
        className="max-w-[90vw] max-h-[85vh] flex flex-col items-center gap-3"
        onClick={(e) => e.stopPropagation()}
      >
        {artifact.mimeType?.startsWith('image/') ? (
          <img
            src={`dash-artifact://${artifact.filePath}`}
            alt={artifact.name}
            className="max-w-full max-h-[80vh] object-contain rounded-lg shadow-2xl"
            draggable={false}
          />
        ) : (
          <div className="w-64 h-64 flex items-center justify-center rounded-lg bg-white/5 border border-white/10">
            <Image size={48} className="text-white/30" />
          </div>
        )}
        <div className="text-center">
          <p className="text-[13px] text-white/80 font-medium">{artifact.name}</p>
          <p className="text-[11px] text-white/40 mt-0.5">
            {artifacts.length > 1 && `${currentIndex + 1} of ${artifacts.length}`}
            {artifact.sizeBytes &&
              ` · ${artifact.sizeBytes < 1024 * 1024 ? `${Math.round(artifact.sizeBytes / 1024)}KB` : `${(artifact.sizeBytes / 1024 / 1024).toFixed(1)}MB`}`}
          </p>
        </div>
      </div>
    </div>
  );
}
