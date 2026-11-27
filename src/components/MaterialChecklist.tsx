import React, { useMemo, useState } from 'react';
import { CheckSquare, Square, Package, Filter, Sparkles, ArrowRightLeft } from 'lucide-react';
import { BLOCK_MAP, SOLID_PALETTE_BLOCKS } from '../data/blocks';
import type { BlockAtlasResult } from '../engine/textureAtlas';
import type {
  Language,
  MaterialCountItem,
  SliceAxis,
  SubstitutionSuggestion,
  VoxelGridSerialized
} from '../types/project';

interface MaterialChecklistProps {
  grid: VoxelGridSerialized;
  atlas: BlockAtlasResult;
  sliceAxis: SliceAxis;
  currentSlice: number;
  highlightedBlockId: string | null;
  onSelectHighlight: (blockId: string | null) => void;
  collectedBlockIds: string[];
  onToggleCollected: (blockId: string) => void;
  onApplyReskin: (fromBlockId: string, toBlockId: string) => void;
  lang: Language;
}

export const MaterialChecklist: React.FC<MaterialChecklistProps> = ({
  grid,
  atlas,
  sliceAxis,
  currentSlice,
  highlightedBlockId,
  onSelectHighlight,
  collectedBlockIds,
  onToggleCollected,
  onApplyReskin,
  lang
}) => {
  const [onlyCurrentLayer, setOnlyCurrentLayer] = useState(false);
  const [reskinSource, setReskinSource] = useState<string | null>(null);

  const collectedSet = useMemo(() => new Set(collectedBlockIds), [collectedBlockIds]);

  const activeMaterials = useMemo((): MaterialCountItem[] => {
    if (!onlyCurrentLayer) return grid.materials;

    const counts = new Map<string, number>();
    const supCounts = new Map<string, number>();
    const { sizeX, sizeY, sizeZ, data, supportMask, palette } = grid;
    const lin = (x: number, y: number, z: number) => x + z * sizeX + y * sizeX * sizeZ;

    for (let y = 0; y < sizeY; y++) {
      if (sliceAxis === 'y' && y !== currentSlice) continue;
      for (let z = 0; z < sizeZ; z++) {
        if (sliceAxis === 'z' && z !== currentSlice) continue;
        for (let x = 0; x < sizeX; x++) {
          if (sliceAxis === 'x' && x !== currentSlice) continue;
          const idx = lin(x, y, z);
          const v = data[idx];
          if (v === 0) continue;
          const bId = palette[v - 1];
          counts.set(bId, (counts.get(bId) ?? 0) + 1);
          if (supportMask[idx]) {
            supCounts.set(bId, (supCounts.get(bId) ?? 0) + 1);
          }
        }
      }
    }

    return Array.from(counts.entries())
      .map(([blockId, totalCount]) => ({
        blockId,
        totalCount,
        supportCount: supCounts.get(blockId) ?? 0,
        stacks: Math.floor(totalCount / 64),
        remainder: totalCount % 64,
        shulkers: Number((totalCount / 1728).toFixed(2))
      }))
      .sort((a, b) => b.totalCount - a.totalCount);
  }, [grid, onlyCurrentLayer, sliceAxis, currentSlice]);

  const renderSubstitutionBanner = (sub: SubstitutionSuggestion) => {
    const fromDef = BLOCK_MAP.get(sub.fromBlockId);
    const toDef = BLOCK_MAP.get(sub.toBlockId);
    if (!fromDef || !toDef) return null;

    return (
      <div
        key={`${sub.fromBlockId}-${sub.toBlockId}`}
        className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-emerald-500/30 bg-emerald-950/30 p-2.5 text-xs"
      >
        <div className="flex items-start gap-2">
          <Sparkles className="mt-0.5 h-4 w-4 shrink-0 text-emerald-400" />
          <span className="text-slate-200">
            {lang === 'es' ? (
              <>
                Reemplazar <strong>{sub.count}</strong> de <strong>{fromDef.nameEs}</strong> por{' '}
                <strong className="text-emerald-300">{toDef.nameEs}</strong> ahorra farmeo/gravedad y cambia el tono solo{' '}
                <strong>{sub.toneChangePercent}%</strong>.
              </>
            ) : (
              <>
                Replacing <strong>{sub.count}</strong> <strong>{fromDef.nameEn}</strong> with{' '}
                <strong className="text-emerald-300">{toDef.nameEn}</strong> saves Survival grinding and shifts tone by only{' '}
                <strong>{sub.toneChangePercent}%</strong>.
              </>
            )}
          </span>
        </div>
        <button
          type="button"
          onClick={() => onApplyReskin(sub.fromBlockId, sub.toBlockId)}
          className="rounded-md bg-emerald-500 px-2.5 py-1 text-xs font-semibold text-slate-950 hover:bg-emerald-400"
        >
          {lang === 'es' ? 'Reemplazar' : 'Apply'}
        </button>
      </div>
    );
  };

  return (
    <div className="flex flex-col rounded-xl border border-slate-800 bg-slate-900/60 p-4">
      <div className="flex flex-wrap items-center justify-between gap-2 pb-3">
        <div className="flex items-center gap-2">
          <Package className="h-5 w-5 text-emerald-400" />
          <div>
            <h3 className="text-sm font-bold text-slate-100">
              {lang === 'es'
                ? 'Lista de Compras Survival (Stacks y Shulkers)'
                : 'Survival Shopping List (Stacks & Shulkers)'}
            </h3>
            <p className="text-[11px] text-slate-400">
              {lang === 'es'
                ? 'Toca un bloque para iluminar dónde va en la capa • Marca la casilla al recolectarlo'
                : 'Tap a block to highlight placement in layer • Check off collected materials'}
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2">
          {highlightedBlockId && (
            <button
              type="button"
              onClick={() => onSelectHighlight(null)}
              className="rounded-lg border border-sky-500/40 bg-sky-500/15 px-2.5 py-1 text-xs text-sky-300 hover:bg-sky-500/25"
            >
              {lang === 'es' ? 'Mostrar todos' : 'Show all'}
            </button>
          )}
          <button
            type="button"
            onClick={() => setOnlyCurrentLayer((v) => !v)}
            className={`inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1.5 text-xs font-medium transition ${
              onlyCurrentLayer
                ? 'border-emerald-500 bg-emerald-500/20 text-emerald-200'
                : 'border-slate-700 bg-slate-800 text-slate-300 hover:border-slate-600'
            }`}
          >
            <Filter className="h-3.5 w-3.5" />
            {onlyCurrentLayer
              ? lang === 'es'
                ? `Solo capa actual (${currentSlice + 1})`
                : `Current slice only (${currentSlice + 1})`
              : lang === 'es'
              ? 'Toda la obra'
              : 'Entire build'}
          </button>
        </div>
      </div>

      {/* Sugerencias automáticas de ahorro Survival */}
      {!onlyCurrentLayer && grid.substitutions.length > 0 && (
        <div className="mb-3 space-y-2">
          {grid.substitutions.slice(0, 3).map(renderSubstitutionBanner)}
        </div>
      )}

      {/* Selector modal ligero para "Reskin" rápido de 1 toque */}
      {reskinSource && (
        <div className="mb-3 rounded-lg border border-sky-500/40 bg-slate-950/90 p-3">
          <div className="mb-2 flex items-center justify-between text-xs">
            <span className="font-semibold text-sky-300">
              {lang === 'es'
                ? `Cambiar "${BLOCK_MAP.get(reskinSource)?.nameEs}" en toda la estructura por:`
                : `Swap "${BLOCK_MAP.get(reskinSource)?.nameEn}" across entire build with:`}
            </span>
            <button
              type="button"
              onClick={() => setReskinSource(null)}
              className="text-slate-400 hover:text-slate-200"
            >
              ✕
            </button>
          </div>
          <div className="grid max-h-40 grid-cols-2 gap-1.5 overflow-y-auto sm:grid-cols-3">
            {SOLID_PALETTE_BLOCKS.map((b) => (
              <button
                key={b.id}
                type="button"
                onClick={() => {
                  onApplyReskin(reskinSource, b.id);
                  setReskinSource(null);
                }}
                className="flex items-center gap-2 rounded border border-slate-800 bg-slate-900 px-2 py-1 text-left text-[11px] text-slate-200 hover:border-emerald-500/50"
              >
                <img
                  src={atlas.tileDataUrls.get(b.id)}
                  alt=""
                  className="h-4 w-4 shrink-0 rounded-sm [image-rendering:pixelated]"
                />
                <span className="truncate">{lang === 'es' ? b.nameEs : b.nameEn}</span>
              </button>
            ))}
          </div>
        </div>
      )}

      {/* Tabla de materiales */}
      <div className="max-h-[340px] space-y-1.5 overflow-y-auto pr-1">
        {activeMaterials.map((item) => {
          const def = BLOCK_MAP.get(item.blockId);
          const isCollected = collectedSet.has(item.blockId);
          const isHighlighted = highlightedBlockId === item.blockId;
          const tileUrl = atlas.tileDataUrls.get(item.blockId);

          return (
            <div
              key={item.blockId}
              className={`flex items-center justify-between gap-2 rounded-lg border px-2.5 py-2 text-xs transition ${
                isHighlighted
                  ? 'border-emerald-400 bg-emerald-500/15'
                  : isCollected
                  ? 'border-slate-800/70 bg-slate-950/40 opacity-60'
                  : 'border-slate-800 bg-slate-950/70 hover:border-slate-700'
              }`}
            >
              <div className="flex min-w-0 flex-1 items-center gap-2.5">
                <button
                  type="button"
                  onClick={() => onToggleCollected(item.blockId)}
                  className="text-slate-400 hover:text-emerald-400"
                  title={lang === 'es' ? 'Marcar recolectado' : 'Mark collected'}
                >
                  {isCollected ? (
                    <CheckSquare className="h-4 w-4 text-emerald-400" />
                  ) : (
                    <Square className="h-4 w-4" />
                  )}
                </button>

                <button
                  type="button"
                  onClick={() => onSelectHighlight(isHighlighted ? null : item.blockId)}
                  className="flex min-w-0 flex-1 items-center gap-2 text-left"
                >
                  {tileUrl && (
                    <img
                      src={tileUrl}
                      alt=""
                      className="h-6 w-6 shrink-0 rounded border border-white/15 [image-rendering:pixelated]"
                    />
                  )}
                  <div className="min-w-0">
                    <div className={`truncate font-medium ${isCollected ? 'line-through text-slate-400' : 'text-slate-100'}`}>
                      {def ? (lang === 'es' ? def.nameEs : def.nameEn) : item.blockId}
                    </div>
                    <div className="flex flex-wrap items-center gap-1.5 text-[11px] text-slate-400">
                      {def?.hasGravity && (
                        <span className="text-amber-400">
                          {lang === 'es' ? '⚠ Gravedad' : '⚠ Gravity'}
                        </span>
                      )}
                      {item.supportCount > 0 && (
                        <span className="text-sky-400">
                          ({item.supportCount} {lang === 'es' ? 'apoyo interno' : 'support'})
                        </span>
                      )}
                      {(item.decorativeCount ?? 0) > 0 && (
                        <span className="text-amber-300">
                          (✨ {item.decorativeCount} {lang === 'es' ? 'decorado sugerido' : 'suggested decor'})
                        </span>
                      )}
                    </div>
                  </div>
                </button>
              </div>

              {/* Unidades + Stacks de 64 + Shulker Boxes */}
              <div className="flex shrink-0 items-center gap-2 text-right">
                <div>
                  <div className="font-mono font-bold text-slate-100">
                    {item.totalCount.toLocaleString()}{' '}
                    <span className="text-[10px] font-normal text-slate-400">blq</span>
                  </div>
                  <div className="font-mono text-[11px] text-emerald-300">
                    {item.stacks > 0 ? `${item.stacks} st` : ''}
                    {item.stacks > 0 && item.remainder > 0 ? ` + ${item.remainder}` : ''}
                    {item.stacks === 0 ? `${item.remainder} u.` : ''}
                    {item.shulkers >= 0.25 && (
                      <span className="ml-1.5 text-purple-300">• {item.shulkers} Shulker</span>
                    )}
                  </div>
                </div>

                <button
                  type="button"
                  onClick={() => setReskinSource(item.blockId)}
                  className="rounded border border-slate-700 bg-slate-800 p-1.5 text-slate-300 hover:border-sky-500/50 hover:text-sky-300"
                  title={lang === 'es' ? 'Intercambiar material (Reskin)' : 'Swap block (Reskin)'}
                >
                  <ArrowRightLeft className="h-3.5 w-3.5" />
                </button>
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
};
