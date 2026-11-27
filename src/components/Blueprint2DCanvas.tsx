import React, { useEffect, useMemo, useRef, useState } from 'react';
import { ZoomIn, ZoomOut, Maximize2, Layers, Compass, AlertCircle, Ruler } from 'lucide-react';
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

interface RowSegment {
  startCol: number;
  length: number;
  blockId: string | null; // null = hueco de aire medido entre bloques
}

const RULER_MARGIN = 26;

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
  const [measureMode, setMeasureMode] = useState(false);
  const [measureA, setMeasureA] = useState<{ u: number; v: number } | null>(null);
  const [measureB, setMeasureB] = useState<{ u: number; v: number } | null>(null);

  const cols = sliceAxis === 'x' ? grid.sizeZ : grid.sizeX;
  const rows = sliceAxis === 'y' ? grid.sizeZ : grid.sizeY;

  const lin = (x: number, y: number, z: number) =>
    x + z * grid.sizeX + y * grid.sizeX * grid.sizeZ;

  const mapUVToXYZ = (u: number, v: number, slice: number): [number, number, number] => {
    if (sliceAxis === 'y') return [u, slice, v];
    if (sliceAxis === 'z') return [u, grid.sizeY - 1 - v, slice];
    return [slice, grid.sizeY - 1 - v, u];
  };

  // Tramos continuos de la fila seleccionada INCLUYENDO huecos exactos de aire entre bloques
  const selectedRowSegments = useMemo((): RowSegment[] => {
    if (!selectedCell || selectedCell.v < 0 || selectedCell.v >= rows) return [];
    const raw: RowSegment[] = [];
    let curBlockId: string | null = null;
    let curStart = 0;
    let curLen = 0;

    for (let u = 0; u < cols; u++) {
      const [x, y, z] = mapUVToXYZ(u, selectedCell.v, currentSlice);
      const val = grid.data[lin(x, y, z)];
      const blockId = val > 0 ? grid.palette[val - 1] : null;

      if (u === 0) {
        curBlockId = blockId;
        curStart = 0;
        curLen = 1;
      } else if (blockId === curBlockId) {
        curLen++;
      } else {
        raw.push({ startCol: curStart, length: curLen, blockId: curBlockId });
        curBlockId = blockId;
        curStart = u;
        curLen = 1;
      }
    }
    if (curLen > 0) {
      raw.push({ startCol: curStart, length: curLen, blockId: curBlockId });
    }

    // Recortar aire exterior sobrante antes del primer bloque y después del último, pero CONSERVAR huecos internos
    const firstNonAir = raw.findIndex((s) => s.blockId !== null);
    if (firstNonAir === -1) return [];
    let lastNonAir = raw.length - 1;
    while (lastNonAir >= 0 && raw[lastNonAir].blockId === null) lastNonAir--;
    return raw.slice(firstNonAir, lastNonAir + 1);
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

  const baseCellPx = Math.max(10, Math.min(28, Math.floor(520 / Math.max(cols, rows))));
  const cellPx = Math.max(8, Math.round(baseCellPx * zoom));

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;

    const gridW = cols * cellPx;
    const gridH = rows * cellPx;
    canvas.width = RULER_MARGIN + gridW + 2;
    canvas.height = RULER_MARGIN + gridH + 2;

    const ctx = canvas.getContext('2d')!;
    ctx.imageSmoothingEnabled = false;

    // Fondo de las reglas superior e izquierda
    ctx.fillStyle = '#0f172a';
    ctx.fillRect(0, 0, canvas.width, canvas.height);

    // Fondo del área de plano con tablero sutil milimetrado para contar espacios vacíos
    ctx.fillStyle = '#080e1c';
    ctx.fillRect(RULER_MARGIN, RULER_MARGIN, gridW, gridH);

    for (let v = 0; v < rows; v++) {
      for (let u = 0; u < cols; u++) {
        const px = RULER_MARGIN + u * cellPx;
        const py = RULER_MARGIN + v * cellPx;
        const [x, y, z] = mapUVToXYZ(u, v, currentSlice);
        const linearIdx = lin(x, y, z);
        const val = grid.data[linearIdx];

        if (val === 0) {
          // Tablero ultra sutil alternado en celdas vacías para distinguir cada bloque de aire
          if ((u + v) % 2 === 0) {
            ctx.fillStyle = 'rgba(30, 41, 59, 0.36)';
            ctx.fillRect(px, py, cellPx, cellPx);
          }

          // Capa fantasma inferior (Y-1) al 30%
          if (showGhostBelow && currentSlice > 0) {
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
        } else {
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

          if (grid.floatingMask[linearIdx] && cellPx >= 12) {
            ctx.fillStyle = '#f59e0b';
            ctx.beginPath();
            ctx.arc(px + cellPx - 4, py + 4, 2.5, 0, Math.PI * 2);
            ctx.fill();
          }
        }
      }
    }

    // CUADRÍCULA SUTIL DE 3 NIVELES (cada 1 bloque, guía cada 5 bloques, Chunk cian cada 16 bloques)
    for (let u = 0; u <= cols; u++) {
      const lx = RULER_MARGIN + u * cellPx + 0.5;
      if (u % 16 === 0) {
        ctx.strokeStyle = 'rgba(56, 189, 248, 0.72)';
        ctx.lineWidth = 1.25;
      } else if (u % 5 === 0) {
        ctx.strokeStyle = 'rgba(203, 213, 225, 0.42)';
        ctx.lineWidth = 1;
      } else {
        ctx.strokeStyle = 'rgba(148, 163, 184, 0.20)';
        ctx.lineWidth = 1;
      }
      ctx.beginPath();
      ctx.moveTo(lx, RULER_MARGIN);
      ctx.lineTo(lx, RULER_MARGIN + gridH);
      ctx.stroke();
    }

    for (let v = 0; v <= rows; v++) {
      const ly = RULER_MARGIN + v * cellPx + 0.5;
      if (v % 16 === 0) {
        ctx.strokeStyle = 'rgba(56, 189, 248, 0.72)';
        ctx.lineWidth = 1.25;
      } else if (v % 5 === 0) {
        ctx.strokeStyle = 'rgba(203, 213, 225, 0.42)';
        ctx.lineWidth = 1;
      } else {
        ctx.strokeStyle = 'rgba(148, 163, 184, 0.20)';
        ctx.lineWidth = 1;
      }
      ctx.beginPath();
      ctx.moveTo(RULER_MARGIN, ly);
      ctx.lineTo(RULER_MARGIN + gridW, ly);
      ctx.stroke();
    }

    // REGLAS NUMERADAS EN LOS BORDES SUPERIOR (X) E IZQUIERDO (Z / Y)
    ctx.font = '10px ui-monospace, monospace';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';

    const labelStep = cellPx >= 18 ? 2 : cellPx >= 11 ? 5 : 10;
    for (let u = 0; u < cols; u++) {
      if (u === 0 || (u + 1) % labelStep === 0 || (u + 1) % 16 === 0) {
        ctx.fillStyle = (u + 1) % 16 === 0 ? '#38bdf8' : '#94a3b8';
        ctx.fillText(String(u + 1), RULER_MARGIN + u * cellPx + cellPx * 0.5, RULER_MARGIN * 0.5);
      }
    }

    ctx.textAlign = 'right';
    for (let v = 0; v < rows; v++) {
      if (v === 0 || (v + 1) % labelStep === 0 || (v + 1) % 16 === 0) {
        ctx.fillStyle = (v + 1) % 16 === 0 ? '#38bdf8' : '#94a3b8';
        ctx.fillText(String(v + 1), RULER_MARGIN - 4, RULER_MARGIN + v * cellPx + cellPx * 0.5);
      }
    }

    // Etiqueta de esquina de ejes
    ctx.fillStyle = '#34d399';
    ctx.textAlign = 'center';
    ctx.fillText(sliceAxis === 'y' ? 'X\\Z' : 'X\\Y', RULER_MARGIN * 0.5, RULER_MARGIN * 0.5);

    // Resaltar fila y celda seleccionada
    if (selectedCell && selectedCell.u < cols && selectedCell.v < rows) {
      ctx.fillStyle = 'rgba(52, 211, 153, 0.13)';
      ctx.fillRect(RULER_MARGIN, RULER_MARGIN + selectedCell.v * cellPx, gridW, cellPx);

      ctx.strokeStyle = '#34d399';
      ctx.lineWidth = 2;
      ctx.strokeRect(
        RULER_MARGIN + selectedCell.u * cellPx + 1,
        RULER_MARGIN + selectedCell.v * cellPx + 1,
        cellPx - 2,
        cellPx - 2
      );
    }

    // Dibujar regla de medición A -> B directamente sobre el lienzo
    if (measureA) {
      const ax = RULER_MARGIN + (measureA.u + 0.5) * cellPx;
      const ay = RULER_MARGIN + (measureA.v + 0.5) * cellPx;
      ctx.fillStyle = '#38bdf8';
      ctx.beginPath();
      ctx.arc(ax, ay, 4, 0, Math.PI * 2);
      ctx.fill();

      if (measureB) {
        const bx = RULER_MARGIN + (measureB.u + 0.5) * cellPx;
        const by = RULER_MARGIN + (measureB.v + 0.5) * cellPx;
        ctx.strokeStyle = '#38bdf8';
        ctx.lineWidth = 2;
        ctx.setLineDash([4, 3]);
        ctx.beginPath();
        ctx.moveTo(ax, ay);
        ctx.lineTo(bx, by);
        ctx.stroke();
        ctx.setLineDash([]);

        ctx.fillStyle = '#38bdf8';
        ctx.beginPath();
        ctx.arc(bx, by, 4, 0, Math.PI * 2);
        ctx.fill();

        const du = Math.abs(measureB.u - measureA.u);
        const dv = Math.abs(measureB.v - measureA.v);
        const dist = Math.hypot(du, dv).toFixed(1);
        const label = `Δ${sliceAxis === 'x' ? 'Z' : 'X'}:${du} • Δ${sliceAxis === 'y' ? 'Z' : 'Y'}:${dv} (${dist} blq)`;
        const mx = (ax + bx) * 0.5;
        const my = (ay + by) * 0.5 - 12;

        ctx.font = 'bold 11px ui-monospace, monospace';
        const tw = ctx.measureText(label).width + 12;
        ctx.fillStyle = 'rgba(2, 6, 23, 0.92)';
        ctx.fillRect(mx - tw / 2, my - 9, tw, 18);
        ctx.strokeStyle = '#38bdf8';
        ctx.lineWidth = 1;
        ctx.strokeRect(mx - tw / 2, my - 9, tw, 18);
        ctx.fillStyle = '#7dd3fc';
        ctx.textAlign = 'center';
        ctx.fillText(label, mx, my + 1);
      }
    }
  }, [
    grid,
    atlas,
    sliceAxis,
    currentSlice,
    showGhostBelow,
    highlightedBlockId,
    cellPx,
    cols,
    rows,
    selectedCell,
    measureA,
    measureB
  ]);

  const handleCanvasClick = (e: React.MouseEvent<HTMLCanvasElement>) => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const rect = canvas.getBoundingClientRect();
    const scaleX = canvas.width / rect.width;
    const scaleY = canvas.height / rect.height;
    const cx = (e.clientX - rect.left) * scaleX - RULER_MARGIN;
    const cy = (e.clientY - rect.top) * scaleY - RULER_MARGIN;
    if (cx < 0 || cy < 0) return;

    const u = Math.min(cols - 1, Math.max(0, Math.floor(cx / cellPx)));
    const v = Math.min(rows - 1, Math.max(0, Math.floor(cy / cellPx)));

    if (measureMode) {
      if (!measureA || (measureA && measureB)) {
        setMeasureA({ u, v });
        setMeasureB(null);
      } else {
        setMeasureB({ u, v });
      }
    }
    setSelectedCell({ u, v });
  };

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
      isFloating: Boolean(grid.floatingMask[linear])
    };
  }, [selectedCell, grid, sliceAxis, currentSlice, origin, lang]);

  return (
    <div className="flex h-full flex-col rounded-xl border border-slate-800 bg-[#090d16]">
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-800 bg-slate-900/60 px-3 py-2">
        <div className="flex flex-wrap items-center gap-2 text-xs text-slate-300">
          <Layers className="h-4 w-4 text-sky-400" />
          <span className="font-medium">
            {lang === 'es' ? 'Plano 2D Milimetrado' : 'Measured 2D Grid'} ({cols}×{rows})
          </span>
          {floatingInThisSlice > 0 && (
            <span className="inline-flex items-center gap-1 rounded-full bg-amber-500/15 px-2 py-0.5 text-[11px] text-amber-300">
              <AlertCircle className="h-3 w-3" />
              {floatingInThisSlice}{' '}
              {lang === 'es' ? 'con apoyo temporal' : 'need support'}
            </span>
          )}
        </div>

        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={() => {
              setMeasureMode((v) => {
                if (v) {
                  setMeasureA(null);
                  setMeasureB(null);
                }
                return !v;
              });
            }}
            className={`inline-flex items-center gap-1 rounded-lg border px-2 py-1 text-[11px] font-semibold transition ${
              measureMode
                ? 'border-sky-400 bg-sky-500/20 text-sky-200'
                : 'border-slate-700 bg-slate-800 text-slate-300 hover:border-sky-500/50'
            }`}
            title={lang === 'es' ? 'Medir distancia entre 2 bloques' : 'Measure distance between 2 blocks'}
          >
            <Ruler className="h-3.5 w-3.5" />
            <span>{lang === 'es' ? 'Regla A→B' : 'Ruler A→B'}</span>
          </button>

          <button
            type="button"
            onClick={() => setZoom((z) => Math.max(0.5, Number((z - 0.25).toFixed(2))))}
            className="rounded-lg border border-slate-700 bg-slate-800 p-1.5 text-slate-200 hover:border-sky-500/50"
          >
            <ZoomOut className="h-3.5 w-3.5" />
          </button>
          <span className="min-w-[40px] text-center text-xs font-mono text-slate-300">
            {Math.round(zoom * 100)}%
          </span>
          <button
            type="button"
            onClick={() => setZoom((z) => Math.min(3.5, Number((z + 0.25).toFixed(2))))}
            className="rounded-lg border border-slate-700 bg-slate-800 p-1.5 text-slate-200 hover:border-sky-500/50"
          >
            <ZoomIn className="h-3.5 w-3.5" />
          </button>
          <button
            type="button"
            onClick={() => setZoom(1)}
            className="rounded-lg border border-slate-700 bg-slate-800 p-1.5 text-slate-200 hover:border-sky-500/50"
          >
            <Maximize2 className="h-3.5 w-3.5" />
          </button>
        </div>
      </div>

      {/* Leyenda rápida de la cuadrícula */}
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-800/70 bg-slate-950/60 px-3 py-1 text-[10px] text-slate-400">
        <span>
          {lang === 'es'
            ? 'Guías: fina = 1 blq • clara = cada 5 blq • cian = Chunk (16 blq)'
            : 'Grid: thin = 1 blk • light = every 5 blks • cyan = Chunk (16 blks)'}
        </span>
        {measureMode && (
          <span className="font-semibold text-sky-300">
            {!measureA
              ? lang === 'es'
                ? 'Toca el punto A en el plano...'
                : 'Tap point A on grid...'
              : !measureB
              ? lang === 'es'
                ? 'Ahora toca el punto B para medir la distancia...'
                : 'Now tap point B to measure distance...'
              : lang === 'es'
              ? 'Toca cualquier punto para iniciar otra medición'
              : 'Tap anywhere to start a new measurement'}
          </span>
        )}
      </div>

      <div className="flex-1 overflow-auto p-3">
        <div className="inline-block min-w-full text-center">
          <canvas
            ref={canvasRef}
            onClick={handleCanvasClick}
            className="mx-auto cursor-crosshair rounded border border-slate-800 shadow-lg"
          />
        </div>
      </div>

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
                    ? 'Requiere apoyo temporal en Y-1'
                    : 'Needs temporary support at Y-1'}
                </span>
              )}
            </div>

            {selectedRowSegments.length > 0 && (
              <div className="flex items-center gap-1.5 overflow-x-auto pb-1">
                <span className="shrink-0 font-medium text-slate-400">
                  {lang === 'es' ? 'Secuencia con distancias:' : 'Row runs & gaps:'}
                </span>
                {selectedRowSegments.map((seg, idx) => {
                  if (seg.blockId === null) {
                    return (
                      <span
                        key={`gap-${seg.startCol}-${idx}`}
                        className="inline-flex shrink-0 items-center gap-1 rounded-md border border-dashed border-sky-500/45 bg-sky-950/35 px-2 py-0.5 font-mono text-[11px] text-sky-300"
                      >
                        ⋯ {seg.length} {lang === 'es' ? 'vacíos' : 'air'} ⋯
                      </span>
                    );
                  }
                  const def = BLOCK_MAP.get(seg.blockId);
                  const [r, g, b] = def ? def.sideRgb : [200, 200, 200];
                  return (
                    <span
                      key={`${seg.startCol}-${idx}`}
                      className="inline-flex shrink-0 items-center gap-1.5 rounded-md border border-slate-700 bg-slate-800/90 px-2 py-0.5 text-[11px] text-slate-100"
                    >
                      <span
                        className="h-2.5 w-2.5 rounded-sm border border-white/20"
                        style={{ backgroundColor: `rgb(${r},${g},${b})` }}
                      />
                      <strong>{seg.length}×</strong>
                      <span>{lang === 'es' ? def?.nameEs : def?.nameEn}</span>
                    </span>
                  );
                })}
              </div>
            )}
          </div>
        ) : (
          <p className="text-slate-400">
            {lang === 'es'
              ? 'Toca cualquier cuadrito para ver su coordenada (X, Y, Z) y la secuencia exacta de bloques y huecos vacíos de esa fila, o activa «Regla A→B» para medir distancias.'
              : 'Tap any cell for exact (X, Y, Z) coordinates and row block/air-gap runs, or toggle "Ruler A→B" to measure any distance.'}
          </p>
        )}
      </div>
    </div>
  );
};
