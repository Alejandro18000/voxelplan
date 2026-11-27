import React, { useEffect, useRef, useState } from 'react';
import { Crop, Eraser, RotateCcw, Scissors } from 'lucide-react';
import type { CropRectNormalized, Language } from '../types/project';

interface ImageCropEditorProps {
  sourceImage: HTMLImageElement | HTMLCanvasElement | null;
  crop: CropRectNormalized;
  onChangeCrop: (next: CropRectNormalized) => void;
  eraseMaskCanvas: HTMLCanvasElement | null;
  onEraseMaskUpdated: (canvas: HTMLCanvasElement | null) => void;
  lang: Language;
}

export const ImageCropEditor: React.FC<ImageCropEditorProps> = ({
  sourceImage,
  crop,
  onChangeCrop,
  eraseMaskCanvas,
  onEraseMaskUpdated,
  lang
}) => {
  const previewCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const [brushActive, setBrushActive] = useState(false);
  const [brushRadius, setBrushRadius] = useState(18);
  const drawingRef = useRef(false);

  const srcW = sourceImage
    ? 'naturalWidth' in sourceImage && sourceImage.naturalWidth
      ? sourceImage.naturalWidth
      : sourceImage.width
    : 320;
  const srcH = sourceImage
    ? 'naturalHeight' in sourceImage && sourceImage.naturalHeight
      ? sourceImage.naturalHeight
      : sourceImage.height
    : 240;

  const drawPreview = () => {
    const canvas = previewCanvasRef.current;
    if (!canvas || !sourceImage) return;

    const maxW = 540;
    const scale = Math.min(1, maxW / Math.max(1, srcW));
    const cw = Math.max(120, Math.round(srcW * scale));
    const ch = Math.max(90, Math.round(srcH * scale));
    if (canvas.width !== cw || canvas.height !== ch) {
      canvas.width = cw;
      canvas.height = ch;
    }

    const ctx = canvas.getContext('2d')!;
    ctx.clearRect(0, 0, cw, ch);
    ctx.drawImage(sourceImage, 0, 0, cw, ch);

    // Superponer áreas borradas manualmente en rojo translúcido
    if (eraseMaskCanvas) {
      ctx.save();
      ctx.globalAlpha = 0.55;
      ctx.drawImage(eraseMaskCanvas, 0, 0, cw, ch);
      ctx.restore();
    }

    // Oscurecer áreas fuera del encuadre elegido
    const rx = Math.round(crop.x * cw);
    const ry = Math.round(crop.y * ch);
    const rw = Math.round(crop.w * cw);
    const rh = Math.round(crop.h * ch);

    ctx.fillStyle = 'rgba(2, 6, 23, 0.72)';
    ctx.fillRect(0, 0, cw, ry);
    ctx.fillRect(0, ry + rh, cw, ch - (ry + rh));
    ctx.fillRect(0, ry, rx, rh);
    ctx.fillRect(rx + rw, ry, cw - (rx + rw), rh);

    // Marco verde brillante del encuadre
    ctx.strokeStyle = '#34d399';
    ctx.lineWidth = 2.5;
    ctx.strokeRect(rx + 1, ry + 1, Math.max(4, rw - 2), Math.max(4, rh - 2));
  };

  useEffect(() => {
    drawPreview();
  }, [sourceImage, crop, eraseMaskCanvas]);

  const paintEraseAt = (clientX: number, clientY: number) => {
    const canvas = previewCanvasRef.current;
    if (!canvas || !sourceImage) return;
    const rect = canvas.getBoundingClientRect();
    const nx = (clientX - rect.left) / rect.width;
    const ny = (clientY - rect.top) / rect.height;

    let mask = eraseMaskCanvas;
    if (!mask) {
      mask = document.createElement('canvas');
      mask.width = Math.min(512, srcW);
      mask.height = Math.min(512, Math.round((Math.min(512, srcW) * srcH) / Math.max(1, srcW)));
    }
    const mCtx = mask.getContext('2d')!;
    mCtx.fillStyle = '#f43f5e';
    mCtx.beginPath();
    mCtx.arc(nx * mask.width, ny * mask.height, brushRadius, 0, Math.PI * 2);
    mCtx.fill();

    onEraseMaskUpdated(mask);
    drawPreview();
  };

  if (!sourceImage) return null;

  return (
    <div className="rounded-xl border border-slate-800 bg-slate-900/70 p-4 space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2 text-xs font-bold text-slate-100">
          <Crop className="h-4 w-4 text-emerald-400" />
          <span>
            {lang === 'es'
              ? 'Recortar Encuadre (Enfoca solo tu castillo u objeto)'
              : 'Crop Frame (Focus tightly on your castle or subject)'}
          </span>
        </div>

        <div className="flex flex-wrap items-center gap-1.5 text-[11px]">
          <button
            type="button"
            onClick={() => onChangeCrop({ x: 0, y: 0, w: 1, h: 1 })}
            className="rounded-md border border-slate-700 bg-slate-800 px-2 py-1 text-slate-200 hover:border-emerald-500/50"
          >
            {lang === 'es' ? 'Entera' : 'Full'}
          </button>
          <button
            type="button"
            onClick={() => onChangeCrop({ x: 0.14, y: 0.08, w: 0.76, h: 0.62 })}
            className="inline-flex items-center gap-1 rounded-md border border-emerald-500/40 bg-emerald-500/15 px-2 py-1 font-semibold text-emerald-300 hover:bg-emerald-500/25"
          >
            <Scissors className="h-3 w-3" />
            {lang === 'es' ? 'Quitar bosque/suelo inferior' : 'Trim lower ground/trees'}
          </button>
          <button
            type="button"
            onClick={() => setBrushActive((v) => !v)}
            className={`inline-flex items-center gap-1 rounded-md border px-2 py-1 font-semibold ${
              brushActive
                ? 'border-rose-400 bg-rose-500/20 text-rose-200'
                : 'border-slate-700 bg-slate-800 text-slate-300 hover:border-slate-600'
            }`}
          >
            <Eraser className="h-3 w-3" />
            {lang === 'es' ? 'Borrador manual' : 'Manual Eraser'}
          </button>
          {eraseMaskCanvas && (
            <button
              type="button"
              onClick={() => onEraseMaskUpdated(null)}
              className="inline-flex items-center gap-1 rounded-md border border-slate-700 bg-slate-800 px-2 py-1 text-slate-300 hover:text-white"
            >
              <RotateCcw className="h-3 w-3" />
              {lang === 'es' ? 'Limpiar borrado' : 'Reset erase'}
            </button>
          )}
        </div>
      </div>

      {/* Lienzo de vista previa de recorte y pincel */}
      <div className="flex justify-center overflow-hidden rounded-lg border border-slate-800 bg-slate-950 p-2">
        <canvas
          ref={previewCanvasRef}
          onPointerDown={(e) => {
            if (!brushActive) return;
            drawingRef.current = true;
            paintEraseAt(e.clientX, e.clientY);
          }}
          onPointerMove={(e) => {
            if (!brushActive || !drawingRef.current) return;
            paintEraseAt(e.clientX, e.clientY);
          }}
          onPointerUp={() => {
            drawingRef.current = false;
          }}
          onPointerLeave={() => {
            drawingRef.current = false;
          }}
          className={`max-h-[300px] w-auto rounded ${brushActive ? 'cursor-crosshair touch-none' : ''}`}
        />
      </div>

      {brushActive && (
        <div className="flex items-center justify-between gap-3 rounded-lg border border-rose-500/30 bg-rose-950/20 px-3 py-1.5 text-xs">
          <span className="text-rose-200">
            {lang === 'es'
              ? 'Pinta encima de nubes o árboles que quieras eliminar:'
              : 'Paint over clouds or trees you want to erase:'}
          </span>
          <input
            type="range"
            min={6}
            max={40}
            value={brushRadius}
            onChange={(e) => setBrushRadius(Number(e.target.value))}
            className="w-28 accent-rose-400"
          />
        </div>
      )}

      {/* Deslizadores precisos de los 4 bordes del recorte */}
      <div className="grid grid-cols-2 gap-x-4 gap-y-2 text-[11px] text-slate-300">
        <div>
          <div className="flex justify-between">
            <span>{lang === 'es' ? 'Recorte Izquierdo' : 'Left Crop'}</span>
            <span className="font-mono text-emerald-300">{Math.round(crop.x * 100)}%</span>
          </div>
          <input
            type="range"
            min={0}
            max={60}
            value={Math.round(crop.x * 100)}
            onChange={(e) => {
              const nx = Number(e.target.value) / 100;
              const right = Math.min(1, crop.x + crop.w);
              onChangeCrop({ ...crop, x: nx, w: Math.max(0.15, right - nx) });
            }}
            className="w-full accent-emerald-500"
          />
        </div>

        <div>
          <div className="flex justify-between">
            <span>{lang === 'es' ? 'Recorte Derecho' : 'Right Crop'}</span>
            <span className="font-mono text-emerald-300">
              {Math.round((1 - (crop.x + crop.w)) * 100)}%
            </span>
          </div>
          <input
            type="range"
            min={0}
            max={60}
            value={Math.round((1 - (crop.x + crop.w)) * 100)}
            onChange={(e) => {
              const rightTrim = Number(e.target.value) / 100;
              const newRight = Math.max(crop.x + 0.15, 1 - rightTrim);
              onChangeCrop({ ...crop, w: newRight - crop.x });
            }}
            className="w-full accent-emerald-500"
          />
        </div>

        <div>
          <div className="flex justify-between">
            <span>{lang === 'es' ? 'Recorte Superior (Cielo)' : 'Top Crop (Sky)'}</span>
            <span className="font-mono text-emerald-300">{Math.round(crop.y * 100)}%</span>
          </div>
          <input
            type="range"
            min={0}
            max={60}
            value={Math.round(crop.y * 100)}
            onChange={(e) => {
              const ny = Number(e.target.value) / 100;
              const bottom = Math.min(1, crop.y + crop.h);
              onChangeCrop({ ...crop, y: ny, h: Math.max(0.15, bottom - ny) });
            }}
            className="w-full accent-emerald-500"
          />
        </div>

        <div>
          <div className="flex justify-between">
            <span>{lang === 'es' ? 'Recorte Inferior (Bosque/Suelo)' : 'Bottom Crop (Ground)'}</span>
            <span className="font-mono text-emerald-300">
              {Math.round((1 - (crop.y + crop.h)) * 100)}%
            </span>
          </div>
          <input
            type="range"
            min={0}
            max={65}
            value={Math.round((1 - (crop.y + crop.h)) * 100)}
            onChange={(e) => {
              const botTrim = Number(e.target.value) / 100;
              const newBottom = Math.max(crop.y + 0.15, 1 - botTrim);
              onChangeCrop({ ...crop, h: newBottom - crop.y });
            }}
            className="w-full accent-emerald-500"
          />
        </div>
      </div>
    </div>
  );
};
