import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Upload,
  Box,
  Layers,
  ChevronLeft,
  ChevronRight,
  CheckCircle2,
  Sun,
  Download,
  Crown,
  FolderOpen,
  Save,
  Trash2,
  Sparkles,
  Globe,
  Compass
} from 'lucide-react';
import { APP_CONFIG } from './config/appConfig';
import { getBlockIdsForPreset } from './data/blocks';
import { getOrCreateBlockAtlas, loadLocalResourcePackZip, type BlockAtlasResult } from './engine/textureAtlas';
import {
  createStarter3DTowerMesh,
  createStarterDemoCanvas,
  parse3DModelFile,
  rasterizeImageToSize
} from './engine/meshLoader';
import { applyBlockReskin, type TriangleMeshPayload } from './engine/voxelProcessor';
import { runImageVoxelJob, runMeshVoxelJob } from './engine/workerClient';
import { Blueprint2DCanvas } from './components/Blueprint2DCanvas';
import { Viewer3D } from './components/Viewer3D';
import { MaterialChecklist } from './components/MaterialChecklist';
import { PaletteConfigurator } from './components/PaletteConfigurator';
import { ExportAndProModal } from './components/ExportAndProModal';
import { generate3DMeshFromSinglePhotoAI, type AiQualityTier } from './services/aiClient';
import {
  deleteProjectFromDb,
  deserializeGridFromStorage,
  getUserEntitlements,
  listProjectsFromDb,
  saveProjectToDb,
  saveUserEntitlements,
  serializeGridForStorage,
  type UserEntitlements
} from './services/storage';
import type {
  BuildMode,
  DitherMode,
  Language,
  MinecraftVersion,
  SavedProject,
  SliceAxis,
  VoxelBuildSettings,
  VoxelGridSerialized,
  WorldOrigin
} from './types/project';

const INITIAL_VERSION: MinecraftVersion = '26.4';

const DEFAULT_SETTINGS: VoxelBuildSettings = {
  mode: 'wall_2d',
  mcVersion: INITIAL_VERSION,
  targetWidth: 48,
  targetHeight: 48,
  targetDepth: 9,
  dither: 'none',
  maxTextureNoise: 2,
  removeBackground: false,
  backgroundTolerance: 8,
  hollow3D: true,
  internalSupportPillars: true,
  spawnProofCarpets: false,
  stainedGlassDoubleLayer: false,
  blockBalancing: false,
  allowedBlockIds: getBlockIdsForPreset('safe_no_gravity_fire', INITIAL_VERSION),
  preset: 'safe_no_gravity_fire'
};

export const App: React.FC = () => {
  const [lang, setLang] = useState<Language>(() =>
    navigator.language?.toLowerCase().startsWith('en') ? 'en' : 'es'
  );
  const [atlas, setAtlas] = useState<BlockAtlasResult>(() => getOrCreateBlockAtlas());
  const [projectName, setProjectName] = useState('Escudo Real Survival');
  const [settings, setSettings] = useState<VoxelBuildSettings>(DEFAULT_SETTINGS);
  const [grid, setGrid] = useState<VoxelGridSerialized | null>(null);
  const [busy, setBusy] = useState(false);
  const [statusNote, setStatusNote] = useState<string | null>(null);

  // Fuente activa en memoria (imagen 2D o malla 3D)
  const sourceImageRef = useRef<HTMLImageElement | HTMLCanvasElement | null>(null);
  const sourceMeshRef = useRef<TriangleMeshPayload | null>(null);
  const lastUploadedPhotoFileRef = useRef<File | null>(null);

  // Controles de navegación estilo LEGO para segunda pantalla
  const [sliceAxis, setSliceAxis] = useState<SliceAxis>('y');
  const [currentSlice, setCurrentSlice] = useState(0);
  const [showAllUpToSlice, setShowAllUpToSlice] = useState(true);
  const [showGhostBelow, setShowGhostBelow] = useState(true);
  const [highlightedBlockId, setHighlightedBlockId] = useState<string | null>(null);
  const [origin, setOrigin] = useState<WorldOrigin>({ x: 0, y: 64, z: 0 });
  const [completedLayers, setCompletedLayers] = useState<number[]>([]);
  const [collectedBlockIds, setCollectedBlockIds] = useState<string[]>([]);

  // WakeLock para mantener pantalla activa mientras construyes junto al juego
  const [wakeLockActive, setWakeLockActive] = useState(false);
  const wakeSentinelRef = useRef<WakeLockSentinel | null>(null);

  // Proyectos guardados en IndexedDB y permisos Pro/Créditos
  const [savedProjects, setSavedProjects] = useState<SavedProject[]>([]);
  const [showSavedDrawer, setShowSavedDrawer] = useState(false);
  const [modalOpen, setModalOpen] = useState(false);
  const [modalTab, setModalTab] = useState<'export' | 'pro'>('export');
  const [entitlements, setEntitlements] = useState<UserEntitlements>({
    isProLifetime: false,
    aiCredits: 2,
    freeRewardedExportsLeft: 1
  });

  useEffect(() => {
    getUserEntitlements().then(setEntitlements);
    listProjectsFromDb().then(setSavedProjects).catch(() => {});
  }, []);

  const updateEntitlementsPersist = (next: UserEntitlements) => {
    setEntitlements(next);
    saveUserEntitlements(next).catch(() => {});
  };

  // Recomputar grilla en el Web Worker cada vez que cambian los parámetros
  const recomputeCurrentSource = useCallback(
    async (nextSettings: VoxelBuildSettings) => {
      setBusy(true);
      try {
        if (nextSettings.mode === 'mesh_3d' && sourceMeshRef.current) {
          const res = await runMeshVoxelJob(sourceMeshRef.current, nextSettings);
          setGrid(res);
          setCurrentSlice((prev) => Math.min(prev, Math.max(0, res.sizeY - 1)));
        } else if (sourceImageRef.current) {
          const raster = await rasterizeImageToSize(
            sourceImageRef.current,
            nextSettings.targetWidth,
            nextSettings.targetHeight
          );
          const res = await runImageVoxelJob(raster, nextSettings);
          setGrid(res);
          const maxIdx =
            sliceAxis === 'y'
              ? res.sizeY - 1
              : sliceAxis === 'z'
              ? res.sizeZ - 1
              : res.sizeX - 1;
          setCurrentSlice((prev) => Math.min(prev, Math.max(0, maxIdx)));
        }
      } catch (err) {
        setStatusNote(err instanceof Error ? err.message : 'Error al procesar modelo');
      } finally {
        setBusy(false);
      }
    },
    [sliceAxis]
  );

  // Cargar plantilla inicial lista para explorar apenas abre la web o la app Android
  useEffect(() => {
    const starterCanvas = createStarterDemoCanvas('crest');
    sourceImageRef.current = starterCanvas;
    recomputeCurrentSource(DEFAULT_SETTINGS);
  }, []);

  const handleUpdateSettings = (next: VoxelBuildSettings) => {
    setSettings(next);
    recomputeCurrentSource(next);
  };

  const handleLoadDemo = (demo: 'crest' | 'cottage' | 'tower3d') => {
    setCompletedLayers([]);
    setHighlightedBlockId(null);

    if (demo === 'tower3d') {
      sourceMeshRef.current = createStarter3DTowerMesh();
      setProjectName(lang === 'es' ? 'Torre de Vigilancia 3D' : '3D Medieval Watchtower');
      setSliceAxis('y');
      const next: VoxelBuildSettings = {
        ...settings,
        mode: 'mesh_3d',
        targetHeight: 34,
        hollow3D: true,
        internalSupportPillars: true
      };
      setSettings(next);
      recomputeCurrentSource(next);
      return;
    }

    sourceImageRef.current = createStarterDemoCanvas(demo);
    setProjectName(
      demo === 'crest'
        ? lang === 'es'
          ? 'Escudo Real (Relieve 2.5D)'
          : 'Royal Crest (2.5D Relief)'
        : lang === 'es'
        ? 'Cabaña Acogedora Mural'
        : 'Cozy Cottage Mural'
    );
    const nextMode: BuildMode = demo === 'crest' ? 'relief_25d' : 'wall_2d';
    setSliceAxis('y');
    const next: VoxelBuildSettings = {
      ...settings,
      mode: nextMode,
      targetWidth: 48,
      targetHeight: 48,
      removeBackground: false
    };
    setSettings(next);
    recomputeCurrentSource(next);
  };

  const handleFileUpload = async (file: File) => {
    const ext = file.name.toLowerCase().split('.').pop() || '';
    const cleanTitle = file.name.replace(/\.[^.]+$/, '').slice(0, 36);
    setProjectName(cleanTitle || 'Mi Proyecto');
    setCompletedLayers([]);
    setHighlightedBlockId(null);

    if (ext === 'obj' || ext === 'glb' || ext === 'gltf') {
      setBusy(true);
      try {
        const mesh = await parse3DModelFile(file);
        sourceMeshRef.current = mesh;
        setSliceAxis('y');
        const next: VoxelBuildSettings = {
          ...settings,
          mode: 'mesh_3d',
          targetHeight: Math.min(384, Math.max(16, settings.targetHeight))
        };
        setSettings(next);
        await recomputeCurrentSource(next);
      } catch (err) {
        setStatusNote(err instanceof Error ? err.message : 'No se pudo leer el modelo 3D');
      } finally {
        setBusy(false);
      }
      return;
    }

    // Archivo de imagen (PNG, JPG, WebP)
    lastUploadedPhotoFileRef.current = file;
    const url = URL.createObjectURL(file);
    const img = new Image();
    img.onload = () => {
      URL.revokeObjectURL(url);
      sourceImageRef.current = img;
      // Ajustar proporción automática respetando el ancho elegido y tope de 384 de altura
      const aspect = img.height / Math.max(1, img.width);
      const nextH = Math.max(8, Math.min(384, Math.round(settings.targetWidth * aspect)));
      const nextMode: BuildMode = settings.mode === 'mesh_3d' ? 'wall_2d' : settings.mode;
      const next: VoxelBuildSettings = {
        ...settings,
        mode: nextMode,
        targetHeight: nextH
      };
      setSettings(next);
      recomputeCurrentSource(next);
    };
    img.src = url;
  };

  // Fase 2: Reconstrucción de una sola foto en escultura 3D con IA (TRELLIS 1 cr / Tripo HD 10 cr)
  const handleRunPhase2Ai = async (tier: AiQualityTier) => {
    const cost = tier === 'standard_trellis' ? 1 : 10;
    if (entitlements.aiCredits < cost) {
      setModalTab('pro');
      setModalOpen(true);
      return;
    }
    if (!lastUploadedPhotoFileRef.current) {
      setStatusNote(
        lang === 'es'
          ? 'Primero sube una foto PNG/JPG para reconstruirla en 3D.'
          : 'Upload a PNG/JPG photo first to reconstruct in 3D.'
      );
      return;
    }

    setBusy(true);
    try {
      const mesh = await generate3DMeshFromSinglePhotoAI(lastUploadedPhotoFileRef.current, tier);
      sourceMeshRef.current = mesh;
      updateEntitlementsPersist({
        ...entitlements,
        aiCredits: entitlements.aiCredits - cost
      });
      const next: VoxelBuildSettings = { ...settings, mode: 'mesh_3d' };
      setSettings(next);
      await recomputeCurrentSource(next);
    } catch (err) {
      if (err instanceof Error && err.message === 'NO_WORKER_CONFIGURED') {
        // Si aún está en Fase 1 local (costo $0 sin Cloudflare Worker desplegado), convierte la foto en Escultura Volumétrica 2.5D sin cobrar créditos
        const next: VoxelBuildSettings = {
          ...settings,
          mode: 'relief_25d',
          removeBackground: true,
          targetDepth: 11
        };
        setSettings(next);
        await recomputeCurrentSource(next);
        setStatusNote(
          lang === 'es'
            ? 'Modo Escultura 2.5D Local activado (costo $0, no se descontaron créditos). Conecta VITE_AI_WORKER_URL en Fase 2 para fal-ai/trellis.'
            : 'Local 2.5D Volumetric Sculpture activated ($0 cost, 0 credits used). Set VITE_AI_WORKER_URL in Phase 2 for fal-ai/trellis.'
        );
      } else {
        setStatusNote(err instanceof Error ? err.message : 'Error en API IA 3D');
      }
    } finally {
      setBusy(false);
    }
  };

  // Pantalla siempre encendida (WakeLock API)
  const toggleWakeLock = async () => {
    if (wakeLockActive) {
      await wakeSentinelRef.current?.release().catch(() => {});
      wakeSentinelRef.current = null;
      setWakeLockActive(false);
      return;
    }
    try {
      if ('wakeLock' in navigator) {
        wakeSentinelRef.current = await navigator.wakeLock.request('screen');
        setWakeLockActive(true);
      }
    } catch {
      setStatusNote(
        lang === 'es'
          ? 'Tu navegador bloqueó WakeLock en esta pestaña.'
          : 'WakeLock not permitted in this browser context.'
      );
    }
  };

  const handleSaveProjectOffline = async () => {
    if (!grid) return;
    if (!entitlements.isProLifetime && savedProjects.length >= 3) {
      setModalTab('pro');
      setModalOpen(true);
      return;
    }
    const item: SavedProject = {
      id: `proj_${Date.now()}`,
      name: projectName,
      updatedAt: Date.now(),
      settings,
      origin,
      completedLayers,
      collectedBlockIds,
      grid: serializeGridForStorage(grid)
    };
    await saveProjectToDb(item);
    const updated = await listProjectsFromDb();
    setSavedProjects(updated);
    setStatusNote(
      lang === 'es' ? 'Proyecto guardado sin conexión en tu dispositivo.' : 'Project saved offline.'
    );
  };

  const handleLoadSavedProject = (p: SavedProject) => {
    setProjectName(p.name);
    setSettings(p.settings);
    setOrigin(p.origin);
    setCompletedLayers(p.completedLayers);
    setCollectedBlockIds(p.collectedBlockIds);
    const restored = deserializeGridFromStorage(p.grid);
    setGrid(restored);
    setCurrentSlice(0);
    setShowSavedDrawer(false);
  };

  const maxSlice = useMemo(() => {
    if (!grid) return 0;
    return sliceAxis === 'y'
      ? grid.sizeY - 1
      : sliceAxis === 'z'
      ? grid.sizeZ - 1
      : grid.sizeX - 1;
  }, [grid, sliceAxis]);

  const isCurrentLayerDone = completedLayers.includes(currentSlice);

  return (
    <div className="min-h-screen flex flex-col bg-[#090d16] text-slate-100">
      {/* BARRA SUPERIOR RESPONSIVA (Vertical y Horizontal en teléfonos, tablets y PC) */}
      <header className="sticky top-0 z-30 border-b border-slate-800/90 bg-[#090d16]/95 backdrop-blur">
        <div className="mx-auto flex max-w-[1560px] flex-wrap items-center justify-between gap-2 px-4 py-2.5">
          <div className="flex items-center gap-2.5">
            <img src="./icon.svg" alt="VoxelPlan" className="h-9 w-9 rounded-xl shadow" />
            <div>
              <div className="flex items-center gap-2">
                <h1 className="text-base font-extrabold tracking-tight text-white">
                  {APP_CONFIG.appName}
                </h1>
                <span className="rounded bg-emerald-500/15 px-1.5 py-0.5 text-[10px] font-bold text-emerald-300">
                  MC {settings.mcVersion} • 384Y
                </span>
              </div>
              <p className="hidden text-[11px] text-slate-400 sm:block">
                {lang === 'es' ? APP_CONFIG.appSubtitleEs : APP_CONFIG.appSubtitleEn}
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-1.5">
            <button
              type="button"
              onClick={toggleWakeLock}
              className={`inline-flex items-center gap-1 rounded-lg border px-2.5 py-1.5 text-xs font-medium transition ${
                wakeLockActive
                  ? 'border-amber-400/60 bg-amber-400/15 text-amber-200'
                  : 'border-slate-800 bg-slate-900 text-slate-300 hover:border-slate-700'
              }`}
              title="Keep Screen Awake"
            >
              <Sun className="h-3.5 w-3.5" />
              <span className="hidden md:inline">
                {wakeLockActive
                  ? lang === 'es'
                    ? 'Pantalla Activa'
                    : 'Screen Awake'
                  : lang === 'es'
                  ? 'No apagar pantalla'
                  : 'Keep Awake'}
              </span>
            </button>

            <button
              type="button"
              onClick={() => setShowSavedDrawer((v) => !v)}
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-800 bg-slate-900 px-2.5 py-1.5 text-xs font-medium text-slate-200 hover:border-slate-700"
            >
              <FolderOpen className="h-3.5 w-3.5 text-sky-400" />
              <span>
                {lang === 'es' ? 'Mis Planos' : 'Saved'} ({savedProjects.length})
              </span>
            </button>

            <button
              type="button"
              onClick={handleSaveProjectOffline}
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-800 bg-slate-900 px-2.5 py-1.5 text-xs font-medium text-slate-200 hover:border-emerald-500/50"
            >
              <Save className="h-3.5 w-3.5 text-emerald-400" />
              <span className="hidden sm:inline">{lang === 'es' ? 'Guardar' : 'Save'}</span>
            </button>

            <button
              type="button"
              onClick={() => {
                setModalTab('export');
                setModalOpen(true);
              }}
              className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-500 px-3 py-1.5 text-xs font-bold text-slate-950 hover:bg-emerald-400"
            >
              <Download className="h-3.5 w-3.5" />
              <span>{lang === 'es' ? 'Exportar' : 'Export'}</span>
            </button>

            <button
              type="button"
              onClick={() => {
                setModalTab('pro');
                setModalOpen(true);
              }}
              className="inline-flex items-center gap-1 rounded-lg border border-amber-400/40 bg-amber-400/15 px-2.5 py-1.5 text-xs font-bold text-amber-300 hover:bg-amber-400/25"
            >
              <Crown className="h-3.5 w-3.5" />
              <span>{entitlements.isProLifetime ? 'PRO' : 'Pro / IA'}</span>
            </button>

            <button
              type="button"
              onClick={() => setLang((l) => (l === 'es' ? 'en' : 'es'))}
              className="inline-flex items-center gap-1 rounded-lg border border-slate-800 bg-slate-900 px-2 py-1.5 text-xs font-semibold text-slate-300 hover:text-white"
            >
              <Globe className="h-3.5 w-3.5" />
              {lang.toUpperCase()}
            </button>
          </div>
        </div>
      </header>

      {/* Notificación breve de estado */}
      {statusNote && (
        <div className="mx-auto mt-2 flex max-w-[1560px] items-center justify-between gap-3 rounded-lg border border-sky-500/30 bg-sky-950/40 px-4 py-2 text-xs text-sky-200">
          <span>{statusNote}</span>
          <button type="button" onClick={() => setStatusNote(null)} className="text-sky-300">
            ✕
          </button>
        </div>
      )}

      {/* Cajón desplegable de proyectos guardados offline en IndexedDB */}
      {showSavedDrawer && (
        <div className="mx-auto mt-3 w-full max-w-[1560px] px-4">
          <div className="rounded-xl border border-slate-800 bg-slate-900 p-4">
            <h3 className="text-xs font-bold uppercase tracking-wider text-slate-400">
              {lang === 'es'
                ? 'Proyectos Guardados Offline (IndexedDB)'
                : 'Offline Saved Projects (IndexedDB)'}
            </h3>
            {savedProjects.length === 0 ? (
              <p className="mt-2 text-xs text-slate-400">
                {lang === 'es'
                  ? 'Aún no has guardado proyectos. Usa el botón «Guardar» arriba para conservar tu progreso de capas.'
                  : 'No saved builds yet. Click "Save" above to store your layer progress offline.'}
              </p>
            ) : (
              <div className="mt-2 grid grid-cols-1 gap-2 sm:grid-cols-3">
                {savedProjects.map((p) => (
                  <div
                    key={p.id}
                    className="flex items-center justify-between rounded-lg border border-slate-800 bg-slate-950 p-2.5 text-xs"
                  >
                    <button
                      type="button"
                      onClick={() => handleLoadSavedProject(p)}
                      className="min-w-0 flex-1 text-left"
                    >
                      <div className="truncate font-bold text-slate-100">{p.name}</div>
                      <div className="text-[11px] text-slate-400">
                        {p.grid.sizeX}×{p.grid.sizeY}×{p.grid.sizeZ} • {p.completedLayers.length}{' '}
                        {lang === 'es' ? 'capas listas' : 'layers done'}
                      </div>
                    </button>
                    <button
                      type="button"
                      onClick={async () => {
                        await deleteProjectFromDb(p.id);
                        setSavedProjects(await listProjectsFromDb());
                      }}
                      className="p-1.5 text-slate-500 hover:text-rose-400"
                    >
                      <Trash2 className="h-4 w-4" />
                    </button>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}

      {/* DISEÑO PRINCIPAL ADAPTATIVO (Columna izquierda controles + Área derecha Visor Dual LEGO + Checklist) */}
      <main className="mx-auto grid w-full max-w-[1560px] flex-1 grid-cols-1 gap-4 p-4 lg:grid-cols-12">
        {/* PANEL IZQUIERDO: Carga de Imagen/Modelo 3D, Tamaño, Versión y Paleta Survival */}
        <section className="space-y-4 lg:col-span-4">
          <div className="rounded-xl border border-slate-800 bg-slate-900/60 p-4 space-y-3">
            <div className="flex items-center justify-between gap-2">
              <input
                type="text"
                value={projectName}
                onChange={(e) => setProjectName(e.target.value)}
                className="w-full rounded-lg border border-slate-800 bg-slate-950 px-3 py-1.5 text-sm font-bold text-white focus:border-emerald-500 focus:outline-none"
                placeholder={lang === 'es' ? 'Nombre de tu construcción' : 'Build title'}
              />
            </div>

            {/* Botón principal de carga de imagen o archivo .obj / .glb */}
            <label className="flex cursor-pointer flex-col items-center justify-center rounded-xl border-2 border-dashed border-emerald-500/40 bg-emerald-950/15 p-4 text-center transition hover:border-emerald-400 hover:bg-emerald-950/25">
              <Upload className="h-6 w-6 text-emerald-400" />
              <span className="mt-1.5 text-xs font-bold text-slate-100">
                {lang === 'es'
                  ? 'Subir Imagen (PNG/JPG) o Modelo 3D (.obj / .glb)'
                  : 'Upload Image (PNG/JPG) or 3D Model (.obj / .glb)'}
              </span>
              <span className="mt-0.5 text-[11px] text-slate-400">
                {lang === 'es'
                  ? 'Procesamiento instantáneo 100% privado en tu dispositivo'
                  : '100% local private processing inside Web Worker'}
              </span>
              <input
                type="file"
                accept="image/*,.obj,.glb,.gltf"
                className="hidden"
                onChange={(e) => {
                  const f = e.target.files?.[0];
                  if (f) handleFileUpload(f);
                }}
              />
            </label>

            {/* Ejemplos de 1 toque */}
            <div className="flex flex-wrap items-center gap-1.5 text-[11px]">
              <span className="text-slate-400">{lang === 'es' ? 'Ejemplos:' : 'Demos:'}</span>
              <button
                type="button"
                onClick={() => handleLoadDemo('crest')}
                className="rounded-md border border-slate-700 bg-slate-800 px-2 py-0.5 text-slate-200 hover:border-emerald-500/50"
              >
                {lang === 'es' ? 'Escudo 2.5D' : '2.5D Crest'}
              </button>
              <button
                type="button"
                onClick={() => handleLoadDemo('cottage')}
                className="rounded-md border border-slate-700 bg-slate-800 px-2 py-0.5 text-slate-200 hover:border-emerald-500/50"
              >
                {lang === 'es' ? 'Mural Cabaña' : 'Cottage Wall'}
              </button>
              <button
                type="button"
                onClick={() => handleLoadDemo('tower3d')}
                className="rounded-md border border-sky-500/40 bg-sky-500/15 px-2 py-0.5 text-sky-200 hover:bg-sky-500/25"
              >
                {lang === 'es' ? 'Torre 3D (Hollow)' : '3D Tower (Hollow)'}
              </button>
            </div>

            {/* Selector de Modo de Construcción */}
            <div className="grid grid-cols-2 gap-1.5 pt-1">
              {(
                [
                  { id: 'wall_2d', es: 'Mural Vertical 2D', en: '2D Wall Mural' },
                  { id: 'floor_2d', es: 'Suelo / Map Art', en: 'Floor / Map Art' },
                  { id: 'relief_25d', es: 'Escultura 2.5D', en: '2.5D Relief Statue' },
                  { id: 'mesh_3d', es: 'Modelo 3D Real', en: 'True 3D Mesh' }
                ] as const
              ).map((m) => (
                <button
                  key={m.id}
                  type="button"
                  onClick={() => {
                    if (m.id === 'mesh_3d' && !sourceMeshRef.current) {
                      sourceMeshRef.current = createStarter3DTowerMesh();
                    }
                    const nextAxis: SliceAxis = m.id === 'wall_2d' ? 'y' : 'y';
                    setSliceAxis(nextAxis);
                    handleUpdateSettings({ ...settings, mode: m.id });
                  }}
                  className={`rounded-lg border px-2.5 py-2 text-xs font-semibold transition ${
                    settings.mode === m.id
                      ? 'border-emerald-500 bg-emerald-500/20 text-emerald-200'
                      : 'border-slate-800 bg-slate-950/70 text-slate-300 hover:border-slate-700'
                  }`}
                >
                  {lang === 'es' ? m.es : m.en}
                </button>
              ))}
            </div>

            {/* Botón Fase 2: Foto única a Escultura 3D con IA */}
            {lastUploadedPhotoFileRef.current && (
              <div className="rounded-xl border border-sky-500/30 bg-sky-950/25 p-2.5 text-xs">
                <div className="flex items-center gap-1.5 font-semibold text-sky-300">
                  <Sparkles className="h-4 w-4" />
                  {lang === 'es'
                    ? 'Convertir esta foto en Escultura 3D Volumétrica'
                    : 'Convert Photo to 3D Sculpture'}
                </div>
                <div className="mt-2 flex gap-2">
                  <button
                    type="button"
                    onClick={() => handleRunPhase2Ai('standard_trellis')}
                    className="flex-1 rounded-lg bg-sky-500 px-2.5 py-1.5 font-bold text-slate-950 hover:bg-sky-400"
                  >
                    {lang === 'es' ? 'Estándar (1 cr)' : 'Standard (1 cr)'}
                  </button>
                  <button
                    type="button"
                    onClick={() => handleRunPhase2Ai('hd_tripo')}
                    className="flex-1 rounded-lg border border-sky-400/50 bg-slate-900 px-2.5 py-1.5 font-semibold text-sky-200 hover:bg-slate-800"
                  >
                    HD Pro (10 cr)
                  </button>
                </div>
              </div>
            )}

            {/* Controles de Tamaño exacto y Versión Minecraft 2026 */}
            <div className="space-y-2.5 pt-1 text-xs">
              <div className="flex items-center justify-between gap-2">
                <label className="text-slate-300">
                  {lang === 'es' ? 'Versión de Minecraft:' : 'Minecraft Version:'}
                </label>
                <select
                  value={settings.mcVersion}
                  onChange={(e) => {
                    const ver = e.target.value as MinecraftVersion;
                    handleUpdateSettings({
                      ...settings,
                      mcVersion: ver,
                      allowedBlockIds:
                        settings.preset === 'custom'
                          ? settings.allowedBlockIds
                          : getBlockIdsForPreset(settings.preset, ver)
                    });
                  }}
                  className="rounded-lg border border-slate-700 bg-slate-950 px-2.5 py-1 text-xs font-semibold text-emerald-300"
                >
                  <option value="26.4">26.4 (Deep Freeze — Nov 2026)</option>
                  <option value="26.3">26.3 (Wilderness Bound)</option>
                  <option value="26.2">26.2 (Chaos Cubed)</option>
                  <option value="26.1">26.1 (Tiny Takeover)</option>
                  <option value="1.21">1.21 (Tricky Trials / Pale Garden)</option>
                  <option value="1.20">1.20 (Trails & Tales)</option>
                </select>
              </div>

              {settings.mode !== 'mesh_3d' && (
                <div>
                  <div className="flex justify-between text-slate-300">
                    <span>{lang === 'es' ? 'Ancho (X):' : 'Width (X):'}</span>
                    <span className="font-mono font-bold text-emerald-300">
                      {settings.targetWidth} blq
                    </span>
                  </div>
                  <input
                    type="range"
                    min={8}
                    max={256}
                    step={2}
                    value={settings.targetWidth}
                    onChange={(e) =>
                      handleUpdateSettings({ ...settings, targetWidth: Number(e.target.value) })
                    }
                    className="w-full accent-emerald-500"
                  />
                </div>
              )}

              <div>
                <div className="flex justify-between text-slate-300">
                  <span>
                    {settings.mode === 'floor_2d'
                      ? lang === 'es'
                        ? 'Largo en suelo (Z):'
                        : 'Floor Length (Z):'
                      : lang === 'es'
                      ? 'Altura deseada (máx 384):'
                      : 'Target Height (max 384):'}
                  </span>
                  <span className="font-mono font-bold text-emerald-300">
                    {settings.targetHeight} blq
                  </span>
                </div>
                <input
                  type="range"
                  min={8}
                  max={settings.mode === 'floor_2d' ? 256 : 384}
                  step={2}
                  value={settings.targetHeight}
                  onChange={(e) =>
                    handleUpdateSettings({ ...settings, targetHeight: Number(e.target.value) })
                  }
                  className="w-full accent-emerald-500"
                />
              </div>

              {settings.mode === 'floor_2d' && (
                <button
                  type="button"
                  onClick={() =>
                    handleUpdateSettings({ ...settings, targetWidth: 128, targetHeight: 128 })
                  }
                  className="w-full rounded-lg border border-sky-500/40 bg-sky-500/10 py-1.5 text-xs font-semibold text-sky-300 hover:bg-sky-500/20"
                >
                  {lang === 'es'
                    ? 'Ajustar a Mapa Oficial 128×128 (Map Art)'
                    : 'Snap to Official 128×128 Map Art'}
                </button>
              )}

              {settings.mode === 'relief_25d' && (
                <div>
                  <div className="flex justify-between text-slate-300">
                    <span>{lang === 'es' ? 'Grosor de Escultura (Z):' : 'Sculpture Depth (Z):'}</span>
                    <span className="font-mono font-bold text-emerald-300">
                      {settings.targetDepth} blq
                    </span>
                  </div>
                  <input
                    type="range"
                    min={3}
                    max={25}
                    step={2}
                    value={settings.targetDepth}
                    onChange={(e) =>
                      handleUpdateSettings({ ...settings, targetDepth: Number(e.target.value) })
                    }
                    className="w-full accent-emerald-500"
                  />
                </div>
              )}

              {/* Dithering y recorte de fondo para imágenes */}
              {settings.mode !== 'mesh_3d' && (
                <div className="grid grid-cols-2 gap-2 pt-1">
                  <div>
                    <label className="block text-[11px] text-slate-400">
                      {lang === 'es' ? 'Difuminado (Dithering)' : 'Dithering'}
                    </label>
                    <select
                      value={settings.dither}
                      onChange={(e) =>
                        handleUpdateSettings({
                          ...settings,
                          dither: e.target.value as DitherMode
                        })
                      }
                      className="mt-1 w-full rounded-lg border border-slate-700 bg-slate-950 px-2 py-1.5 text-xs text-slate-200"
                    >
                      <option value="none">
                        {lang === 'es' ? 'Desactivado (Logos/Anime)' : 'Off (Logos/Anime)'}
                      </option>
                      <option value="floyd-steinberg">Floyd-Steinberg (Fotos)</option>
                      <option value="atkinson">Atkinson (Suave)</option>
                    </select>
                  </div>

                  <div>
                    <label className="block text-[11px] text-slate-400">
                      {lang === 'es' ? 'Ruido máx. de textura' : 'Max texture noise'}
                    </label>
                    <select
                      value={settings.maxTextureNoise}
                      onChange={(e) =>
                        handleUpdateSettings({
                          ...settings,
                          maxTextureNoise: Number(e.target.value) as 1 | 2 | 3
                        })
                      }
                      className="mt-1 w-full rounded-lg border border-slate-700 bg-slate-950 px-2 py-1.5 text-xs text-slate-200"
                    >
                      <option value={1}>{lang === 'es' ? 'Solo bloques lisos' : 'Smooth only'}</option>
                      <option value={2}>{lang === 'es' ? 'Equilibrado' : 'Balanced'}</option>
                      <option value={3}>{lang === 'es' ? 'Todos (incl. adoquín)' : 'All textures'}</option>
                    </select>
                  </div>

                  <label className="col-span-2 flex items-center justify-between rounded-lg border border-slate-800 bg-slate-950/60 px-2.5 py-1.5">
                    <span className="text-slate-300">
                      {lang === 'es' ? 'Recortar color de fondo automático' : 'Auto-remove background'}
                    </span>
                    <input
                      type="checkbox"
                      checked={settings.removeBackground}
                      onChange={(e) =>
                        handleUpdateSettings({
                          ...settings,
                          removeBackground: e.target.checked
                        })
                      }
                      className="h-4 w-4 accent-emerald-500"
                    />
                  </label>
                </div>
              )}

              {/* Opciones de Vaciado Inteligente (Hollowing) y Pilares para 3D / 2.5D */}
              {(settings.mode === 'mesh_3d' || settings.mode === 'relief_25d') && (
                <div className="space-y-1.5 rounded-lg border border-sky-500/25 bg-sky-950/15 p-2.5">
                  <label className="flex items-center justify-between">
                    <span className="text-slate-200">
                      {lang === 'es'
                        ? 'Vaciar interior oculto (Hollowing Survival)'
                        : 'Transparency-aware Hollowing'}
                    </span>
                    <input
                      type="checkbox"
                      checked={settings.hollow3D}
                      onChange={(e) =>
                        handleUpdateSettings({ ...settings, hollow3D: e.target.checked })
                      }
                      className="h-4 w-4 accent-emerald-500"
                    />
                  </label>
                  {settings.hollow3D && (
                    <label className="flex items-center justify-between text-slate-300">
                      <span>
                        {lang === 'es'
                          ? 'Añadir pilares internos de adoquín contra techos flotantes'
                          : 'Add cheap internal support pillars'}
                      </span>
                      <input
                        type="checkbox"
                        checked={settings.internalSupportPillars}
                        onChange={(e) =>
                          handleUpdateSettings({
                            ...settings,
                            internalSupportPillars: e.target.checked
                          })
                        }
                        className="h-4 w-4 accent-emerald-500"
                      />
                    </label>
                  )}
                </div>
              )}
            </div>
          </div>

          {/* Configurador de Materiales Disponibles en Survival */}
          <PaletteConfigurator
            settings={settings}
            onChangeSettings={handleUpdateSettings}
            atlas={atlas}
            isPro={entitlements.isProLifetime}
            onUploadResourcePack={async (file) => {
              const res = await loadLocalResourcePackZip(file);
              setAtlas(res.atlas);
              setStatusNote(
                lang === 'es'
                  ? `¡Paquete cargado localmente! ${res.matchedCount} texturas aplicadas en tu dispositivo.`
                  : `Local pack loaded! ${res.matchedCount} block textures applied.`
              );
            }}
            onOpenProModal={() => {
              setModalTab('pro');
              setModalOpen(true);
            }}
            lang={lang}
          />
        </section>

        {/* ÁREA DERECHA: Controlador de Capas Estilo LEGO + Visor Dual (2D + 3D) + Lista de Compras */}
        <section className="space-y-4 lg:col-span-8">
          {grid && (
            <>
              {/* Barra maestra de navegación Capa por Capa + Coordenadas de Origen */}
              <div className="rounded-xl border border-slate-800 bg-slate-900/75 p-3.5 space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <Box className="h-5 w-5 text-emerald-400" />
                    <div>
                      <span className="text-sm font-extrabold text-white">
                        {lang === 'es' ? 'Guía Capa por Capa' : 'Layer-by-Layer Guide'} —{' '}
                        <span className="text-emerald-400">
                          {sliceAxis.toUpperCase()} = {currentSlice + 1} / {maxSlice + 1}
                        </span>
                      </span>
                      <span className="ml-2 text-xs text-slate-400">
                        ({grid.sizeX}×{grid.sizeY}×{grid.sizeZ} • {grid.nonAirCount.toLocaleString()}{' '}
                        {lang === 'es' ? 'bloques' : 'blocks'}
                        {busy ? ' • Calculando...' : ` • ${grid.computeMs} ms`})
                      </span>
                    </div>
                  </div>

                  {/* Selector de eje de corte + Ayudas visuales */}
                  <div className="flex flex-wrap items-center gap-1.5 text-xs">
                    {(['y', 'z', 'x'] as SliceAxis[]).map((ax) => (
                      <button
                        key={ax}
                        type="button"
                        onClick={() => {
                          setSliceAxis(ax);
                          setCurrentSlice(0);
                        }}
                        className={`rounded-md border px-2 py-1 font-mono font-semibold ${
                          sliceAxis === ax
                            ? 'border-emerald-500 bg-emerald-500/20 text-emerald-300'
                            : 'border-slate-700 bg-slate-800 text-slate-300'
                        }`}
                      >
                        {ax === 'y'
                          ? lang === 'es'
                            ? 'Pisos Y'
                            : 'Layer Y'
                          : ax === 'z'
                          ? 'Corte Z'
                          : 'Corte X'}
                      </button>
                    ))}

                    <button
                      type="button"
                      onClick={() => setShowGhostBelow((v) => !v)}
                      className={`rounded-md border px-2.5 py-1 ${
                        showGhostBelow
                          ? 'border-sky-500/50 bg-sky-500/15 text-sky-300'
                          : 'border-slate-700 bg-slate-800 text-slate-400'
                      }`}
                    >
                      {lang === 'es' ? 'Fantasma Y-1 (30%)' : 'Ghost Y-1 (30%)'}
                    </button>

                    <button
                      type="button"
                      onClick={() => setShowAllUpToSlice((v) => !v)}
                      className={`rounded-md border px-2.5 py-1 ${
                        showAllUpToSlice
                          ? 'border-emerald-500/50 bg-emerald-500/15 text-emerald-300'
                          : 'border-slate-700 bg-slate-800 text-slate-400'
                      }`}
                    >
                      {showAllUpToSlice
                        ? lang === 'es'
                          ? '3D Acumulado'
                          : '3D Cumulative'
                        : lang === 'es'
                        ? 'Solo 1 Capa 3D'
                        : 'Single 3D Slice'}
                    </button>
                  </div>
                </div>

                {/* Deslizador táctil grande para avanzar/retroceder capas cómodamente mientras juegas */}
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    disabled={currentSlice <= 0}
                    onClick={() => setCurrentSlice((s) => Math.max(0, s - 1))}
                    className="rounded-xl border border-slate-700 bg-slate-800 p-2 text-slate-100 hover:border-emerald-500 disabled:opacity-40"
                  >
                    <ChevronLeft className="h-5 w-5" />
                  </button>

                  <input
                    type="range"
                    min={0}
                    max={Math.max(0, maxSlice)}
                    value={currentSlice}
                    onChange={(e) => setCurrentSlice(Number(e.target.value))}
                    className="h-2 flex-1 cursor-pointer accent-emerald-400"
                  />

                  <button
                    type="button"
                    disabled={currentSlice >= maxSlice}
                    onClick={() => setCurrentSlice((s) => Math.min(maxSlice, s + 1))}
                    className="rounded-xl border border-slate-700 bg-slate-800 p-2 text-slate-100 hover:border-emerald-500 disabled:opacity-40"
                  >
                    <ChevronRight className="h-5 w-5" />
                  </button>

                  <button
                    type="button"
                    onClick={() =>
                      setCompletedLayers((prev) =>
                        prev.includes(currentSlice)
                          ? prev.filter((l) => l !== currentSlice)
                          : [...prev, currentSlice]
                      )
                    }
                    className={`inline-flex items-center gap-1.5 rounded-xl border px-3 py-2 text-xs font-bold transition ${
                      isCurrentLayerDone
                        ? 'border-emerald-400 bg-emerald-500 text-slate-950'
                        : 'border-slate-700 bg-slate-800 text-slate-200 hover:border-emerald-500/60'
                    }`}
                  >
                    <CheckCircle2 className="h-4 w-4" />
                    <span className="hidden sm:inline">
                      {isCurrentLayerDone
                        ? lang === 'es'
                          ? 'Capa Terminada'
                          : 'Layer Done'
                        : lang === 'es'
                        ? 'Marcar Lista'
                        : 'Mark Done'}
                    </span>
                  </button>
                </div>

                {/* Coordenadas reales de esquina inicial en el mundo de Minecraft */}
                <div className="flex flex-wrap items-center justify-between gap-2 border-t border-slate-800/80 pt-2 text-xs">
                  <span className="inline-flex items-center gap-1.5 text-slate-400">
                    <Compass className="h-3.5 w-3.5 text-sky-400" />
                    {lang === 'es'
                      ? 'Tu coordenada de inicio en Minecraft (esquina NO):'
                      : 'Your starting corner coordinate in Minecraft:'}
                  </span>
                  <div className="flex items-center gap-2">
                    {(['x', 'y', 'z'] as const).map((coordKey) => (
                      <label key={coordKey} className="inline-flex items-center gap-1">
                        <span className="font-mono uppercase text-slate-400">{coordKey}:</span>
                        <input
                          type="number"
                          min={coordKey === 'y' ? -64 : -30000000}
                          max={coordKey === 'y' ? 320 : 30000000}
                          value={origin[coordKey]}
                          onChange={(e) =>
                            setOrigin({ ...origin, [coordKey]: Number(e.target.value) || 0 })
                          }
                          className="w-20 rounded border border-slate-700 bg-slate-950 px-2 py-0.5 font-mono text-xs text-slate-100"
                        />
                      </label>
                    ))}
                  </div>
                </div>
              </div>

              {/* VISOR DUAL SINCRONIZADO: Cuadrícula 2D rápida + Modelo 3D rotable */}
              <div className="grid min-h-[430px] grid-cols-1 gap-4 xl:grid-cols-2">
                <Blueprint2DCanvas
                  grid={grid}
                  atlas={atlas}
                  sliceAxis={sliceAxis}
                  currentSlice={currentSlice}
                  showGhostBelow={showGhostBelow}
                  highlightedBlockId={highlightedBlockId}
                  origin={origin}
                  lang={lang}
                />
                <Viewer3D
                  grid={grid}
                  atlas={atlas}
                  sliceAxis={sliceAxis}
                  currentSlice={currentSlice}
                  showAllUpToSlice={showAllUpToSlice}
                  highlightedBlockId={highlightedBlockId}
                  lang={lang}
                />
              </div>

              {/* LISTA DE COMPRAS SURVIVAL (Bloques, Stacks de 64, Cajas de Shulker, Sustituciones y Reskin) */}
              <MaterialChecklist
                grid={grid}
                atlas={atlas}
                sliceAxis={sliceAxis}
                currentSlice={currentSlice}
                highlightedBlockId={highlightedBlockId}
                onSelectHighlight={setHighlightedBlockId}
                collectedBlockIds={collectedBlockIds}
                onToggleCollected={(blockId) =>
                  setCollectedBlockIds((prev) =>
                    prev.includes(blockId)
                      ? prev.filter((id) => id !== blockId)
                      : [...prev, blockId]
                  )
                }
                onApplyReskin={(fromId, toId) => setGrid((g) => (g ? applyBlockReskin(g, fromId, toId) : g))}
                lang={lang}
              />
            </>
          )}
        </section>
      </main>

      {/* PIE DE PÁGINA LEGAL OBLIGATORIO (Mojang Usage Guidelines + Google Play Policy) */}
      <footer className="mt-8 border-t border-slate-800/80 bg-slate-950 px-4 py-5 text-center text-[11px] text-slate-400">
        <div className="mx-auto max-w-4xl space-y-1.5">
          <p className="font-semibold text-slate-300">
            {lang === 'es' ? APP_CONFIG.mojangDisclaimerEs : APP_CONFIG.mojangDisclaimerEn}
          </p>
          <p>
            {APP_CONFIG.appName} v{APP_CONFIG.version} • {APP_CONFIG.developerName} •{' '}
            <a href={`mailto:${APP_CONFIG.supportEmail}`} className="text-sky-400 hover:underline">
              {APP_CONFIG.supportEmail}
            </a>{' '}
            •{' '}
            <a
              href={APP_CONFIG.privacyPolicyUrl}
              target="_blank"
              rel="noreferrer"
              className="text-emerald-400 hover:underline"
            >
              {lang === 'es' ? 'Política de Privacidad' : 'Privacy Policy'}
            </a>
          </p>
        </div>
      </footer>

      {grid && (
        <ExportAndProModal
          open={modalOpen}
          initialTab={modalTab}
          onClose={() => setModalOpen(false)}
          grid={grid}
          currentLayerY={sliceAxis === 'y' ? currentSlice : 0}
          projectName={projectName}
          mcVersion={settings.mcVersion}
          entitlements={entitlements}
          onUpdateEntitlements={updateEntitlementsPersist}
          lang={lang}
        />
      )}
    </div>
  );
};
