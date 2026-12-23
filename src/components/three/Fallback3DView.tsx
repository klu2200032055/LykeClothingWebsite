import React from 'react';
import { Layers } from 'lucide-react';

interface Fallback3DViewProps {
  imageUrl?: string;
  alt?: string;
  colorHex?: string;
  onRetry3D?: () => void;
  compact?: boolean;
}

export function Fallback3DView({
  imageUrl = '/images/prod-overcoat-black.jpg',
  alt = 'Garment studio view',
  colorHex,
  onRetry3D,
  compact = false,
}: Fallback3DViewProps) {
  return (
    <div
      className={`relative flex w-full items-center justify-center overflow-hidden bg-sand-pale ${
        compact ? 'h-full min-h-[320px]' : 'h-full min-h-[440px]'
      }`}
    >
      <img
        src={imageUrl}
        alt={alt}
        className="h-full w-full object-cover object-center transition-transform duration-700 hover:scale-[1.02]"
      />
      <div className="absolute inset-x-0 bottom-0 flex items-center justify-between bg-gradient-to-t from-obsidian/70 via-obsidian/30 to-transparent p-5 text-ivory">
        <div className="flex items-center gap-2.5">
          {colorHex && (
            <span
              className="h-3 w-3 rounded-full border border-ivory/60"
              style={{ backgroundColor: colorHex }}
            />
          )}
          <span className="text-[10px] uppercase tracking-[0.2em]">
            Editorial Studio Fallback
          </span>
        </div>
        {onRetry3D && (
          <button
            onClick={onRetry3D}
            className="inline-flex items-center gap-1.5 border border-ivory/40 bg-obsidian/40 px-3 py-1.5 text-[10px] uppercase tracking-[0.18em] text-ivory backdrop-blur-sm transition-colors hover:bg-ivory hover:text-obsidian"
          >
            <Layers className="h-3 w-3" />
            Enable 3D
          </button>
        )}
      </div>
    </div>
  );
}
