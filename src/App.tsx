import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Upload,
  Box,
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
  Compass,
  Wand2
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
import { Viewer3D, type Render3DCutMode } from './components/Viewer3D';
import { MaterialChecklist } from './components/MaterialChecklist';
import { PaletteConfigurator } from './components/PaletteConfigurator';
import { ExportAndProModal } from './components/ExportAndProModal';
import { estimateDepthMapInBrowser } from './services/browserDepthAi';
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

// Por defecto convierte cualquier imagen 2D directamente en una Escultura 3D Volumétrica real
const DEFAULT_SETTINGS: VoxelBuildSettings = {
  mode: 'statue_3d',
  mcVersion: INITIAL_VERSION,
  targetWidth: 48,
  targetHeight: 48,
  targetDepth: 26,
  dither: 'none',
  maxTextureNoise: 2,
  removeBackground: true,
  backgroundTolerance: 14,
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
  const [projectName, setProjectName] = useState('Escudo Real 3D');
  const [settings, setSettings] = useState<VoxelBuildSettings>(DEFAULT_SETTINGS);
  const [grid, setGrid] = useState<VoxelGridSerialized | null>(null);
  const [busy, setBusy] = useState(false);
  const [aiDepthBusy, setAiDepthBusy] = useState<string | null>(null);
  const [hasActiveAiDepth, setHasActiveAiDepth] = useState(false);
  const [statusNote, setStatusNote] = useState<string | null>(null);

  const sourceImageRef = useRef<HTMLImageElement | HTMLCanvasElement | null>(null);
  const cachedRawDepthCanvasRef = useRef<{
    width: number;
    height: number;
    depth: Uint8Array;
  } | null>(null);
  const sourceMeshRef = useRef<TriangleMeshPayload | null>(null);
  const lastUploadedPhotoFileRef = useRef<File | null>(null);

  // Controles de navegación estilo LEGO + Vista 3D Completa por defecto
  const [sliceAxis, setSliceAxis] = useState<SliceAxis>('y');
  const [currentSlice, setCurrentSlice] = useState(0);
  const [cutMode3D, setCutMode3D] = useState<Render3DCutMode>('full_model');
  const [showGhostBelow, setShowGhostBelow] = useState(true);
  const [highlightedBlockId, setHighlightedBlockId] = useState<string | null>(null);
  const [origin, setOrigin] = useState<WorldOrigin>({ x: 0, y: 64, z: 0 });
  const [completedLayers, setCompletedLayers] = useState<number[]>([]);
  const [collectedBlockIds, setCollectedBlockIds] = useState<string[]>([]);

  const [wakeLockActive, setWakeLockActive] = useState(false);
  const wakeSentinelRef = useRef<WakeLockSentinel | null>(null);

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

  // Reescalar mapa de profundidad IA si el usuario mueve el deslizador de ancho/alto
  const getResizedDepthIfAvailable = (w: number, h: number): Uint8Array | undefined => {
    const cached = cachedRawDepthCanvasRef.current;
    if (!cached) return undefined;
    if (cached.width === w && cached.height === h) return cached.depth;

    const srcC = document.createElement('canvas');
    srcC.width = cached.width;
    srcC.height = cached.height;
    const sCtx = srcC.getContext('2d')!;
    const id = sCtx.createImageData(cached.width, cached.height);
    for (let i = 0; i < cached.depth.length; i++) {
      const v = cached.depth[i];
      id.data[i * 4] = v;
      id.data[i * 4 + 1] = v;
      id.data[i * 4 + 2] = v;
      id.data[i * 4 + 3] = 255;
    }
    sCtx.putImageData(id, 0, 0);

    const dstC = document.createElement('canvas');
    dstC.width = w;
    dstC.height = h;
    const dCtx = dstC.getContext('2d')!;
    dCtx.drawImage(srcC, 0, 0, w, h);
    const data = dCtx.getImageData(0, 0, w, h).data;
    const out = new Uint8Array(w * h);
    for (let i = 0; i < w * h; i++) out[i] = data[i * 4];
    return out;
  };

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
          raster.depthMap = getResizedDepthIfAvailable(raster.width, raster.height);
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
    cachedRawDepthCanvasRef.current = null;
    setHasActiveAiDepth(false);
    setCutMode3D('full_model');

    if (demo === 'tower3d') {
      sourceMeshRef.current = createStarter3DTowerMesh();
      setProjectName(lang === 'es' ? 'Torre de Vigilancia 3D' : '3D Medieval Watchtower');
      setSliceAxis('y');
      setCurrentSlice(0);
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
          ? 'Escudo Real 3D'
          : 'Royal 3D Crest'
        : lang === 'es'
        ? 'Casa Cabaña 3D'
        : '3D Cozy Cottage'
    );
    const nextMode: BuildMode = demo === 'cottage' ? 'building_3d' : 'statue_3d';
    setSliceAxis('y');
    setCurrentSlice(0);
    const next: VoxelBuildSettings = {
      ...settings,
      mode: nextMode,
      targetWidth: 48,
      targetHeight: 48,
      targetDepth: demo === 'cottage' ? 28 : 24,
      removeBackground: true
    };
    setSettings(next);
    recomputeCurrentSource(next);
  };

  const handleFileUpload = async (file: File) => {
    const ext = file.name.toLowerCase().split('.').pop() || '';
    const cleanTitle = file.name.replace(/\.[^.]+$/, '').slice(0, 36);
    setProjectName(cleanTitle || 'Mi Creación 3D');
    setCompletedLayers([]);
    setHighlightedBlockId(null);
    cachedRawDepthCanvasRef.current = null;
    setHasActiveAiDepth(false);
    setCutMode3D('full_model');

    if (ext === 'obj' || ext === 'glb' || ext === 'gltf') {
      setBusy(true);
      try {
        const mesh = await parse3DModelFile(file);
        sourceMeshRef.current = mesh;
        setSliceAxis('y');
        setCurrentSlice(0);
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

    // Imagen 2D -> Por defecto se convierte SIEMPRE en modelo 3D (Escultura 3D o Edificio 3D si ya estaba en modo edificio)
    lastUploadedPhotoFileRef.current = file;
    const url = URL.createObjectURL(file);
    const img = new Image();
    img.onload = () => {
      URL.revokeObjectURL(url);
      sourceImageRef.current = img;
      const aspect = img.height / Math.max(1, img.width);
      const nextW = settings.targetWidth;
      const nextH = Math.max(12, Math.min(384, Math.round(nextW * aspect)));
      const isAlready2DTo3D =
        settings.mode === 'statue_3d' ||
        settings.mode === 'building_3d' ||
        settings.mode === 'terrain_3d';
      const nextMode: BuildMode = isAlready2DTo3D ? settings.mode : 'statue_3d';
      const proportionalDepth = Math.max(16, Math.min(64, Math.round(nextW * 0.55)));

      setSliceAxis('y');
      setCurrentSlice(0);
      const next: VoxelBuildSettings = {
        ...settings,
        mode: nextMode,
        targetHeight: nextH,
        targetDepth: proportionalDepth,
        removeBackground: true
      };
      setSettings(next);
      recomputeCurrentSource(next);
    };
    img.src = url;
  };

  // Ejecuta IA neuronal real de profundidad (Depth-Anything-V2) gratis en el navegador del usuario
  const handleRunBrowserDepthAi = async () => {
    if (!sourceImageRef.current) return;
    try {
      setAiDepthBusy(
        lang === 'es'
          ? 'Iniciando IA 3D Depth-Anything en tu navegador...'
          : 'Starting Depth-Anything 3D AI in browser...'
      );
      const depth = await estimateDepthMapInBrowser(
        sourceImageRef.current,
        settings.targetWidth,
        settings.targetHeight,
        (msg) => setAiDepthBusy(msg)
      );
      cachedRawDepthCanvasRef.current = {
        width: settings.targetWidth,
        height: settings.targetHeight,
        depth
      };
      setHasActiveAiDepth(true);
      setCutMode3D('full_model');
      const nextMode: BuildMode =
        settings.mode === 'building_3d' || settings.mode === 'terrain_3d'
          ? settings.mode
          : 'statue_3d';
      const next: VoxelBuildSettings = {
        ...settings,
        mode: nextMode,
        removeBackground: true
      };
      setSettings(next);
      await recomputeCurrentSource(next);
      setStatusNote(
        lang === 'es'
          ? '¡Profundidad 3D con IA aplicada! Gira el visor 3D o avanza el deslizador de capas.'
          : 'AI 3D Depth applied! Rotate the 3D preview or step through the layers.'
      );
    } catch (err) {
      setStatusNote(
        lang === 'es'
          ? `No se pudo descargar el modelo IA desde CDN (${err instanceof Error ? err.message : 'red'}). Usando motor geométrico 3D local.`
          : 'Could not load AI depth model from CDN. Using local 3D geometric inflation.'
      );
    } finally {
      setAiDepthBusy(null);
    }
  };

  // Fase 2 opcional: API Cloud fal-ai/trellis si el propietario configura su Cloudflare Worker
  const handleRunPhase2Ai = async (tier: AiQualityTier) => {
    if (!APP_CONFIG.aiWorkerEndpoint) {
      // Si aún no hay servidor externo configurado, ejecutamos nuestra IA 3D en navegador sin gastar créditos
      await handleRunBrowserDepthAi();
      return;
    }

    const cost = tier === 'standard_trellis' ? 1 : 10;
    if (entitlements.aiCredits < cost) {
      setModalTab('pro');
      setModalOpen(true);
      return;
    }
    if (!lastUploadedPhotoFileRef.current) return;

    setBusy(true);
    try {
      const mesh = await generate3DMeshFromSinglePhotoAI(lastUploadedPhotoFileRef.current, tier);
      sourceMeshRef.current = mesh;
      updateEntitlementsPersist({
        ...entitlements,
        aiCredits: entitlements.aiCredits - cost
      });
      setCutMode3D('full_model');
      const next: VoxelBuildSettings = { ...settings, mode: 'mesh_3d' };
      setSettings(next);
      await recomputeCurrentSource(next);
    } catch (err) {
      setStatusNote(err instanceof Error ? err.message : 'Error en API IA 3D');
    } finally {
      setBusy(false);
    }
  };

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
    setCutMode3D('full_model');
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
  const is3DFrom2DMode =
    settings.mode === 'statue_3d' ||
    settings.mode === 'relief_25d' ||
    settings.mode === 'building_3d' ||
    settings.mode === 'terrain_3d';

  return (
    <div className="min-h-screen flex flex-col bg-[#090d16] text-slate-100">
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
                  2D→3D • MC {settings.mcVersion}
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

      {statusNote && (
        <div className="mx-auto mt-2 flex max-w-[1560px] items-center justify-between gap-3 rounded-lg border border-sky-500/30 bg-sky-950/40 px-4 py-2 text-xs text-sky-200">
          <span>{statusNote}</span>
          <button type="button" onClick={() => setStatusNote(null)} className="text-sky-300">
            ✕
          </button>
        </div>
      )}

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
                  ? 'Aún no has guardado proyectos. Usa «Guardar» arriba para conservar tu avance.'
                  : 'No saved builds yet. Click "Save" above to store your progress offline.'}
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

      <main className="mx-auto grid w-full max-w-[1560px] flex-1 grid-cols-1 gap-4 p-4 lg:grid-cols-12">
        {/* PANEL IZQUIERDO */}
        <section className="space-y-4 lg:col-span-4">
          <div className="rounded-xl border border-slate-800 bg-slate-900/60 p-4 space-y-3">
            <input
              type="text"
              value={projectName}
              onChange={(e) => setProjectName(e.target.value)}
              className="w-full rounded-lg border border-slate-800 bg-slate-950 px-3 py-1.5 text-sm font-bold text-white focus:border-emerald-500 focus:outline-none"
              placeholder={lang === 'es' ? 'Nombre de tu construcción' : 'Build title'}
            />

            <label className="flex cursor-pointer flex-col items-center justify-center rounded-xl border-2 border-dashed border-emerald-500/50 bg-emerald-950/20 p-4 text-center transition hover:border-emerald-400 hover:bg-emerald-950/30">
              <Upload className="h-6 w-6 text-emerald-400" />
              <span className="mt-1.5 text-xs font-bold text-slate-100">
                {lang === 'es'
                  ? 'Subir Imagen 2D (se convierte a 3D) o Archivo .OBJ / .GLB'
                  : 'Upload 2D Image (auto-converts to 3D) or .OBJ / .GLB'}
              </span>
              <span className="mt-0.5 text-[11px] text-emerald-300/90">
                {lang === 'es'
                  ? 'JPG, PNG, WebP → Escultura 3D, Casa 3D o Terreno 3D al instante'
                  : 'JPG, PNG, WebP → Instant 3D Statue, 3D Building or 3D Terrain'}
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

            {/* Botón destacado: IA Neuronal de Profundidad 3D 100% gratis en navegador */}
            {settings.mode !== 'mesh_3d' && (
              <div className="rounded-xl border border-sky-500/40 bg-gradient-to-r from-sky-950/50 to-indigo-950/40 p-3 text-xs">
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-1.5 font-bold text-sky-300">
                    <Wand2 className="h-4 w-4" />
                    <span>
                      {lang === 'es'
                        ? 'IA de Profundidad 3D Real (Gratis)'
                        : 'True 3D Depth AI (Free in Browser)'}
                    </span>
                  </div>
                  {hasActiveAiDepth && (
                    <span className="rounded bg-emerald-500/20 px-1.5 py-0.5 text-[10px] font-bold text-emerald-300">
                      IA Activa
                    </span>
                  )}
                </div>
                <p className="mt-1 text-[11px] text-slate-300">
                  {lang === 'es'
                    ? 'Analiza con red neuronal qué partes de tu foto están adelante o atrás y recorta el fondo automáticamente.'
                    : 'Runs Depth-Anything neural AI locally to extract foreground relief and cut out complex backgrounds.'}
                </p>
                <button
                  type="button"
                  disabled={Boolean(aiDepthBusy)}
                  onClick={handleRunBrowserDepthAi}
                  className="mt-2 flex w-full items-center justify-center gap-1.5 rounded-lg bg-sky-400 px-3 py-1.5 text-xs font-extrabold text-slate-950 hover:bg-sky-300 disabled:opacity-60"
                >
                  <Sparkles className="h-3.5 w-3.5" />
                  {aiDepthBusy
                    ? aiDepthBusy
                    : lang === 'es'
                    ? 'Mejorar Volumen 3D con IA ahora'
                    : 'Enhance 3D Volume with AI'}
                </button>

                {APP_CONFIG.aiWorkerEndpoint && lastUploadedPhotoFileRef.current && (
                  <div className="mt-2 flex gap-1.5 border-t border-sky-500/20 pt-2">
                    <button
                      type="button"
                      onClick={() => handleRunPhase2Ai('standard_trellis')}
                      className="flex-1 rounded bg-slate-900 py-1 text-[11px] font-semibold text-sky-300 hover:bg-slate-800"
                    >
                      Cloud TRELLIS 360° (1 cr)
                    </button>
                    <button
                      type="button"
                      onClick={() => handleRunPhase2Ai('hd_tripo')}
                      className="flex-1 rounded bg-slate-900 py-1 text-[11px] font-semibold text-amber-300 hover:bg-slate-800"
                    >
                      Cloud HD 360° (10 cr)
                    </button>
                  </div>
                )}
              </div>
            )}

            {/* Ejemplos de 1 toque */}
            <div className="flex flex-wrap items-center gap-1.5 text-[11px]">
              <span className="text-slate-400">{lang === 'es' ? 'Ejemplos 3D:' : '3D Demos:'}</span>
              <button
                type="button"
                onClick={() => handleLoadDemo('crest')}
                className="rounded-md border border-slate-700 bg-slate-800 px-2 py-0.5 text-slate-200 hover:border-emerald-500/50"
              >
                {lang === 'es' ? 'Escudo 3D' : '3D Crest'}
              </button>
              <button
                type="button"
                onClick={() => handleLoadDemo('cottage')}
                className="rounded-md border border-slate-700 bg-slate-800 px-2 py-0.5 text-slate-200 hover:border-emerald-500/50"
              >
                {lang === 'es' ? 'Casa 3D desde Foto' : 'Photo→3D House'}
              </button>
              <button
                type="button"
                onClick={() => handleLoadDemo('tower3d')}
                className="rounded-md border border-sky-500/40 bg-sky-500/15 px-2 py-0.5 text-sky-200 hover:bg-sky-500/25"
              >
                {lang === 'es' ? 'Torre Malla 3D' : '3D Tower Mesh'}
              </button>
            </div>

            {/* Selector de Tipo de Construcción (3 Modos 3D desde Foto + 2D + .OBJ) */}
            <div>
              <div className="mb-1.5 text-[11px] font-bold uppercase tracking-wider text-emerald-400">
                {lang === 'es'
                  ? '¿Cómo quieres transformar tu imagen?'
                  : 'How should we build your image?'}
              </div>
              <div className="grid grid-cols-2 gap-1.5">
                {(
                  [
                    {
                      id: 'statue_3d',
                      es: '🗿 Escultura / Objeto 3D',
                      en: '🗿 3D Statue / Object',
                      subEs: 'Volumen 3D redondeado',
                      subEn: 'Rounded 3D volume'
                    },
                    {
                      id: 'building_3d',
                      es: '🏰 Casa / Edificio 3D',
                      en: '🏰 3D House / Building',
                      subEs: '4 paredes + techo + interior',
                      subEn: '4 walls + roof + hollow'
                    },
                    {
                      id: 'terrain_3d',
                      es: '⛰️ Relieve / Terreno 3D',
                      en: '⛰️ 3D Terrain / Relief',
                      subEs: 'Elevación 3D en suelo',
                      subEn: 'Vertical heightmap 3D'
                    },
                    {
                      id: 'mesh_3d',
                      es: '📦 Archivo .OBJ / .GLB',
                      en: '📦 .OBJ / .GLB Mesh',
                      subEs: 'Modelo 3D importado',
                      subEn: 'Imported 3D model'
                    },
                    {
                      id: 'wall_2d',
                      es: '🖼️ Mural Plano 2D',
                      en: '🖼️ Flat 2D Mural',
                      subEs: 'Pared de 1 bloque',
                      subEn: '1-block flat wall'
                    },
                    {
                      id: 'floor_2d',
                      es: '🗺️ Map Art Suelo',
                      en: '🗺️ Floor Map Art',
                      subEs: 'Alfombra / Mapa 128×128',
                      subEn: 'Flat floor / 128×128 map'
                    }
                  ] as const
                ).map((m) => {
                  const active =
                    settings.mode === m.id ||
                    (m.id === 'statue_3d' && settings.mode === 'relief_25d');
                  return (
                    <button
                      key={m.id}
                      type="button"
                      onClick={() => {
                        if (m.id === 'mesh_3d' && !sourceMeshRef.current) {
                          sourceMeshRef.current = createStarter3DTowerMesh();
                        }
                        setSliceAxis(m.id === 'wall_2d' ? 'z' : 'y');
                        setCurrentSlice(0);
                        setCutMode3D('full_model');
                        handleUpdateSettings({
                          ...settings,
                          mode: m.id,
                          targetDepth:
                            m.id === 'statue_3d' || m.id === 'building_3d'
                              ? Math.max(16, settings.targetDepth)
                              : settings.targetDepth
                        });
                      }}
                      className={`rounded-lg border p-2 text-left transition ${
                        active
                          ? 'border-emerald-500 bg-emerald-500/20 text-emerald-100'
                          : 'border-slate-800 bg-slate-950/70 text-slate-300 hover:border-slate-700'
                      }`}
                    >
                      <div className="text-xs font-bold">{lang === 'es' ? m.es : m.en}</div>
                      <div className="text-[10px] text-slate-400">
                        {lang === 'es' ? m.subEs : m.subEn}
                      </div>
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Controles de Dimensiones X / Y / Z y Versión Minecraft */}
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
                    min={12}
                    max={192}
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
                    {settings.mode === 'floor_2d' || settings.mode === 'terrain_3d'
                      ? lang === 'es'
                        ? 'Largo en suelo (Z):'
                        : 'Floor Length (Z):'
                      : lang === 'es'
                      ? 'Altura deseada (Y, máx 384):'
                      : 'Target Height (Y, max 384):'}
                  </span>
                  <span className="font-mono font-bold text-emerald-300">
                    {settings.targetHeight} blq
                  </span>
                </div>
                <input
                  type="range"
                  min={12}
                  max={settings.mode === 'floor_2d' || settings.mode === 'terrain_3d' ? 192 : 384}
                  step={2}
                  value={settings.targetHeight}
                  onChange={(e) =>
                    handleUpdateSettings({ ...settings, targetHeight: Number(e.target.value) })
                  }
                  className="w-full accent-emerald-500"
                />
              </div>

              {is3DFrom2DMode && (
                <div>
                  <div className="flex justify-between text-slate-300">
                    <span>
                      {settings.mode === 'terrain_3d'
                        ? lang === 'es'
                          ? 'Altura del Relieve 3D (Y):'
                          : '3D Relief Elevation (Y):'
                        : lang === 'es'
                        ? 'Profundidad / Volumen 3D (Z):'
                        : '3D Depth / Volume (Z):'}
                    </span>
                    <span className="font-mono font-bold text-emerald-300">
                      {settings.targetDepth} blq
                    </span>
                  </div>
                  <input
                    type="range"
                    min={6}
                    max={80}
                    step={2}
                    value={settings.targetDepth}
                    onChange={(e) =>
                      handleUpdateSettings({ ...settings, targetDepth: Number(e.target.value) })
                    }
                    className="w-full accent-emerald-500"
                  />
                </div>
              )}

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
                        {lang === 'es' ? 'Desactivado (Nítido)' : 'Off (Crisp)'}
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

                  <div className="col-span-2 rounded-lg border border-slate-800 bg-slate-950/60 p-2.5 space-y-1.5">
                    <label className="flex items-center justify-between">
                      <span className="text-slate-200">
                        {lang === 'es'
                          ? 'Aislar objeto quitando el fondo de la foto'
                          : 'Isolate subject by removing photo background'}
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
                    {settings.removeBackground && (
                      <div>
                        <div className="flex justify-between text-[11px] text-slate-400">
                          <span>
                            {lang === 'es' ? 'Sensibilidad quitafondos:' : 'Cutout tolerance:'}
                          </span>
                          <span className="font-mono text-emerald-300">
                            {settings.backgroundTolerance}
                          </span>
                        </div>
                        <input
                          type="range"
                          min={5}
                          max={45}
                          step={1}
                          value={settings.backgroundTolerance}
                          onChange={(e) =>
                            handleUpdateSettings({
                              ...settings,
                              backgroundTolerance: Number(e.target.value)
                            })
                          }
                          className="w-full accent-emerald-500"
                        />
                      </div>
                    )}
                  </div>
                </div>
              )}

              {(settings.mode === 'mesh_3d' || is3DFrom2DMode) && (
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
                          ? 'Pilares internos de adoquín contra techos flotantes'
                          : 'Cheap internal support pillars'}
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
                  ? `¡Paquete cargado localmente! ${res.matchedCount} texturas aplicadas.`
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

        {/* ÁREA DERECHA */}
        <section className="space-y-4 lg:col-span-8">
          {grid && (
            <>
              <div className="rounded-xl border border-slate-800 bg-slate-900/75 p-3.5 space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <Box className="h-5 w-5 text-emerald-400" />
                    <div>
                      <span className="text-sm font-extrabold text-white">
                        {lang === 'es' ? 'Plano Capa por Capa' : 'Layer-by-Layer Blueprint'} —{' '}
                        <span className="text-emerald-400">
                          {sliceAxis.toUpperCase()} = {currentSlice + 1} / {maxSlice + 1}
                        </span>
                      </span>
                      <span className="ml-2 text-xs text-slate-400">
                        ({grid.sizeX}×{grid.sizeY}×{grid.sizeZ} • {grid.nonAirCount.toLocaleString()}{' '}
                        {lang === 'es' ? 'bloques' : 'blocks'}
                        {busy ? ' • Calculando 3D...' : ` • ${grid.computeMs} ms`})
                      </span>
                    </div>
                  </div>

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
                  </div>
                </div>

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
                    onChange={(e) => {
                      setCurrentSlice(Number(e.target.value));
                    }}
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

              {/* VISOR DUAL SINCRONIZADO */}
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
                  cutMode={cutMode3D}
                  onChangeCutMode={setCutMode3D}
                  highlightedBlockId={highlightedBlockId}
                  lang={lang}
                />
              </div>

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
                onApplyReskin={(fromId, toId) =>
                  setGrid((g) => (g ? applyBlockReskin(g, fromId, toId) : g))
                }
                lang={lang}
              />
            </>
          )}
        </section>
      </main>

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
