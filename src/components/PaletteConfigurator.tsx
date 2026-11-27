import React, { useState } from 'react';
import { Sliders, ShieldCheck, Upload, Lock } from 'lucide-react';
import { SOLID_PALETTE_BLOCKS, getBlockIdsForPreset, isVersionSupported } from '../data/blocks';
import type { BlockAtlasResult } from '../engine/textureAtlas';
import type {
  BlockCategory,
  Language,
  SurvivalPreset,
  VoxelBuildSettings
} from '../types/project';

interface PaletteConfiguratorProps {
  settings: VoxelBuildSettings;
  onChangeSettings: (next: VoxelBuildSettings) => void;
  atlas: BlockAtlasResult;
  isPro: boolean;
  onUploadResourcePack: (file: File) => void;
  onOpenProModal: () => void;
  lang: Language;
}

const CATEGORY_LABELS: Record<BlockCategory, { es: string; en: string }> = {
  concrete: { es: 'Concreto (Liso)', en: 'Concrete (Smooth)' },
  wool: { es: 'Lana', en: 'Wool' },
  terracotta: { es: 'Terracota', en: 'Terracotta' },
  wood: { es: 'Maderas y Tablones', en: 'Wood & Planks' },
  stone: { es: 'Piedras y Ladrillos', en: 'Stone & Bricks' },
  natural: { es: 'Naturales / Hielo / Arena', en: 'Natural / Ice / Sand' },
  copper_prismarine: { es: 'Cobre y Prismarina', en: 'Copper & Prismarine' },
  drops_2026: { es: 'Nuevos Bloques 2026 (26.2–26.4)', en: '2026 Game Drops (26.2–26.4)' },
  precious: { es: 'Minerales Costosos', en: 'Precious Blocks' },
  glass: { es: 'Cristal Tintado', en: 'Stained Glass' },
  decoration: { es: 'Decoración', en: 'Decoration' }
};

export const PaletteConfigurator: React.FC<PaletteConfiguratorProps> = ({
  settings,
  onChangeSettings,
  atlas,
  isPro,
  onUploadResourcePack,
  onOpenProModal,
  lang
}) => {
  const [expandedManual, setExpandedManual] = useState(false);

  const presets: { id: SurvivalPreset; labelEs: string; labelEn: string; descEs: string; descEn: string }[] = [
    {
      id: 'medieval_stone',
      labelEs: '🏰 Piedra Medieval / Castillos',
      labelEn: '🏰 Medieval Stone / Castles',
      descEs: 'Piedra, ladrillos, arenisca, pizarra profunda y maderas sobrias',
      descEn: 'Stone bricks, sandstone, deepslate & architectural woods'
    },
    {
      id: 'safe_no_gravity_fire',
      labelEs: 'Seguro Survival (Recomendado)',
      labelEn: 'Safe Survival (Recommended)',
      descEs: 'Sin arena/grava que cae, sin bloques inflamables ni minerales caros',
      descEn: 'Excludes falling sand/gravel, flammable blocks & costly ores'
    },
    {
      id: 'starter_cheap',
      labelEs: 'Inicio Económico',
      labelEn: 'Early Game Cheap',
      descEs: 'Solo piedra, tierra, maderas comunes y lanas fáciles',
      descEn: 'Basic stone, dirt, planks & farmable wool'
    },
    {
      id: 'mid_survival',
      labelEs: 'Supervivencia Medio',
      labelEn: 'Mid-Game Builder',
      descEs: 'Concreto, terracota, ladrillos, maderas y bloques 2026',
      descEn: 'Concrete, terracotta, bricks, wood & 2026 blocks'
    },
    {
      id: 'concrete_terracotta',
      labelEs: 'Solo Concreto + Terracota',
      labelEn: 'Concrete + Terracotta Only',
      descEs: 'Acabado limpio profesional sin ruido de textura',
      descEn: 'Clean low-noise architectural palette'
    },
    {
      id: 'wool_only',
      labelEs: 'Solo Lanas (Granja de Ovejas)',
      labelEn: 'Wool Only (Sheep Farm)',
      descEs: 'Los 16 colores clásicos de lana',
      descEn: 'All 16 classic wool colors'
    },
    {
      id: 'all_fidelity',
      labelEs: 'Fidelidad Total (Creativo)',
      labelEn: 'Max Fidelity (Creative)',
      descEs: 'Todos los bloques de la versión elegida',
      descEn: 'All blocks available in selected version'
    }
  ];

  const handleSelectPreset = (preset: SurvivalPreset) => {
    onChangeSettings({
      ...settings,
      preset,
      allowedBlockIds: getBlockIdsForPreset(preset, settings.mcVersion)
    });
  };

  const toggleSingleBlock = (blockId: string) => {
    const set = new Set(settings.allowedBlockIds);
    if (set.has(blockId)) {
      if (set.size <= 2) return; // Mantener al menos 2 bloques activos
      set.delete(blockId);
    } else {
      set.add(blockId);
    }
    onChangeSettings({
      ...settings,
      preset: 'custom',
      allowedBlockIds: Array.from(set)
    });
  };

  const categories = Object.keys(CATEGORY_LABELS) as BlockCategory[];
  const allowedSet = new Set(settings.allowedBlockIds);

  return (
    <div className="rounded-xl border border-slate-800 bg-slate-900/60 p-4 space-y-3">
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <ShieldCheck className="h-5 w-5 text-emerald-400" />
          <div>
            <h3 className="text-sm font-bold text-slate-100">
              {lang === 'es' ? 'Modo «Construye con lo que tengo»' : '"Build With What I Have" Palette'}
            </h3>
            <p className="text-[11px] text-slate-400">
              {settings.allowedBlockIds.length}{' '}
              {lang === 'es' ? 'materiales permitidos activos' : 'allowed blocks active'}
            </p>
          </div>
        </div>

        {/* Carga local de paquete de texturas .zip del propio usuario (Pro) */}
        <label
          onClick={(e) => {
            if (!isPro) {
              e.preventDefault();
              onOpenProModal();
            }
          }}
          className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg border border-slate-700 bg-slate-800 px-2.5 py-1.5 text-[11px] font-medium text-slate-200 hover:border-emerald-500/50"
        >
          {isPro ? <Upload className="h-3.5 w-3.5 text-emerald-400" /> : <Lock className="h-3.5 w-3.5 text-amber-400" />}
          <span>{lang === 'es' ? 'Texturas .zip' : 'Pack .zip'}</span>
          {isPro && (
            <input
              type="file"
              accept=".zip"
              className="hidden"
              onChange={(e) => {
                const f = e.target.files?.[0];
                if (f) onUploadResourcePack(f);
              }}
            />
          )}
        </label>
      </div>

      {/* Perfiles preconfigurados de progresión Survival */}
      <div className="grid grid-cols-1 gap-1.5 sm:grid-cols-2">
        {presets.map((p) => {
          const active = settings.preset === p.id;
          return (
            <button
              key={p.id}
              type="button"
              onClick={() => handleSelectPreset(p.id)}
              className={`rounded-lg border p-2 text-left transition ${
                active
                  ? 'border-emerald-500 bg-emerald-500/15 text-slate-100'
                  : 'border-slate-800 bg-slate-950/60 text-slate-300 hover:border-slate-700'
              }`}
            >
              <div className="text-xs font-semibold">{lang === 'es' ? p.labelEs : p.labelEn}</div>
              <div className="mt-0.5 text-[10px] text-slate-400">
                {lang === 'es' ? p.descEs : p.descEn}
              </div>
            </button>
          );
        })}
      </div>

      {/* Controles finos de fidelidad y modificadores Survival */}
      <div className="grid grid-cols-1 gap-2 pt-1 sm:grid-cols-2">
        <label className="flex items-center justify-between rounded-lg border border-slate-800 bg-slate-950/60 px-2.5 py-2 text-xs">
          <span className="text-slate-300">
            {lang === 'es' ? 'Balancear recursos similares' : 'Balance similar blocks'}
          </span>
          <input
            type="checkbox"
            checked={settings.blockBalancing}
            onChange={(e) =>
              onChangeSettings({ ...settings, blockBalancing: e.target.checked })
            }
            className="h-4 w-4 accent-emerald-500"
          />
        </label>

        <label
          onClick={(e) => {
            if (!isPro) {
              e.preventDefault();
              onOpenProModal();
            }
          }}
          className="flex cursor-pointer items-center justify-between rounded-lg border border-slate-800 bg-slate-950/60 px-2.5 py-2 text-xs"
        >
          <span className="flex items-center gap-1 text-slate-300">
            {!isPro && <Lock className="h-3 w-3 text-amber-400" />}
            {lang === 'es' ? 'Alfombras Anti-Spawn' : 'Spawn-Proof Carpets'}
          </span>
          <input
            type="checkbox"
            checked={settings.spawnProofCarpets}
            onChange={(e) =>
              isPro && onChangeSettings({ ...settings, spawnProofCarpets: e.target.checked })
            }
            className="h-4 w-4 accent-emerald-500"
          />
        </label>

        {settings.mode === 'wall_2d' && (
          <label
            onClick={(e) => {
              if (!isPro) {
                e.preventDefault();
                onOpenProModal();
              }
            }}
            className="flex cursor-pointer items-center justify-between rounded-lg border border-slate-800 bg-slate-950/60 px-2.5 py-2 text-xs sm:col-span-2"
          >
            <span className="flex items-center gap-1 text-slate-300">
              {!isPro && <Lock className="h-3 w-3 text-amber-400" />}
              {lang === 'es'
                ? 'Doble Capa con Cristal Tintado (+400 subtonos Pro)'
                : 'Double-Layer Stained Glass (+400 tones Pro)'}
            </span>
            <input
              type="checkbox"
              checked={settings.stainedGlassDoubleLayer}
              onChange={(e) =>
                isPro &&
                onChangeSettings({ ...settings, stainedGlassDoubleLayer: e.target.checked })
              }
              className="h-4 w-4 accent-emerald-500"
            />
          </label>
        )}
      </div>

      {/* Selector libre bloque por bloque */}
      <button
        type="button"
        onClick={() => setExpandedManual((v) => !v)}
        className="flex w-full items-center justify-between rounded-lg border border-slate-800 bg-slate-950/80 px-3 py-2 text-xs font-medium text-slate-200 hover:border-slate-700"
      >
        <span className="inline-flex items-center gap-1.5">
          <Sliders className="h-3.5 w-3.5 text-sky-400" />
          {lang === 'es'
            ? 'Personalizar inventario bloque por bloque'
            : 'Customize block-by-block inventory'}
        </span>
        <span>{expandedManual ? '▲' : '▼'}</span>
      </button>

      {expandedManual && (
        <div className="max-h-64 space-y-3 overflow-y-auto rounded-lg border border-slate-800 bg-slate-950/90 p-3">
          {categories
            .filter((cat) => cat !== 'glass')
            .map((cat) => {
              const catBlocks = SOLID_PALETTE_BLOCKS.filter(
                (b) => b.category === cat && isVersionSupported(b.minVersion, settings.mcVersion)
              );
              if (catBlocks.length === 0) return null;

              return (
                <div key={cat}>
                  <div className="mb-1.5 text-[11px] font-semibold uppercase tracking-wider text-slate-400">
                    {lang === 'es' ? CATEGORY_LABELS[cat].es : CATEGORY_LABELS[cat].en}
                  </div>
                  <div className="grid grid-cols-2 gap-1 sm:grid-cols-3">
                    {catBlocks.map((b) => {
                      const checked = allowedSet.has(b.id);
                      return (
                        <button
                          key={b.id}
                          type="button"
                          onClick={() => toggleSingleBlock(b.id)}
                          className={`flex items-center gap-1.5 rounded border px-2 py-1 text-left text-[11px] transition ${
                            checked
                              ? 'border-emerald-500/60 bg-emerald-500/15 text-slate-100'
                              : 'border-slate-800 bg-slate-900/50 text-slate-500'
                          }`}
                        >
                          <img
                            src={atlas.tileDataUrls.get(b.id)}
                            alt=""
                            className="h-4 w-4 shrink-0 rounded-sm [image-rendering:pixelated]"
                          />
                          <span className="truncate">{lang === 'es' ? b.nameEs : b.nameEn}</span>
                        </button>
                      );
                    })}
                  </div>
                </div>
              );
            })}
        </div>
      )}
    </div>
  );
};
