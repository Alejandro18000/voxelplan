import React, { useState } from 'react';
import {
  ArrowLeft,
  ArrowRight,
  Sun,
  Sunset,
  Moon,
  Sparkles,
  Clock,
  Blocks,
  Wand2,
  Check,
  Image as ImageIcon
} from 'lucide-react';
import { BLOCK_MAP, getBlockIdsForPreset } from '../data/blocks';
import { estimateSurvivalBuildTime, getSuggestedDecorations } from '../engine/decorationEngine';
import type { BlockAtlasResult } from '../engine/textureAtlas';
import { Viewer3D } from './Viewer3D';
import type {
  DecorationOptions,
  Language,
  LightingPreset,
  TextureSourceMode,
  VoxelBuildSettings,
  VoxelGridSerialized
} from '../types/project';

interface FinalPreviewScreenProps {
  grid: VoxelGridSerialized;
  atlas: BlockAtlasResult;
  textureMode: TextureSourceMode;
  onToggleTextureMode: (mode: TextureSourceMode) => void;
  settings: VoxelBuildSettings;
  onChangeSettings: (next: VoxelBuildSettings) => void;
  onChangeDecorations: (next: DecorationOptions) => void;
  croppedPreviewUrl: string | null;
  aiDepthBusy: string | null;
  hasActiveAiDepth: boolean;
  onRunAiDepth: () => void;
  onBackToScan: () => void;
  onApproveToBuild: () => void;
  lang: Language;
}

export const FinalPreviewScreen: React.FC<FinalPreviewScreenProps> = ({
  grid,
  atlas,
  textureMode,
  onToggleTextureMode,
  settings,
  onChangeSettings,
  onChangeDecorations,
  croppedPreviewUrl,
  aiDepthBusy,
  hasActiveAiDepth,
  onRunAiDepth,
  onBackToScan,
  onApproveToBuild,
  lang
}) => {
  const [lighting, setLighting] = useState<LightingPreset>('day');
  const [showOriginalCompare, setShowOriginalCompare] = useState(true);

  const suggestions = getSuggestedDecorations(settings.archetype, settings.mcVersion);
  const estTime = estimateSurvivalBuildTime(grid.nonAirCount, lang);
  const totalDecorativeBlocks = grid.materials.reduce((acc, m) => acc + (m.decorativeCount || 0), 0);

  return (
    <div className="space-y-4">
      {/* Encabezado de decisión: ¿Es esto lo que quieres construir? */}
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-emerald-500/40 bg-gradient-to-r from-emerald-950/50 via-slate-900 to-sky-950/40 p-4">
        <div>
          <span className="inline-flex items-center gap-1 rounded-full bg-emerald-500/20 px-2.5 py-0.5 text-[11px] font-bold text-emerald-300">
            {lang === 'es' ? 'PASO 2 DE 3 — VISTA DE RESULTADO FINAL' : 'STEP 2 OF 3 — FINISHED BUILD PREVIEW'}
          </span>
          <h2 className="mt-1 text-lg font-extrabold text-white">
            {lang === 'es'
              ? 'Así quedará tu construcción terminada en Minecraft'
              : 'This is how your finished Minecraft build will look'}
          </h2>
          <p className="text-xs text-slate-300">
            {lang === 'es'
              ? 'Gira el modelo 360°, prueba el decorado sugerido y comprueba si es lo que buscas antes de generar el plan capa por capa.'
              : 'Inspect in 360°, toggle suggested decorations, and confirm before starting your layer-by-layer plan.'}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={onBackToScan}
            className="inline-flex items-center gap-1.5 rounded-xl border border-slate-700 bg-slate-800 px-3.5 py-2.5 text-xs font-bold text-slate-200 hover:border-slate-500"
          >
            <ArrowLeft className="h-4 w-4" />
            {lang === 'es' ? 'Ajustar Recorte / Imagen' : 'Adjust Crop / Image'}
          </button>

          <button
            type="button"
            onClick={onApproveToBuild}
            className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-500 px-5 py-2.5 text-xs font-extrabold text-slate-950 shadow-lg shadow-emerald-500/25 hover:bg-emerald-400"
          >
            <span>
              {lang === 'es'
                ? '¡Sí, así lo quiero! Ver Plan Capa por Capa'
                : 'Looks Great! Start Layer-by-Layer Plan'}
            </span>
            <ArrowRight className="h-4 w-4" />
          </button>
        </div>
      </div>

      {/* Zona principal: Visor 3D de Obra Terminada (grande) + Panel de Comparación y Decorado Sugerido */}
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-12">
        {/* Columna izquierda: Visor 3D grande con selector Día / Atardecer / Noche y Texturas Reales */}
        <div className="space-y-3 lg:col-span-8">
          <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-slate-800 bg-slate-900/75 px-3 py-2">
            <div className="flex items-center gap-1.5">
              <span className="text-[11px] font-semibold text-slate-400">
                {lang === 'es' ? 'Ambiente:' : 'Lighting:'}
              </span>
              {(
                [
                  { id: 'day', icon: Sun, es: 'Día', en: 'Day' },
                  { id: 'sunset', icon: Sunset, es: 'Atardecer', en: 'Sunset' },
                  { id: 'night', icon: Moon, es: 'Noche (Luces)', en: 'Night (Lights)' }
                ] as const
              ).map((item) => {
                const Icon = item.icon;
                const active = lighting === item.id;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => setLighting(item.id)}
                    className={`inline-flex items-center gap-1 rounded-lg px-2.5 py-1 text-xs font-semibold transition ${
                      active
                        ? 'bg-amber-400 text-slate-950'
                        : 'bg-slate-800 text-slate-300 hover:bg-slate-700'
                    }`}
                  >
                    <Icon className="h-3.5 w-3.5" />
                    {lang === 'es' ? item.es : item.en}
                  </button>
                );
              })}
            </div>

            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={() =>
                  onToggleTextureMode(textureMode === 'vanilla_cdn' ? 'cc0_safe' : 'vanilla_cdn')
                }
                className={`rounded-lg border px-2.5 py-1 text-xs font-semibold ${
                  textureMode === 'vanilla_cdn'
                    ? 'border-emerald-500/50 bg-emerald-500/15 text-emerald-300'
                    : 'border-slate-700 bg-slate-800 text-slate-300'
                }`}
              >
                {textureMode === 'vanilla_cdn'
                  ? lang === 'es'
                    ? '🧱 Texturas Reales Vanilla'
                    : '🧱 Real Vanilla Textures'
                  : lang === 'es'
                  ? '🎨 Texturas Estilizadas CC0'
                  : '🎨 Stylized CC0 Textures'}
              </button>
            </div>
          </div>

          <div className="relative">
            <Viewer3D
              grid={grid}
              atlas={atlas}
              sliceAxis="y"
              currentSlice={0}
              cutMode="full_model"
              highlightedBlockId={null}
              lightingPreset={lighting}
              hideSliceFrame={true}
              hideTopBar={true}
              minHeightClass="min-h-[470px]"
              lang={lang}
            />

            {/* Mini comparador flotante de la foto original recortada */}
            {croppedPreviewUrl && showOriginalCompare && (
              <div className="absolute right-3 top-3 w-36 overflow-hidden rounded-xl border border-slate-600/80 bg-slate-950/90 shadow-2xl sm:w-44">
                <div className="flex items-center justify-between bg-slate-900 px-2 py-1 text-[10px] font-bold text-slate-300">
                  <span className="inline-flex items-center gap-1">
                    <ImageIcon className="h-3 w-3 text-sky-400" />
                    {lang === 'es' ? 'Tu Foto' : 'Original'}
                  </span>
                  <button
                    type="button"
                    onClick={() => setShowOriginalCompare(false)}
                    className="text-slate-400 hover:text-white"
                  >
                    ✕
                  </button>
                </div>
                <img
                  src={croppedPreviewUrl}
                  alt="Original"
                  className="max-h-28 w-full object-contain bg-black/50"
                />
              </div>
            )}

            {croppedPreviewUrl && !showOriginalCompare && (
              <button
                type="button"
                onClick={() => setShowOriginalCompare(true)}
                className="absolute right-3 top-3 inline-flex items-center gap-1 rounded-lg border border-slate-700 bg-slate-900/90 px-2.5 py-1 text-[11px] font-semibold text-slate-200 hover:border-sky-400"
              >
                <ImageIcon className="h-3.5 w-3.5 text-sky-400" />
                {lang === 'es' ? 'Comparar Foto' : 'Compare Photo'}
              </button>
            )}
          </div>

          {/* Barra de ajustes rápidos si aún no le convence el resultado */}
          <div className="flex flex-wrap items-center gap-2 rounded-xl border border-slate-800 bg-slate-900/60 p-3 text-xs">
            <span className="font-bold text-slate-300">
              {lang === 'es' ? '¿Quieres refinarlo aquí mismo?' : 'Quick refinements:'}
            </span>

            <button
              type="button"
              onClick={() =>
                onChangeSettings({
                  ...settings,
                  targetWidth: Math.min(160, settings.targetWidth + 24),
                  targetHeight: Math.min(256, Math.round(settings.targetHeight * 1.25)),
                  targetDepth: Math.min(64, settings.targetDepth + 8)
                })
              }
              className="rounded-lg border border-emerald-500/40 bg-emerald-500/15 px-2.5 py-1 font-semibold text-emerald-300 hover:bg-emerald-500/25"
            >
              {lang === 'es' ? '+ Más Detalle (Más Grande)' : '+ More Detail (Larger)'}
            </button>

            <button
              type="button"
              onClick={() =>
                onChangeSettings({
                  ...settings,
                  preset: 'medieval_stone',
                  nightColorCorrection: true,
                  allowedBlockIds: getBlockIdsForPreset('medieval_stone', settings.mcVersion)
                })
              }
              className="rounded-lg border border-amber-500/40 bg-amber-500/15 px-2.5 py-1 font-semibold text-amber-200 hover:bg-amber-500/25"
            >
              {lang === 'es' ? '🏰 Paleta Piedra Medieval' : '🏰 Medieval Stone Palette'}
            </button>

            <button
              type="button"
              onClick={() =>
                onChangeSettings({
                  ...settings,
                  nightColorCorrection: !settings.nightColorCorrection
                })
              }
              className={`rounded-lg border px-2.5 py-1 font-semibold ${
                settings.nightColorCorrection
                  ? 'border-sky-400 bg-sky-500/20 text-sky-200'
                  : 'border-slate-700 bg-slate-800 text-slate-300'
              }`}
            >
              {lang === 'es'
                ? `Corrección Luz Nocturna: ${settings.nightColorCorrection ? 'SÍ' : 'NO'}`
                : `Night Light Fix: ${settings.nightColorCorrection ? 'ON' : 'OFF'}`}
            </button>

            {settings.mode !== 'mesh_3d' && (
              <button
                type="button"
                disabled={Boolean(aiDepthBusy)}
                onClick={onRunAiDepth}
                className="inline-flex items-center gap-1 rounded-lg bg-sky-400 px-2.5 py-1 font-bold text-slate-950 hover:bg-sky-300 disabled:opacity-60"
              >
                <Wand2 className="h-3.5 w-3.5" />
                {aiDepthBusy
                  ? aiDepthBusy
                  : hasActiveAiDepth
                  ? lang === 'es'
                    ? '✓ Profundidad IA Activa'
                    : '✓ Depth AI Active'
                  : lang === 'es'
                  ? 'Profundidad IA (Gratis)'
                  : 'Free Depth AI'}
              </button>
            )}
          </div>
        </div>

        {/* Columna derecha: Métricas + Decorado Sugerido Contextual */}
        <div className="space-y-4 lg:col-span-4">
          {/* Ficha de viabilidad Survival */}
          <div className="rounded-xl border border-slate-800 bg-slate-900/75 p-4 space-y-3">
            <h3 className="text-xs font-bold uppercase tracking-wider text-slate-400">
              {lang === 'es' ? 'Resumen de la Obra' : 'Build Summary'}
            </h3>
            <div className="grid grid-cols-3 gap-2 text-center">
              <div className="rounded-lg border border-slate-800 bg-slate-950 p-2">
                <div className="text-[10px] text-slate-400">
                  {lang === 'es' ? 'Tamaño' : 'Size'}
                </div>
                <div className="font-mono text-xs font-extrabold text-white">
                  {grid.sizeX}×{grid.sizeY}×{grid.sizeZ}
                </div>
              </div>
              <div className="rounded-lg border border-slate-800 bg-slate-950 p-2">
                <div className="flex items-center justify-center gap-1 text-[10px] text-slate-400">
                  <Blocks className="h-3 w-3 text-emerald-400" />
                  {lang === 'es' ? 'Bloques' : 'Blocks'}
                </div>
                <div className="font-mono text-xs font-extrabold text-emerald-300">
                  {grid.nonAirCount.toLocaleString()}
                </div>
              </div>
              <div className="rounded-lg border border-slate-800 bg-slate-950 p-2">
                <div className="flex items-center justify-center gap-1 text-[10px] text-slate-400">
                  <Clock className="h-3 w-3 text-sky-400" />
                  Survival
                </div>
                <div className="font-mono text-xs font-extrabold text-sky-300">{estTime}</div>
              </div>
            </div>

            {/* Top 6 materiales principales */}
            <div className="space-y-1">
              <div className="text-[11px] font-semibold text-slate-400">
                {lang === 'es' ? 'Materiales principales:' : 'Top materials:'}
              </div>
              <div className="grid grid-cols-2 gap-1.5">
                {grid.materials.slice(0, 6).map((m) => {
                  const def = BLOCK_MAP.get(m.blockId);
                  return (
                    <div
                      key={m.blockId}
                      className="flex items-center gap-1.5 rounded-md border border-slate-800 bg-slate-950/80 px-2 py-1 text-[11px]"
                    >
                      <img
                        src={atlas.tileDataUrls.get(m.blockId)}
                        alt=""
                        className="h-4 w-4 shrink-0 rounded-sm [image-rendering:pixelated]"
                      />
                      <span className="truncate text-slate-200">
                        {lang === 'es' ? def?.nameEs : def?.nameEn}
                      </span>
                      <span className="ml-auto font-mono text-[10px] text-emerald-300">
                        {m.totalCount}
                      </span>
                    </div>
                  );
                })}
              </div>
            </div>
          </div>

          {/* MOTOR DE DECORADO SUGERIDO CONTEXTUAL */}
          <div className="rounded-xl border border-amber-500/35 bg-gradient-to-b from-amber-950/20 to-slate-900/90 p-4 space-y-2.5">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-1.5">
                <Sparkles className="h-4 w-4 text-amber-400" />
                <h3 className="text-sm font-extrabold text-amber-200">
                  {lang === 'es' ? 'Decorado Sugerido (1 Clic)' : 'Suggested Decorations (1-Click)'}
                </h3>
              </div>
              {totalDecorativeBlocks > 0 && (
                <span className="rounded-full bg-amber-400/20 px-2 py-0.5 text-[10px] font-bold text-amber-300">
                  +{totalDecorativeBlocks} {lang === 'es' ? 'extras' : 'extras'}
                </span>
              )}
            </div>
            <p className="text-[11px] text-slate-300">
              {lang === 'es'
                ? 'Mejoras de constructor profesional adaptadas a lo que escaneaste (se aplican al instante y puedes quitarlas cuando quieras):'
                : 'Builder-pro enhancements tailored to your scanned structure (instant & reversible):'}
            </p>

            <div className="space-y-2">
              {suggestions.map((item) => {
                const enabled = settings.decorations[item.key];
                return (
                  <button
                    key={item.key}
                    type="button"
                    onClick={() => {
                      const nextDec = { ...settings.decorations, [item.key]: !enabled };
                      onChangeDecorations(nextDec);
                      if (item.key === 'lightingFixtures' && !enabled) {
                        setLighting('night');
                      }
                    }}
                    className={`flex w-full items-start justify-between gap-2 rounded-xl border p-2.5 text-left transition ${
                      enabled
                        ? 'border-emerald-400 bg-emerald-500/15'
                        : 'border-slate-800 bg-slate-950/70 hover:border-slate-700'
                    }`}
                  >
                    <div className="space-y-0.5">
                      <div className="flex flex-wrap items-center gap-1.5 text-xs font-bold text-slate-100">
                        <span>{lang === 'es' ? item.titleEs : item.titleEn}</span>
                        {item.recommended && (
                          <span className="rounded bg-amber-400/20 px-1.5 py-0.5 text-[9px] font-extrabold uppercase text-amber-300">
                            {lang === 'es' ? 'Sugerido' : 'Suggested'}
                          </span>
                        )}
                      </div>
                      <p className="text-[11px] text-slate-400">
                        {lang === 'es' ? item.descEs : item.descEn}
                      </p>
                    </div>
                    <div
                      className={`mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-md border ${
                        enabled
                          ? 'border-emerald-400 bg-emerald-400 text-slate-950'
                          : 'border-slate-600 bg-slate-900'
                      }`}
                    >
                      {enabled && <Check className="h-3.5 w-3.5 stroke-[3]" />}
                    </div>
                  </button>
                );
              })}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
