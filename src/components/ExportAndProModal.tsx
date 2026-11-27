import React, { useState } from 'react';
import { Download, Crown, Sparkles, PlayCircle, Check, Copy, AlertTriangle } from 'lucide-react';
import { APP_CONFIG } from '../config/appConfig';
import {
  exportBedrockMcPack,
  exportBedrockMcStructure,
  exportBlueprintSheetPng,
  exportJavaStructureNbt,
  exportLitematic,
  exportSpongeSchem,
  saveOrShareBinaryFile
} from '../engine/exporters';
import type { UserEntitlements } from '../services/storage';
import type { Language, MinecraftVersion, VoxelGridSerialized } from '../types/project';

interface ExportAndProModalProps {
  open: boolean;
  initialTab: 'export' | 'pro';
  onClose: () => void;
  grid: VoxelGridSerialized;
  currentLayerY: number;
  projectName: string;
  mcVersion: MinecraftVersion;
  entitlements: UserEntitlements;
  onUpdateEntitlements: (next: UserEntitlements) => void;
  lang: Language;
}

export const ExportAndProModal: React.FC<ExportAndProModalProps> = ({
  open,
  initialTab,
  onClose,
  grid,
  currentLayerY,
  projectName,
  mcVersion,
  entitlements,
  onUpdateEntitlements,
  lang
}) => {
  const [tab, setTab] = useState<'export' | 'pro'>(initialTab);
  const [commandToast, setCommandToast] = useState<string | null>(null);
  const [rewardPlaying, setRewardPlaying] = useState(false);

  if (!open) return null;

  const slug =
    projectName
      .toLowerCase()
      .replace(/[^a-z0-9_-]+/g, '_')
      .replace(/^_+|_+$/g, '')
      .slice(0, 32) || 'voxelplan_build';

  const exceedsVanillaStructureBlock =
    grid.sizeX > 48 || grid.sizeY > 48 || grid.sizeZ > 48;

  const handleExport = async (
    kind: 'mcpack' | 'mcstructure' | 'litematic' | 'schem' | 'nbt' | 'png'
  ) => {
    if (kind === 'mcpack') {
      const { bytes, commandHint } = exportBedrockMcPack(grid, projectName);
      setCommandToast(commandHint);
      await saveOrShareBinaryFile(bytes, `${slug}.mcpack`, 'application/zip');
      return;
    }
    if (kind === 'mcstructure') {
      const bytes = exportBedrockMcStructure(grid);
      await saveOrShareBinaryFile(bytes, `${slug}.mcstructure`);
      return;
    }
    if (kind === 'litematic') {
      const bytes = exportLitematic(grid, projectName, mcVersion);
      await saveOrShareBinaryFile(bytes, `${slug}.litematic`);
      return;
    }
    if (kind === 'schem') {
      const bytes = exportSpongeSchem(grid, mcVersion);
      await saveOrShareBinaryFile(bytes, `${slug}.schem`);
      return;
    }
    if (kind === 'nbt') {
      const bytes = exportJavaStructureNbt(grid, mcVersion);
      await saveOrShareBinaryFile(bytes, `${slug}.nbt`);
      return;
    }
    if (kind === 'png') {
      const watermark = !entitlements.isProLifetime && entitlements.freeRewardedExportsLeft <= 0;
      const bytes = await exportBlueprintSheetPng(
        grid,
        Math.min(grid.sizeY - 1, currentLayerY),
        projectName,
        lang,
        watermark
      );
      if (!entitlements.isProLifetime && entitlements.freeRewardedExportsLeft > 0) {
        onUpdateEntitlements({
          ...entitlements,
          freeRewardedExportsLeft: entitlements.freeRewardedExportsLeft - 1
        });
      }
      await saveOrShareBinaryFile(bytes, `${slug}_layer_${currentLayerY + 1}.png`, 'image/png');
    }
  };

  // Video recompensado opcional SOLO para desbloquear funciones locales de costo de servidor $0
  const handleWatchRewardedForFreeExport = () => {
    setRewardPlaying(true);
    setTimeout(() => {
      setRewardPlaying(false);
      onUpdateEntitlements({
        ...entitlements,
        freeRewardedExportsLeft: entitlements.freeRewardedExportsLeft + 2
      });
    }, 1800);
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4 backdrop-blur-sm">
      <div className="max-h-[90vh] w-full max-w-2xl overflow-y-auto rounded-2xl border border-slate-700 bg-slate-900 p-5 shadow-2xl">
        <div className="flex items-center justify-between border-b border-slate-800 pb-3">
          <div className="flex gap-2">
            <button
              type="button"
              onClick={() => setTab('export')}
              className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold ${
                tab === 'export'
                  ? 'bg-emerald-500 text-slate-950'
                  : 'bg-slate-800 text-slate-300 hover:bg-slate-700'
              }`}
            >
              <Download className="h-3.5 w-3.5" />
              {lang === 'es' ? 'Exportar Java / Bedrock / PNG' : 'Export Java / Bedrock / PNG'}
            </button>
            <button
              type="button"
              onClick={() => setTab('pro')}
              className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold ${
                tab === 'pro'
                  ? 'bg-amber-400 text-slate-950'
                  : 'bg-slate-800 text-slate-300 hover:bg-slate-700'
              }`}
            >
              <Crown className="h-3.5 w-3.5" />
              {lang === 'es' ? 'Pro Vitalicio y Créditos IA 3D' : 'Lifetime Pro & 3D AI Credits'}
            </button>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg px-2 py-1 text-slate-400 hover:bg-slate-800 hover:text-white"
          >
            ✕
          </button>
        </div>

        {tab === 'export' ? (
          <div className="mt-4 space-y-3">
            <p className="text-xs text-slate-300">
              {lang === 'es'
                ? 'Exportación universal sin permisos intrusivos ni depuración inalámbrica. Compatible con Minecraft Bedrock (Android, iOS, Windows, Consolas) y Java (1.20 a 26.4).'
                : 'Universal export with zero intrusive storage permissions or wireless debugging. Compatible with Bedrock & Java 1.20–26.4.'}
            </p>

            {exceedsVanillaStructureBlock && (
              <div className="flex items-start gap-2 rounded-lg border border-amber-500/30 bg-amber-950/30 p-2.5 text-xs text-amber-200">
                <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-amber-400" />
                <span>
                  {lang === 'es'
                    ? `Tu modelo mide ${grid.sizeX}×${grid.sizeY}×${grid.sizeZ} (supera el límite 48×48×48 del Bloque de Estructura clásico). En Java usa Litematica (.litematic), WorldEdit (.schem) o el comando /place template.`
                    : `Your build is ${grid.sizeX}×${grid.sizeY}×${grid.sizeZ} (exceeds vanilla 48×48×48 Structure Block limit). Use .litematic, .schem, or /place template in Java.`}
                </span>
              </div>
            )}

            {commandToast && (
              <div className="flex items-center justify-between gap-2 rounded-lg border border-emerald-500/40 bg-emerald-950/40 p-2.5 text-xs text-emerald-200">
                <div>
                  <div className="font-semibold">
                    {lang === 'es'
                      ? '¡.mcpack generado! Ábrelo con 1 toque y escribe en el chat del mundo:'
                      : '.mcpack ready! Open it and run in world chat:'}
                  </div>
                  <code className="font-mono text-emerald-300">{commandToast}</code>
                </div>
                <button
                  type="button"
                  onClick={() => navigator.clipboard?.writeText(commandToast)}
                  className="inline-flex items-center gap-1 rounded bg-emerald-500/20 px-2 py-1 text-emerald-200 hover:bg-emerald-500/30"
                >
                  <Copy className="h-3.5 w-3.5" />
                  Copiar
                </button>
              </div>
            )}

            <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
              <button
                type="button"
                onClick={() => handleExport('mcpack')}
                className="flex flex-col rounded-xl border border-emerald-500/40 bg-emerald-950/25 p-3 text-left hover:border-emerald-400"
              >
                <span className="text-xs font-bold text-emerald-300">
                  Bedrock Add-On 1-Toque (.mcpack)
                </span>
                <span className="mt-1 text-[11px] text-slate-300">
                  {lang === 'es'
                    ? 'Ideal para Android / iOS / Windows. Se importa directo a Minecraft sin tocar carpetas.'
                    : 'Best for Android / iOS / Windows. Imports directly on tap.'}
                </span>
              </button>

              <button
                type="button"
                onClick={() => handleExport('litematic')}
                className="flex flex-col rounded-xl border border-slate-700 bg-slate-800/70 p-3 text-left hover:border-sky-400"
              >
                <span className="text-xs font-bold text-sky-300">Litematica (.litematic)</span>
                <span className="mt-1 text-[11px] text-slate-300">
                  {lang === 'es'
                    ? 'Holograma capa por capa estándar para Java Edition.'
                    : 'Standard hologram schematic for Java Litematica.'}
                </span>
              </button>

              <button
                type="button"
                onClick={() => handleExport('schem')}
                className="flex flex-col rounded-xl border border-slate-700 bg-slate-800/70 p-3 text-left hover:border-sky-400"
              >
                <span className="text-xs font-bold text-slate-100">WorldEdit / Sponge (.schem)</span>
                <span className="mt-1 text-[11px] text-slate-400">
                  {lang === 'es'
                    ? 'Compatible con WorldEdit, FAWE y servidores.'
                    : 'Compatible with WorldEdit & FAWE servers.'}
                </span>
              </button>

              <button
                type="button"
                onClick={() => handleExport('nbt')}
                className="flex flex-col rounded-xl border border-slate-700 bg-slate-800/70 p-3 text-left hover:border-sky-400"
              >
                <span className="text-xs font-bold text-slate-100">
                  Java Structure Dual (.nbt 1.21 + 26.3)
                </span>
                <span className="mt-1 text-[11px] text-slate-400">
                  {lang === 'es'
                    ? 'Incluye claves duales para cargar sin fallos en 1.21 y 26.3/26.4.'
                    : 'Includes dual NBT keys for 1.21 and 26.3+ compatibility.'}
                </span>
              </button>

              <button
                type="button"
                onClick={() => handleExport('mcstructure')}
                className="flex flex-col rounded-xl border border-slate-700 bg-slate-800/70 p-3 text-left hover:border-sky-400"
              >
                <span className="text-xs font-bold text-slate-100">
                  Bedrock Raw (.mcstructure)
                </span>
                <span className="mt-1 text-[11px] text-slate-400">
                  {lang === 'es'
                    ? 'Compatible con Structura, Holoprint y Bloque de Estructura.'
                    : 'Compatible with Structura, Holoprint & Structure Block.'}
                </span>
              </button>

              <button
                type="button"
                onClick={() => handleExport('png')}
                className="flex flex-col rounded-xl border border-purple-500/40 bg-purple-950/20 p-3 text-left hover:border-purple-400"
              >
                <span className="text-xs font-bold text-purple-300">
                  {lang === 'es' ? 'Hoja de Plano Imprimible (.PNG)' : 'Printable Layer Sheet (.PNG)'}
                </span>
                <span className="mt-1 text-[11px] text-slate-300">
                  {entitlements.isProLifetime || entitlements.freeRewardedExportsLeft > 0
                    ? lang === 'es'
                      ? 'Sin marca de agua activa • Ideal para jugadores de consola'
                      : 'Watermark-free unlocked • Great for console builders'
                    : lang === 'es'
                    ? 'Con marca de agua discreta (desbloquea abajo gratis o con Pro)'
                    : 'Includes small footer watermark'}
                </span>
              </button>
            </div>

            {!entitlements.isProLifetime && (
              <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-slate-800 bg-slate-950/80 p-3 text-xs">
                <span className="text-slate-300">
                  {lang === 'es'
                    ? `Exportaciones PNG limpias gratis disponibles: ${entitlements.freeRewardedExportsLeft}`
                    : `Watermark-free PNG exports available: ${entitlements.freeRewardedExportsLeft}`}
                </span>
                <button
                  type="button"
                  disabled={rewardPlaying}
                  onClick={handleWatchRewardedForFreeExport}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-sky-500/40 bg-sky-500/15 px-3 py-1.5 font-medium text-sky-300 hover:bg-sky-500/25 disabled:opacity-50"
                >
                  <PlayCircle className="h-4 w-4" />
                  {rewardPlaying
                    ? lang === 'es'
                      ? 'Bonificando +2 exportaciones...'
                      : 'Granting +2 exports...'
                    : lang === 'es'
                    ? '+2 Exportaciones Limpias Gratis (Opcional)'
                    : '+2 Free Clean Exports (Optional)'}
                </button>
              </div>
            )}
          </div>
        ) : (
          <div className="mt-4 space-y-4">
            {/* Pago único Pro de por vida ($4.49 USD — sin suscripciones forzosas) */}
            <div className="rounded-xl border border-amber-400/40 bg-gradient-to-br from-amber-950/35 to-slate-900 p-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <span className="inline-flex items-center gap-1 rounded-full bg-amber-400/20 px-2.5 py-0.5 text-[11px] font-bold text-amber-300">
                    <Crown className="h-3.5 w-3.5" />
                    {lang === 'es' ? 'PAGO ÚNICO • SIN SUSCRIPCIÓN' : 'ONE-TIME • NO SUBSCRIPTION'}
                  </span>
                  <h4 className="mt-1 text-base font-bold text-white">
                    {lang === 'es' ? 'Pase VoxelPlan Pro de por Vida' : 'VoxelPlan Pro Lifetime'} — $
                    {APP_CONFIG.pricing.proLifetimeUsd} USD
                  </h4>
                </div>
                {entitlements.isProLifetime ? (
                  <span className="inline-flex items-center gap-1 rounded-lg bg-emerald-500/20 px-3 py-1.5 text-xs font-bold text-emerald-300">
                    <Check className="h-4 w-4" /> Activo
                  </span>
                ) : (
                  <button
                    type="button"
                    onClick={() =>
                      onUpdateEntitlements({ ...entitlements, isProLifetime: true })
                    }
                    className="rounded-xl bg-amber-400 px-4 py-2 text-xs font-bold text-slate-950 hover:bg-amber-300"
                  >
                    {lang === 'es'
                      ? 'Activar Pro (Modo Prueba Local / Play Billing)'
                      : 'Unlock Pro (Sandbox / Play Billing)'}
                  </button>
                )}
              </div>

              <ul className="mt-3 grid grid-cols-1 gap-1.5 text-xs text-slate-200 sm:grid-cols-2">
                <li>✓ Planos PNG/PDF sin marca de agua</li>
                <li>✓ Carga local de paquetes de texturas .zip</li>
                <li>✓ Modo Doble Capa con Cristal Tintado</li>
                <li>✓ Modificador automático «Anti-Spawn»</li>
                <li>✓ Proyectos guardados offline ilimitados</li>
                <li>✓ Cero anuncios opcionales para siempre</li>
              </ul>
            </div>

            {/* Paquetes de Créditos IA Fase 2 sin caducidad */}
            <div className="rounded-xl border border-slate-800 bg-slate-950/70 p-4">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <Sparkles className="h-4 w-4 text-sky-400" />
                  <h4 className="text-sm font-bold text-slate-100">
                    {lang === 'es'
                      ? 'Packs de Créditos IA 3D (Sin Caducidad — Fase 2)'
                      : 'Non-Expiring 3D AI Credit Packs (Phase 2)'}
                  </h4>
                </div>
                <span className="rounded-full bg-sky-500/20 px-2.5 py-0.5 text-xs font-semibold text-sky-300">
                  {entitlements.aiCredits} {lang === 'es' ? 'créditos' : 'credits'}
                </span>
              </div>
              <p className="mt-1 text-[11px] text-slate-400">
                {lang === 'es'
                  ? '1 crédito = 1 escultura 3D Estándar (TRELLIS) • 10 créditos = 1 escultura 3D HD (Tripo3D)'
                  : '1 credit = 1 Standard 3D model (TRELLIS) • 10 credits = 1 HD 3D model (Tripo3D)'}
              </p>

              <div className="mt-3 grid grid-cols-1 gap-2.5 sm:grid-cols-3">
                {APP_CONFIG.pricing.creditPacks.map((pack) => (
                  <div
                    key={pack.id}
                    className="flex flex-col justify-between rounded-xl border border-slate-800 bg-slate-900 p-3"
                  >
                    <div>
                      <div className="text-xs font-bold text-slate-100">
                        {lang === 'es' ? pack.nameEs : pack.nameEn}
                      </div>
                      <div className="mt-0.5 text-lg font-extrabold text-emerald-400">
                        {pack.credits} cr
                      </div>
                      <div className="text-[11px] text-slate-400">
                        {pack.stdModels} Estándar / {pack.hdModels} HD
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() =>
                        onUpdateEntitlements({
                          ...entitlements,
                          aiCredits: entitlements.aiCredits + pack.credits
                        })
                      }
                      className="mt-3 w-full rounded-lg border border-emerald-500/50 bg-emerald-500/15 py-1.5 text-xs font-semibold text-emerald-300 hover:bg-emerald-500/25"
                    >
                      ${pack.priceUsd} USD
                    </button>
                  </div>
                ))}
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
};
