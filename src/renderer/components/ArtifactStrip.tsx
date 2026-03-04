import React, { useState } from 'react';
import { X, Image, Trash2 } from 'lucide-react';
import type { Artifact } from '../../shared/types';
import { ArtifactLightbox } from './ArtifactLightbox';

interface ArtifactStripProps {
  artifacts: Artifact[];
  onDelete: (id: string) => void;
}

export function ArtifactStrip({ artifacts, onDelete }: ArtifactStripProps) {
  const [lightboxIndex, setLightboxIndex] = useState<number | null>(null);

  if (artifacts.length === 0) return null;

  return (
    <>
      <div className="flex items-center gap-2 px-4 py-2 border-b border-border/40 bg-[hsl(var(--surface-0))] overflow-x-auto scrollbar-none">
        <span className="text-[10px] text-muted-foreground/50 uppercase tracking-wider font-medium flex-shrink-0">
          Artifacts
        </span>
        {artifacts.map((artifact, i) => (
          <div
            key={artifact.id}
            className="group relative flex-shrink-0 rounded-md overflow-hidden border border-border/50 hover:border-border transition-colors cursor-pointer"
            onClick={() => setLightboxIndex(i)}
          >
            {artifact.thumbnailPath || artifact.mimeType?.startsWith('image/') ? (
              <img
                src={`dash-artifact://${artifact.thumbnailPath || artifact.filePath}`}
                alt={artifact.name}
                className="h-12 w-auto max-w-[100px] object-cover"
                draggable={false}
              />
            ) : (
              <div className="h-12 w-12 flex items-center justify-center bg-accent/40">
                <Image size={16} className="text-muted-foreground/40" />
              </div>
            )}
            <button
              onClick={(e) => {
                e.stopPropagation();
                onDelete(artifact.id);
              }}
              className="absolute top-0.5 right-0.5 p-0.5 rounded bg-black/60 text-white/70 hover:text-white opacity-0 group-hover:opacity-100 transition-opacity"
              title="Delete artifact"
            >
              <X size={10} />
            </button>
            <div className="absolute bottom-0 left-0 right-0 bg-gradient-to-t from-black/60 to-transparent px-1 py-0.5 opacity-0 group-hover:opacity-100 transition-opacity">
              <p className="text-[8px] text-white/80 truncate">{artifact.name}</p>
            </div>
          </div>
        ))}
      </div>

      {lightboxIndex !== null && (
        <ArtifactLightbox
          artifacts={artifacts}
          currentIndex={lightboxIndex}
          onClose={() => setLightboxIndex(null)}
          onNavigate={setLightboxIndex}
        />
      )}
    </>
  );
}
