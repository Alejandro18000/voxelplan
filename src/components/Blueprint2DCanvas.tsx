import React, { useEffect, useMemo, useRef, useState } from 'react';
import { ZoomIn, ZoomOut, Maximize2, Layers, Compass, AlertCircle } from 'lucide-react';
import { BLOCK_MAP } from '../data/blocks';
import type { BlockAtlasResult } from '../engine/textureAtlas';
import type { Language, SliceAxis, VoxelGridSerialized, WorldOrigin } from '../types/project';

interface Blueprint2DCanvasProps {
  grid: VoxelGridSerialized;
  atlas: BlockAtlasResult;
  sliceAxis: SliceAxis;
  currentSlice: number;
  showGhostBelow: boolean;
  highlightedBlockId: string | null;
  origin: WorldOrigin;
  lang: Language;
}

interface ContinuousRun {
  startCol: number;
  length: number;
  blockId: string;
}

export const Blueprint2DCanvas: React.FC<Blueprint2DCanvasProps> = ({
  grid,
  atlas,
  sliceAxis,
  currentSlice,
  showGhostBelow,
  highlightedBlockId,
  origin,
  lang
}) => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const [zoom, setZoom] = useState(1);
  const [selectedCell, setSelectedCell] = useState<{ u: number; v: number } | null>(null);

  // Dimensiones 2D según eje de corte:
  // - Eje Y (horizontal): U = X (oeste->este), V = Z (norte->sur)
  // - Eje Z (rebanada frontal): U = X, V = Y invertida (arriba->abajo)
  // - Eje X (rebanada lateral): U = Z, V = Y invertida
  const cols = sliceAxis === 'x' ? grid.sizeZ : grid.sizeX;
  const rows = sliceAxis === 'y' ? grid.sizeZ : grid.sizeY;

  const lin = (x: number, y: number, z: number) =>
    x + z * grid.sizeX + y * grid.sizeX * grid.sizeZ;

  const mapUVToXYZ = (u: number, v: number, slice: number): [number, number, number] => {
    if (sliceAxis === 'y') return [u, slice, v];
    if (sliceAxis === 'z') return [u, grid.sizeY - 1 - v, slice];
    return [slice, grid.sizeY - 1 - v, u];
  };

  // Contador automático de tramos continuos estilo Plotz para la fila seleccionada
  const selectedRowRuns = useMemo((): ContinuousRun[] => {
    if (!selectedCell || selectedCell.v < 0 || selectedCell.v >= rows) return [];
    const runs: ContinuousRun[] = [];
    let curBlockId = '';
    let curStart = 0;
    let curLen = 0;

    for (let u = 0; u < cols; u++) {
      const [x, y, z] = mapUVToXYZ(u, selectedCell.v, currentSlice);
      const val = grid.data[lin(x, y, z)];
      const blockId = val > 0 ? grid.palette[val - 1] : '';

      if (blockId === curBlockId) {
        curLen++;
      } else {
        if (curBlockId && curLen > 0) {
          runs.push({ startCol: curStart, length: curLen, blockId: curBlockId });
        }
        curBlockId = blockId;
        curStart = u;
        curLen = 1;
      }
    }
    if (curBlockId && curLen > 0) {
      runs.push({ startCol: curStart, length: curLen, blockId: curBlockId });
    }
    return runs;
  }, [grid, sliceAxis, currentSlice, selectedCell, cols, rows]);

  const floatingInThisSlice = useMemo(() => {
    if (sliceAxis !== 'y' || currentSlice === 0) return 0;
    let count = 0;
    for (let v = 0; v < rows; v++) {
      for (let u = 0; u < cols; u++) {
        const [x, y, z] = mapUVToXYZ(u, v, currentSlice);
        if (grid.floatingMask[lin(x, y, z)]) count++;
      }
    }
    return count;
  }, [grid, sliceAxis, currentSlice, cols, rows]);

  const baseCellPx = Math.max(10, Math.min(28, Math.floor(540 / Math.max(cols, rows))));
  const cellPx = Math.max(8, Math.round(baseCellPx * zoom));

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    canvas.width = cols * cellPx + 1;
    canvas.height = rows * cellPx + 1;
    const ctx = canvas.getContext('2d')!;
    ctx.imageSmoothingEnabled = false;

    ctx.fillStyle = '#0b1120';
    ctx.fillRect(0, 0, canvas.width, canvas.height);

    for (let v = 0; v < rows; v++) {
      for (let u = 0; u < cols; u++) {
        const px = u * cellPx;
        const py = v * cellPx;
        const [x, y, z] = mapUVToXYZ(u, v, currentSlice);
        const linearIdx = lin(x, y, z);
        const val = grid.data[linearIdx];

        // 1. Capa fantasma inferior (Y-1 o slice-1) atenuada al 30% para saber dónde apoyar el bloque
        if (val === 0 && showGhostBelow && currentSlice > 0) {
          const [gx, gy, gz] = mapUVToXYZ(u, v, currentSlice - 1);
          const ghostVal = grid.data[lin(gx, gy, gz)];
          if (ghostVal > 0) {
            const gBlockId = grid.palette[ghostVal - 1];
            const gDef = BLOCK_MAP.get(gBlockId);
            const [gr, gg, gb] = gDef ? gDef.sideRgb : [148, 163, 184];
            ctx.fillStyle = `rgba(${gr},${gg},${gb},0.28)`;
            ctx.fillRect(px + 1, py + 1, cellPx - 2, cellPx - 2);
          }
        }

        // 2. Bloque de la capa actual
        if (val > 0) {
          const blockId = grid.palette[val - 1];
          const uvInfo = atlas.uvByBlockId.get(blockId);
          const dimmed = highlightedBlockId !== null && highlightedBlockId !== blockId;

          ctx.save();
          if (dimmed) ctx.globalAlpha = 0.18;

          if (uvInfo) {
            ctx.drawImage(
              atlas.canvas,
              uvInfo.col * atlas.tileSize,
              uvInfo.row * atlas.tileSize,
              atlas.tileSize,
              atlas.tileSize,
              px,
              py,
              cellPx,
              cellPx
            );
          } else {
            const def = BLOCK_MAP.get(blockId);
            const [r, g, b] = def ? def.sideRgb : [200, 200, 200];
            ctx.fillStyle = `rgb(${r},${g},${b})`;
            ctx.fillRect(px, py, cellPx, cellPx);
          }
          ctx.restore();

          // Indicador de bloque flotante / gravedad sin soporte debajo
          if (grid.floatingMask[linearIdx] && cellPx >= 12) {
            ctx.fillStyle = '#f59e0b';
            ctx.beginPath();
            ctx.arc(px + cellPx - 4, py + 4, 2.5, 0, Math.PI * 2);
            ctx.fill();
          }
        }

        // 3. Líneas de cuadrícula y resaltado de bordes de Chunk (cada 16 bloques)
        ctx.strokeStyle = u % 16 === 0 || v % 16 === 0 ? 'rgba(56, 189, 248, 0.55)' : 'rgba(30, 41, 59, 0.8)';
        ctx.lineWidth = 1;
        ctx.strokeRect(px + 0.5, py + 0.5, cellPx, cellPx);
      }
    }

    // Resaltar fila y celda seleccionada
    if (selectedCell && selectedCell.u < cols && selectedCell.v < rows) {
      ctx.fillStyle = 'rgba(52, 211, 153, 0.12)';
      ctx.fillRect(0, selectedCell.v * cellPx, cols * cellPx, cellPx);

      ctx.strokeStyle = '#34d399';
      ctx.lineWidth = 2;
      ctx.strokeRect(
        selectedCell.u * cellPx + 1,
        selectedCell.v * cellPx + 1,
        cellPx - 2,
        cellPx - 2
      );
    }
  }, [grid, atlas, sliceAxis, currentSlice, showGhostBelow, highlightedBlockId, cellPx, cols, rows, selectedCell]);

  const handleCanvasClick = (e: React.MouseEvent<HTMLCanvasElement>) => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const rect = canvas.getBoundingClientRect();
    const scaleX = canvas.width / rect.width;
    const scaleY = canvas.height / rect.height;
    const cx = (e.clientX - rect.left) * scaleX;
    const cy = (e.clientY - rect.top) * scaleY;
    const u = Math.min(cols - 1, Math.max(0, Math.floor(cx / cellPx)));
    const v = Math.min(rows - 1, Math.max(0, Math.floor(cy / cellPx)));
    setSelectedCell({ u, v });
  };

  // Información de la celda tocada con coordenadas reales dentro de Minecraft
  const selectedInfo = useMemo(() => {
    if (!selectedCell) return null;
    const [x, y, z] = mapUVToXYZ(selectedCell.u, selectedCell.v, currentSlice);
    const linear = lin(x, y, z);
    const val = grid.data[linear];
    const blockId = val > 0 ? grid.palette[val - 1] : null;
    const def = blockId ? BLOCK_MAP.get(blockId) : null;
    return {
      worldX: origin.x + x,
      worldY: origin.y + y,
      worldZ: origin.z + z,
      blockName: def ? (lang === 'es' ? def.nameEs : def.nameEn) : lang === 'es' ? 'Aire (Vacío)' : 'Air (Empty)',
      isFloating: Boolean(grid.floatingMask[linear]),
      isSupport: Boolean(grid.supportMask[linear])
    };
  }, [selectedCell, grid, sliceAxis, currentSlice, origin, lang]);

  return (
    <div className="flex h-full flex-col rounded-xl border border-slate-800 bg-[#090d16]">
      {/* Barra superior de herramientas del plano 2D */}
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-800 bg-slate-900/60 px-3 py-2">
        <div className="flex items-center gap-2 text-xs text-slate-300">
          <Layers className="h-4 w-4 text-sky-400" />
          <span className="font-medium">
            {lang === 'es' ? 'Plano 2D Táctil' : 'Touch 2D Blueprint'} ({cols}×{rows})
          </span>
          {floatingInThisSlice > 0 && (
            <span className="inline-flex items-center gap-1 rounded-full bg-amber-500/15 px-2 py-0.5 text-[11px] text-amber-300">
              <AlertCircle className="h-3 w-3" />
              {floatingInThisSlice}{' '}
              {lang === 'es' ? 'bloques requieren apoyo temporal' : 'floating blocks need scaffolding'}
            </span>
          )}
        </div>

        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={() => setZoom((z) => Math.max(0.5, Number((z - 0.25).toFixed(2))))}
            className="rounded-lg border border-slate-700 bg-slate-800 p-1.5 text-slate-200 hover:border-sky-500/50"
            title="Zoom -"
          >
            <ZoomOut className="h-3.5 w-3.5" />
          </button>
          <span className="min-w-[44px] text-center text-xs font-mono text-slate-300">
            {Math.round(zoom * 100)}%
          </span>
          <button
            type="button"
            onClick={() => setZoom((z) => Math.min(3.5, Number((z + 0.25).toFixed(2))))}
            className="rounded-lg border border-slate-700 bg-slate-800 p-1.5 text-slate-200 hover:border-sky-500/50"
            title="Zoom +"
          >
            <ZoomIn className="h-3.5 w-3.5" />
          </button>
          <button
            type="button"
            onClick={() => setZoom(1)}
            className="rounded-lg border border-slate-700 bg-slate-800 p-1.5 text-slate-200 hover:border-sky-500/50"
            title="100%"
          >
            <Maximize2 className="h-3.5 w-3.5" />
          </button>
        </div>
      </div>

      {/* Área de desplazamiento del Canvas */}
      <div className="flex-1 overflow-auto p-3">
        <div className="inline-block min-w-full text-center">
          <canvas
            ref={canvasRef}
            onClick={handleCanvasClick}
            className="mx-auto cursor-crosshair rounded border border-slate-800 shadow-lg"
          />
        </div>
      </div>

      {/* Pie interactivo: Coordenadas exactas del mundo + Contador de tramos continuos estilo Plotz */}
      <div className="border-t border-slate-800 bg-slate-900/80 px-3 py-2.5 text-xs">
        {selectedInfo ? (
          <div className="space-y-2">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <Compass className="h-4 w-4 text-emerald-400" />
                <span className="font-mono font-semibold text-emerald-300">
                  X: {selectedInfo.worldX}, Y: {selectedInfo.worldY}, Z: {selectedInfo.worldZ}
                </span>
                <span className="text-slate-200">• {selectedInfo.blockName}</span>
              </div>
              {selectedInfo.isFloating && (
                <span className="rounded bg-amber-500/20 px-2 py-0.5 text-[11px] text-amber-300">
                  {lang === 'es'
                    ? 'Sin bloque debajo en Y-1: usa tierra/andamio temporal'
                    : 'No support at Y-1: place temporary scaffolding'}
                </span>
              )}
            </div>

            {selectedRowRuns.length > 0 && (
              <div className="flex items-center gap-1.5 overflow-x-auto pb-1">
                <span className="shrink-0 font-medium text-slate-400">
                  {lang === 'es' ? 'Tramos de esta fila:' : 'Row runs:'}
                </span>
                {selectedRowRuns.map((run, idx) => {
                  const def = BLOCK_MAP.get(run.blockId);
                  const [r, g, b] = def ? def.sideRgb : [200, 200, 200];
                  return (
                    <span
                      key={`${run.startCol}-${idx}`}
                      className="inline-flex shrink-0 items-center gap-1.5 rounded-md border border-slate-700 bg-slate-800/90 px-2 py-0.5 text-[11px] text-slate-100"
                    >
                      <span
                        className="h-2.5 w-2.5 rounded-sm border border-white/20"
                        style={{ backgroundColor: `rgb(${r},${g},${b})` }}
                      />
                      <strong>{run.length}×</strong>
                      <span>{lang === 'es' ? def?.nameEs : def?.nameEn}</span>
                      <span className="text-slate-400">→</span>
                    </span>
                  );
                })}
              </div>
            )}
          </div>
        ) : (
          <p className="text-slate-400">
            {lang === 'es'
              ? 'Toca cualquier cuadrito del plano para ver su coordenada exacta (X, Y, Z) en Minecraft y la secuencia de bloques seguidos de esa fila.'
              : 'Tap any cell on the blueprint to inspect its exact Minecraft world coordinate (X, Y, Z) and continuous block runs.'}
          </p>
        )}
      </div>
    </div>
  );
};
