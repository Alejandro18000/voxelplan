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
  Wand2,
  ArrowRight,
  Eye,
  Layers,
  ScanLine
} from 'lucide-react';
import { APP_CONFIG } from './config/appConfig';
import {
  MINECRAFT_VERSIONS,
  adaptGridToMinecraftVersion,
  getBlockIdsForPreset,
  getVersionMeta
} from './data/blocks';
import {
  getOrCreateBlockAtlas,
  loadLocalResourcePackZip,
  loadVanillaTextureAtlas,
  type BlockAtlasResult
} from './engine/textureAtlas';
import {
  createStarter3DTowerMesh,
  createStarterDemoCanvas,
  parse3DModelFile,
  rasterizeImageToSize,
  renderCroppedPreviewUrl
} from './engine/meshLoader';
import { applyBlockReskin, type TriangleMeshPayload } from './engine/voxelProcessor';
import {
  applyContextualDecorations,
  getDefaultDecorationsForArchetype
} from './engine/decorationEngine';
import { runImageVoxelJob, runMeshVoxelJob } from './engine/workerClient';
import { Blueprint2DCanvas } from './components/Blueprint2DCanvas';
import { Viewer3D, type Render3DCutMode } from './components/Viewer3D';
import { ImageCropEditor } from './components/ImageCropEditor';
import { FinalPreviewScreen } from './components/FinalPreviewScreen';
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
  BuildArchetype,
  BuildMode,
  CropRectNormalized,
  DecorationOptions,
  DitherMode,
  Language,
  MinecraftVersion,
  SavedProject,
  SliceAxis,
  TextureSourceMode,
  VoxelBuildSettings,
  VoxelGridSerialized,
  WorldOrigin
} from './types/project';

type AppStep = 'scan' | 'preview' | 'build';

const INITIAL_VERSION: MinecraftVersion = '26.4';

const DEFAULT_SETTINGS: VoxelBuildSettings = {
  mode: 'castle_3d',
  archetype: 'castle',
  mcVersion: INITIAL_VERSION,
  targetWidth: 88,
  targetHeight: 66,
  targetDepth: 34,
  dither: 'none',
  maxTextureNoise: 2,
  removeBackground: true,
  smartSkyRemoval: true,
  nightColorCorrection: true,
  backgroundTolerance: 16,
  hollow3D: true,
  internalSupportPillars: true,
  spawnProofCarpets: false,
  stainedGlassDoubleLayer: false,
  blockBalancing: false,
  allowedBlockIds: getBlockIdsForPreset('medieval_stone', INITIAL_VERSION),
  preset: 'medieval_stone',
  decorations: getDefaultDecorationsForArchetype('castle')
};

const FULL_CROP: CropRectNormalized = { x: 0, y: 0, w: 1, h: 1 };

export const App: React.FC = () => {
  const [lang, setLang] = useState<Language>(() =>
    navigator.language?.toLowerCase().startsWith('en') ? 'en' : 'es'
  );
  const [step, setStep] = useState<AppStep>('preview');

  // Texturas reales Vanilla cargadas desde misode/mcmeta (con respaldo instantáneo CC0)
  const [atlas, setAtlas] = useState<BlockAtlasResult>(() => getOrCreateBlockAtlas());
  const [textureMode, setTextureMode] = useState<TextureSourceMode>('vanilla_cdn');
  const [textureProgress, setTextureProgress] = useState<string | null>(null);

  const [projectName, setProjectName] = useState('Castillo Medieval 3D');
  const [settings, setSettings] = useState<VoxelBuildSettings>(DEFAULT_SETTINGS);

  // Guardamos la grilla base (sin decorado) para activar/desactivar decoraciones en 10 ms
  const [baseGrid, setBaseGrid] = useState<VoxelGridSerialized | null>(null);
  const [busy, setBusy] = useState(false);
  const [aiDepthBusy, setAiDepthBusy] = useState<string | null>(null);
  const [hasActiveAiDepth, setHasActiveAiDepth] = useState(false);
  const [statusNote, setStatusNote] = useState<string | null>(null);

  // Recorte interactivo y borrador táctil para Paso 1
  const [sourceImageState, setSourceImageState] = useState<HTMLImageElement | HTMLCanvasElement | null>(null);
  const sourceImageRef = useRef<HTMLImageElement | HTMLCanvasElement | null>(null);
  const [crop, setCrop] = useState<CropRectNormalized>(FULL_CROP);
  const [eraseMaskCanvas, setEraseMaskCanvas] = useState<HTMLCanvasElement | null>(null);
  const [croppedPreviewUrl, setCroppedPreviewUrl] = useState<string | null>(null);

  const cachedRawDepthRef = useRef<{ width: number; height: number; depth: Uint8Array } | null>(null);
  const sourceMeshRef = useRef<TriangleMeshPayload | null>(null);
  const lastUploadedPhotoFileRef = useRef<File | null>(null);

  // Navegación del Paso 3 (Plano Capa por Capa)
  const [sliceAxis, setSliceAxis] = useState<SliceAxis>('y');
  const [currentSlice, setCurrentSlice] = useState(0);
  const [cutMode3D, setCutMode3D] = useState<Render3DCutMode>('up_to_slice');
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

  // Grilla final mostrada en Paso 2 y Paso 3 = grilla base + decoraciones sugeridas activas
  const grid = useMemo(() => {
    if (!baseGrid) return null;
    return applyContextualDecorations(baseGrid, settings.decorations, settings.mcVersion);
  }, [baseGrid, settings.decorations, settings.mcVersion]);

  // Cargar texturas reales de Minecraft automáticamente en segundo plano al abrir la web
  useEffect(() => {
    let active = true;
    loadVanillaTextureAtlas((loaded, total) => {
      if (active) setTextureProgress(`${loaded}/${total}`);
    })
      .then((vanillaAtlas) => {
        if (active && vanillaAtlas.realTextureCount >= 20) {
          setAtlas(vanillaAtlas);
          setTextureMode('vanilla_cdn');
        }
      })
      .catch(() => {
        // Conserva texturas procedurales CC0 si el usuario está sin internet
      })
      .finally(() => {
        if (active) setTextureProgress(null);
      });

    getUserEntitlements().then(setEntitlements);
    listProjectsFromDb().then(setSavedProjects).catch(() => {});
    return () => {
      active = false;
    };
  }, []);

  const handleToggleTextureMode = async (nextMode: TextureSourceMode) => {
    if (nextMode === 'cc0_safe') {
      setAtlas(getOrCreateBlockAtlas());
      setTextureMode('cc0_safe');
      return;
    }
    if (nextMode === 'vanilla_cdn') {
      setTextureProgress('...');
      try {
        const vanillaAtlas = await loadVanillaTextureAtlas();
        setAtlas(vanillaAtlas);
        setTextureMode('vanilla_cdn');
      } finally {
        setTextureProgress(null);
      }
    }
  };

  const updateEntitlementsPersist = (next: UserEntitlements) => {
    setEntitlements(next);
    saveUserEntitlements(next).catch(() => {});
  };

  const getResizedDepthIfAvailable = (w: number, h: number): Uint8Array | undefined => {
    const cached = cachedRawDepthRef.current;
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
    async (
      nextSettings: VoxelBuildSettings,
      overrideCrop?: CropRectNormalized,
      overrideMask?: HTMLCanvasElement | null
    ) => {
      setBusy(true);
      try {
        if (nextSettings.mode === 'mesh_3d' && sourceMeshRef.current) {
          const res = await runMeshVoxelJob(sourceMeshRef.current, nextSettings);
          setBaseGrid(res);
          setCurrentSlice((prev) => Math.min(prev, Math.max(0, res.sizeY - 1)));
        } else if (sourceImageRef.current) {
          const activeCrop = overrideCrop ?? crop;
          const activeMask = overrideMask !== undefined ? overrideMask : eraseMaskCanvas;
          const raster = await rasterizeImageToSize(
            sourceImageRef.current,
            nextSettings.targetWidth,
            nextSettings.targetHeight,
            activeCrop,
            activeMask
          );
          raster.depthMap = getResizedDepthIfAvailable(raster.width, raster.height);
          const res = await runImageVoxelJob(raster, nextSettings);
          setBaseGrid(res);
          setCroppedPreviewUrl(renderCroppedPreviewUrl(sourceImageRef.current, activeCrop));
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
    [crop, eraseMaskCanvas, sliceAxis]
  );

  // Cargar demo inicial de Castillo 3D al abrir por primera vez
  useEffect(() => {
    const starterCanvas = createStarterDemoCanvas('castle');
    sourceImageRef.current = starterCanvas;
    setSourceImageState(starterCanvas);
    recomputeCurrentSource(DEFAULT_SETTINGS, FULL_CROP, null);
  }, []);

  const handleUpdateSettings = (next: VoxelBuildSettings) => {
    setSettings(next);
    recomputeCurrentSource(next);
  };

  // Cambio de versión de Minecraft con adaptación automática de bloques y tope de altura (256 vs 384)
  const handleVersionChange = (ver: MinecraftVersion) => {
    const meta = getVersionMeta(ver);
    const clampedH = Math.min(meta.maxHeight, settings.targetHeight);
    const nextAllowed =
      settings.preset === 'custom'
        ? settings.allowedBlockIds
        : getBlockIdsForPreset(settings.preset, ver);

    const nextSettings: VoxelBuildSettings = {
      ...settings,
      mcVersion: ver,
      targetHeight: clampedH,
      allowedBlockIds: nextAllowed
    };
    setSettings(nextSettings);

    if (baseGrid) {
      const adapted = adaptGridToMinecraftVersion(baseGrid, ver);
      if (adapted.replacedCount > 0) {
        setBaseGrid(adapted.grid);
        setStatusNote(
          lang === 'es'
            ? `Versión cambiada a Minecraft ${ver} (máx. ${meta.maxHeight}Y): se adaptaron ${adapted.replacedCount.toLocaleString()} bloques que no existían en esa versión.`
            : `Switched to Minecraft ${ver} (max ${meta.maxHeight}Y): adapted ${adapted.replacedCount.toLocaleString()} unavailable blocks.`
        );
        return;
      }
    }
    recomputeCurrentSource(nextSettings);
  };

  // Cambiar arquetipo en Paso 1 ajusta automáticamente modo 3D, paleta sugerida y decoraciones recomendadas
  const handleSelectArchetype = (archetype: BuildArchetype) => {
    let mode: BuildMode = 'castle_3d';
    let preset = settings.preset;
    let width = settings.targetWidth;
    let depth = settings.targetDepth;
    let smartSky = true;
    let nightFix = settings.nightColorCorrection;

    if (archetype === 'castle') {
      mode = 'castle_3d';
      preset = 'medieval_stone';
      width = Math.max(84, width);
      depth = Math.max(30, depth);
      smartSky = true;
      nightFix = true;
    } else if (archetype === 'house') {
      mode = 'building_3d';
      preset = 'mid_survival';
      width = Math.max(64, width);
      depth = Math.max(24, depth);
      smartSky = true;
    } else if (archetype === 'statue') {
      mode = 'statue_3d';
      preset = 'safe_no_gravity_fire';
      width = Math.min(72, Math.max(44, width));
      depth = Math.max(22, Math.round(width * 0.5));
      smartSky = false;
      nightFix = false;
    } else if (archetype === 'terrain') {
      mode = 'terrain_3d';
      preset = 'safe_no_gravity_fire';
      smartSky = false;
      nightFix = false;
    } else {
      mode = 'wall_2d';
      preset = 'safe_no_gravity_fire';
      smartSky = false;
      nightFix = false;
    }

    const src = sourceImageRef.current;
    let height = settings.targetHeight;
    if (src) {
      const sw = ('naturalWidth' in src && src.naturalWidth ? src.naturalWidth : src.width) * crop.w;
      const sh = ('naturalHeight' in src && src.naturalHeight ? src.naturalHeight : src.height) * crop.h;
      const maxH = getVersionMeta(settings.mcVersion).maxHeight;
      height = Math.max(12, Math.min(maxH, Math.round((width * sh) / Math.max(1, sw))));
    }

    setSliceAxis(mode === 'wall_2d' ? 'z' : 'y');
    const next: VoxelBuildSettings = {
      ...settings,
      archetype,
      mode,
      preset,
      targetWidth: width,
      targetHeight: height,
      targetDepth: depth,
      smartSkyRemoval: smartSky,
      nightColorCorrection: nightFix,
      allowedBlockIds: getBlockIdsForPreset(preset, settings.mcVersion),
      decorations: getDefaultDecorationsForArchetype(archetype)
    };
    setSettings(next);
    recomputeCurrentSource(next);
  };

  const handleLoadDemo = (demo: 'castle' | 'crest' | 'cottage' | 'tower3d') => {
    setCompletedLayers([]);
    setHighlightedBlockId(null);
    cachedRawDepthRef.current = null;
    setHasActiveAiDepth(false);
    setCrop(FULL_CROP);
    setEraseMaskCanvas(null);

    if (demo === 'tower3d') {
      sourceMeshRef.current = createStarter3DTowerMesh();
      setProjectName(lang === 'es' ? 'Torre de Vigilancia 3D' : '3D Medieval Watchtower');
      setSliceAxis('y');
      setCurrentSlice(0);
      const next: VoxelBuildSettings = {
        ...settings,
        archetype: 'castle',
        mode: 'mesh_3d',
        targetHeight: 34,
        hollow3D: true,
        internalSupportPillars: true,
        decorations: getDefaultDecorationsForArchetype('castle')
      };
      setSettings(next);
      recomputeCurrentSource(next, FULL_CROP, null);
      setStep('preview');
      return;
    }

    const canvas = createStarterDemoCanvas(demo);
    sourceImageRef.current = canvas;
    setSourceImageState(canvas);
    const arch: BuildArchetype = demo === 'castle' ? 'castle' : demo === 'cottage' ? 'house' : 'statue';
    const mode: BuildMode = demo === 'castle' ? 'castle_3d' : demo === 'cottage' ? 'building_3d' : 'statue_3d';
    const preset = demo === 'castle' ? 'medieval_stone' : 'safe_no_gravity_fire';
    setProjectName(
      demo === 'castle'
        ? lang === 'es'
          ? 'Castillo Medieval 3D'
          : '3D Medieval Castle'
        : demo === 'cottage'
        ? lang === 'es'
          ? 'Casa Cabaña 3D'
          : '3D Cozy Cottage'
        : lang === 'es'
        ? 'Escudo Real 3D'
        : 'Royal 3D Crest'
    );
    setSliceAxis('y');
    setCurrentSlice(0);
    const next: VoxelBuildSettings = {
      ...settings,
      archetype: arch,
      mode,
      preset,
      targetWidth: demo === 'castle' ? 88 : 56,
      targetHeight: demo === 'castle' ? 66 : 56,
      targetDepth: demo === 'castle' ? 34 : 26,
      removeBackground: true,
      smartSkyRemoval: demo !== 'crest',
      allowedBlockIds: getBlockIdsForPreset(preset, settings.mcVersion),
      decorations: getDefaultDecorationsForArchetype(arch)
    };
    setSettings(next);
    recomputeCurrentSource(next, FULL_CROP, null);
    setStep('preview');
  };

  const handleFileUpload = async (file: File) => {
    const ext = file.name.toLowerCase().split('.').pop() || '';
    const cleanTitle = file.name.replace(/\.[^.]+$/, '').slice(0, 36);
    setProjectName(cleanTitle || 'Mi Creación 3D');
    setCompletedLayers([]);
    setHighlightedBlockId(null);
    cachedRawDepthRef.current = null;
    setHasActiveAiDepth(false);
    setEraseMaskCanvas(null);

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
          targetHeight: Math.min(getVersionMeta(settings.mcVersion).maxHeight, Math.max(24, settings.targetHeight))
        };
        setSettings(next);
        await recomputeCurrentSource(next);
        setStep('preview');
      } catch (err) {
        setStatusNote(err instanceof Error ? err.message : 'No se pudo leer el modelo 3D');
      } finally {
        setBusy(false);
      }
      return;
    }

    lastUploadedPhotoFileRef.current = file;
    const url = URL.createObjectURL(file);
    const img = new Image();
    img.onload = () => {
      URL.revokeObjectURL(url);
      sourceImageRef.current = img;
      setSourceImageState(img);
      const aspect = img.height / Math.max(1, img.width);
      // Si la foto es panorámica (paisaje/castillo), sugerimos resolución detallada y llevamos a Paso 1 para recortar rápido
      const isLandscape = img.width > img.height * 1.2;
      const suggestedW = isLandscape ? 96 : 64;
      const maxH = getVersionMeta(settings.mcVersion).maxHeight;
      const suggestedH = Math.max(16, Math.min(maxH, Math.round(suggestedW * aspect)));
      const suggestedArch: BuildArchetype = isLandscape ? 'castle' : settings.archetype;
      const suggestedMode: BuildMode = isLandscape ? 'castle_3d' : settings.mode === 'mesh_3d' ? 'statue_3d' : settings.mode;
      const suggestedPreset = isLandscape ? 'medieval_stone' : settings.preset;

      setCrop(FULL_CROP);
      setSliceAxis('y');
      setCurrentSlice(0);
      const next: VoxelBuildSettings = {
        ...settings,
        archetype: suggestedArch,
        mode: suggestedMode,
        preset: suggestedPreset,
        targetWidth: suggestedW,
        targetHeight: suggestedH,
        targetDepth: Math.max(24, Math.min(48, Math.round(suggestedW * 0.38))),
        removeBackground: true,
        smartSkyRemoval: isLandscape,
        nightColorCorrection: isLandscape,
        allowedBlockIds: getBlockIdsForPreset(suggestedPreset, settings.mcVersion),
        decorations: getDefaultDecorationsForArchetype(suggestedArch)
      };
      setSettings(next);
      setStep('scan');
      recomputeCurrentSource(next, FULL_CROP, null);
    };
    img.src = url;
  };

  // Ejecutar IA neuronal Depth-Anything-V2 gratis en el navegador sobre la región recortada
  const handleRunBrowserDepthAi = async () => {
    if (!sourceImageRef.current) return;
    try {
      setAiDepthBusy(
        lang === 'es'
          ? 'Cargando IA 3D Depth-Anything...'
          : 'Loading Depth-Anything 3D AI...'
      );
      // Crear canvas recortado para que la IA se concentre 100% en el castillo/objeto encuadrado
      const src = sourceImageRef.current;
      const sw = 'naturalWidth' in src && src.naturalWidth ? src.naturalWidth : src.width;
      const sh = 'naturalHeight' in src && src.naturalHeight ? src.naturalHeight : src.height;
      const cropCanvas = document.createElement('canvas');
      cropCanvas.width = Math.max(32, Math.round(sw * crop.w));
      cropCanvas.height = Math.max(32, Math.round(sh * crop.h));
      cropCanvas
        .getContext('2d')!
        .drawImage(
          src,
          Math.round(sw * crop.x),
          Math.round(sh * crop.y),
          cropCanvas.width,
          cropCanvas.height,
          0,
          0,
          cropCanvas.width,
          cropCanvas.height
        );

      const depth = await estimateDepthMapInBrowser(
        cropCanvas,
        settings.targetWidth,
        settings.targetHeight,
        (msg) => setAiDepthBusy(msg)
      );
      cachedRawDepthRef.current = {
        width: settings.targetWidth,
        height: settings.targetHeight,
        depth
      };
      setHasActiveAiDepth(true);
      await recomputeCurrentSource(settings);
      setStatusNote(
        lang === 'es'
          ? '¡Profundidad IA 3D aplicada sobre tu encuadre! Revisa el resultado en 360°.'
          : 'AI 3D Depth applied to your cropped subject! Inspect in 360°.'
      );
    } catch (err) {
      setStatusNote(
        lang === 'es'
          ? `No se pudo descargar el modelo IA (${err instanceof Error ? err.message : 'red'}). Usando motor arquitectónico 3D local.`
          : 'Could not load AI depth model from CDN. Using local 3D engine.'
      );
    } finally {
      setAiDepthBusy(null);
    }
  };

  const handleRunPhase2Ai = async (tier: AiQualityTier) => {
    if (!APP_CONFIG.aiWorkerEndpoint) {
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
      updateEntitlementsPersist({ ...entitlements, aiCredits: entitlements.aiCredits - cost });
      const next: VoxelBuildSettings = { ...settings, mode: 'mesh_3d' };
      setSettings(next);
      await recomputeCurrentSource(next);
      setStep('preview');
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
    setSavedProjects(await listProjectsFromDb());
    setStatusNote(
      lang === 'es' ? 'Proyecto guardado sin conexión en tu dispositivo.' : 'Project saved offline.'
    );
  };

  const handleLoadSavedProject = (p: SavedProject) => {
    setProjectName(p.name);
    setSettings({
      ...DEFAULT_SETTINGS,
      ...p.settings,
      decorations: p.settings.decorations ?? getDefaultDecorationsForArchetype('castle')
    });
    setOrigin(p.origin);
    setCompletedLayers(p.completedLayers);
    setCollectedBlockIds(p.collectedBlockIds);
    const restored = deserializeGridFromStorage(p.grid);
    setBaseGrid(restored);
    setCurrentSlice(0);
    setShowSavedDrawer(false);
    setStep('preview');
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
  const versionMeta = getVersionMeta(settings.mcVersion);

  return (
    <div className="min-h-screen flex flex-col bg-[#090d16] text-slate-100">
      {/* BARRA SUPERIOR */}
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
                  MC {settings.mcVersion} • {versionMeta.maxHeight}Y
                </span>
                {textureProgress && (
                  <span className="hidden rounded bg-sky-500/15 px-1.5 py-0.5 text-[10px] text-sky-300 sm:inline">
                    Texturas {textureProgress}
                  </span>
                )}
              </div>
              <p className="hidden text-[11px] text-slate-400 sm:block">
                {lang === 'es' ? APP_CONFIG.appSubtitleEs : APP_CONFIG.appSubtitleEn}
              </p>
            </div>
          </div>

          {/* Selector rápido de versión siempre visible */}
          <div className="flex flex-wrap items-center gap-1.5">
            <select
              value={settings.mcVersion}
              onChange={(e) => handleVersionChange(e.target.value as MinecraftVersion)}
              className="rounded-lg border border-slate-700 bg-slate-900 px-2 py-1.5 text-xs font-bold text-emerald-300"
              title={lang === 'es' ? 'Tu versión de Minecraft' : 'Your Minecraft version'}
            >
              {MINECRAFT_VERSIONS.map((v) => (
                <option key={v.version} value={v.version}>
                  MC {v.version} ({v.maxHeight}Y)
                </option>
              ))}
            </select>

            <button
              type="button"
              onClick={toggleWakeLock}
              className={`inline-flex items-center gap-1 rounded-lg border px-2 py-1.5 text-xs font-medium transition ${
                wakeLockActive
                  ? 'border-amber-400/60 bg-amber-400/15 text-amber-200'
                  : 'border-slate-800 bg-slate-900 text-slate-300 hover:border-slate-700'
              }`}
              title="Keep Screen Awake"
            >
              <Sun className="h-3.5 w-3.5" />
            </button>

            <button
              type="button"
              onClick={() => setShowSavedDrawer((v) => !v)}
              className="inline-flex items-center gap-1 rounded-lg border border-slate-800 bg-slate-900 px-2.5 py-1.5 text-xs font-medium text-slate-200 hover:border-slate-700"
            >
              <FolderOpen className="h-3.5 w-3.5 text-sky-400" />
              <span className="hidden sm:inline">{lang === 'es' ? 'Planos' : 'Saved'}</span> ({savedProjects.length})
            </button>

            <button
              type="button"
              onClick={handleSaveProjectOffline}
              className="inline-flex items-center gap-1 rounded-lg border border-slate-800 bg-slate-900 px-2.5 py-1.5 text-xs font-medium text-slate-200 hover:border-emerald-500/50"
            >
              <Save className="h-3.5 w-3.5 text-emerald-400" />
              <span className="hidden md:inline">{lang === 'es' ? 'Guardar' : 'Save'}</span>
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
              <span>{entitlements.isProLifetime ? 'PRO' : 'Pro'}</span>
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

        {/* BARRA DE NAVEGACIÓN DE LOS 3 PASOS */}
        <div className="border-t border-slate-800/70 bg-slate-950/90">
          <div className="mx-auto flex max-w-[1560px] items-center justify-center gap-2 px-4 py-2">
            {(
              [
                { id: 'scan', num: '1', icon: ScanLine, es: 'Escanear y Encuadrar', en: 'Scan & Crop' },
                { id: 'preview', num: '2', icon: Eye, es: 'Resultado Final y Decorado', en: 'Final Preview & Decor' },
                { id: 'build', num: '3', icon: Layers, es: 'Construir Capa por Capa', en: 'Build Layer-by-Layer' }
              ] as const
            ).map((tab) => {
              const Icon = tab.icon;
              const active = step === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setStep(tab.id)}
                  className={`inline-flex items-center gap-1.5 rounded-xl border px-3 py-1.5 text-xs font-bold transition ${
                    active
                      ? 'border-emerald-400 bg-emerald-500/20 text-emerald-200 shadow-sm'
                      : 'border-slate-800 bg-slate-900/70 text-slate-400 hover:border-slate-700 hover:text-slate-200'
                  }`}
                >
                  <span
                    className={`flex h-4 w-4 items-center justify-center rounded-full text-[10px] font-extrabold ${
                      active ? 'bg-emerald-400 text-slate-950' : 'bg-slate-800 text-slate-400'
                    }`}
                  >
                    {tab.num}
                  </span>
                  <Icon className="h-3.5 w-3.5" />
                  <span className="hidden sm:inline">{lang === 'es' ? tab.es : tab.en}</span>
                </button>
              );
            })}
          </div>
        </div>
      </header>

      {statusNote && (
        <div className="mx-auto mt-2 flex w-full max-w-[1560px] items-center justify-between gap-3 rounded-lg border border-sky-500/30 bg-sky-950/40 px-4 py-2 text-xs text-sky-200">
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
                  ? 'Aún no has guardado proyectos. Usa «Guardar» arriba para conservar tu progreso.'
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

      {/* CONTENIDO PRINCIPAL SEGÚN EL PASO ACTIVO */}
      <main className="mx-auto w-full max-w-[1560px] flex-1 p-4">
        {/* ================= PASO 1: ESCANEAR, ENCUADRAR Y CONFIGURAR ================= */}
        {step === 'scan' && (
          <div className="grid grid-cols-1 gap-4 lg:grid-cols-12">
            {/* Columna izquierda: Subida + Recortador Interactivo + Borrador Manual */}
            <div className="space-y-4 lg:col-span-7">
              <div className="rounded-xl border border-slate-800 bg-slate-900/70 p-4 space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <input
                    type="text"
                    value={projectName}
                    onChange={(e) => setProjectName(e.target.value)}
                    className="flex-1 rounded-lg border border-slate-800 bg-slate-950 px-3 py-1.5 text-sm font-bold text-white focus:border-emerald-500 focus:outline-none"
                    placeholder={lang === 'es' ? 'Nombre de tu obra' : 'Build name'}
                  />
                  <div className="flex flex-wrap gap-1.5 text-[11px]">
                    <button
                      type="button"
                      onClick={() => handleLoadDemo('castle')}
                      className="rounded-md border border-slate-700 bg-slate-800 px-2 py-1 text-slate-200 hover:border-emerald-500"
                    >
                      🏰 Castillo
                    </button>
                    <button
                      type="button"
                      onClick={() => handleLoadDemo('cottage')}
                      className="rounded-md border border-slate-700 bg-slate-800 px-2 py-1 text-slate-200 hover:border-emerald-500"
                    >
                      🏡 Casa
                    </button>
                    <button
                      type="button"
                      onClick={() => handleLoadDemo('crest')}
                      className="rounded-md border border-slate-700 bg-slate-800 px-2 py-1 text-slate-200 hover:border-emerald-500"
                    >
                      🛡️ Escudo
                    </button>
                    <button
                      type="button"
                      onClick={() => handleLoadDemo('tower3d')}
                      className="rounded-md border border-sky-500/40 bg-sky-500/15 px-2 py-1 text-sky-200"
                    >
                      🗼 Torre 3D
                    </button>
                  </div>
                </div>

                <label className="flex cursor-pointer flex-col items-center justify-center rounded-xl border-2 border-dashed border-emerald-500/50 bg-emerald-950/20 p-5 text-center transition hover:border-emerald-400 hover:bg-emerald-950/30">
                  <Upload className="h-7 w-7 text-emerald-400" />
                  <span className="mt-1.5 text-sm font-bold text-white">
                    {lang === 'es'
                      ? 'Sube tu Imagen 2D (Castillo, Casa, Personaje) o Modelo .OBJ / .GLB'
                      : 'Upload 2D Image (Castle, House, Character) or .OBJ / .GLB'}
                  </span>
                  <span className="mt-0.5 text-xs text-slate-400">
                    {lang === 'es'
                      ? '100% gratis y privado en tu navegador • Luego recorta abajo solo lo que quieres construir'
                      : '100% free & private • Crop below to isolate your subject'}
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
              </div>

              {/* Recortador visual + Borrador de nubes/árboles */}
              {settings.mode !== 'mesh_3d' && (
                <ImageCropEditor
                  sourceImage={sourceImageState}
                  crop={crop}
                  onChangeCrop={(nextCrop) => {
                    setCrop(nextCrop);
                    cachedRawDepthRef.current = null;
                    setHasActiveAiDepth(false);
                    const src = sourceImageRef.current;
                    if (src) {
                      const sw =
                        ('naturalWidth' in src && src.naturalWidth ? src.naturalWidth : src.width) *
                        nextCrop.w;
                      const sh =
                        ('naturalHeight' in src && src.naturalHeight
                          ? src.naturalHeight
                          : src.height) * nextCrop.h;
                      const maxH = getVersionMeta(settings.mcVersion).maxHeight;
                      const nextH = Math.max(
                        12,
                        Math.min(maxH, Math.round((settings.targetWidth * sh) / Math.max(1, sw)))
                      );
                      const nextSet = { ...settings, targetHeight: nextH };
                      setSettings(nextSet);
                      recomputeCurrentSource(nextSet, nextCrop);
                    }
                  }}
                  eraseMaskCanvas={eraseMaskCanvas}
                  onEraseMaskUpdated={(m) => {
                    setEraseMaskCanvas(m);
                    recomputeCurrentSource(settings, crop, m);
                  }}
                  lang={lang}
                />
              )}
            </div>

            {/* Columna derecha: Tipo de obra, Versión, Tamaño, Limpieza de cielo/luz y botón a Vista Final */}
            <div className="space-y-4 lg:col-span-5">
              <div className="rounded-xl border border-slate-800 bg-slate-900/70 p-4 space-y-3">
                <h3 className="text-xs font-bold uppercase tracking-wider text-emerald-400">
                  {lang === 'es' ? '1. ¿Qué aparece en tu imagen?' : '1. What is in your photo?'}
                </h3>

                <div className="grid grid-cols-2 gap-2">
                  {(
                    [
                      { id: 'castle', es: '🏰 Castillo / Fortaleza', en: '🏰 Castle / Fortress', subEs: 'Multi-torre + chapiteles cónicos', subEn: 'Multi-tower + conical spires' },
                      { id: 'house', es: '🏡 Casa / Edificio 3D', en: '🏡 House / Building 3D', subEs: '4 paredes + tejado + hueco', subEn: '4 walls + roof + hollow' },
                      { id: 'statue', es: '🗿 Estatua / Personaje', en: '🗿 Statue / Character', subEs: 'Volumen 3D redondeado', subEn: 'Rounded 3D volume' },
                      { id: 'terrain', es: '⛰️ Terreno / Paisaje', en: '⛰️ Terrain / Diorama', subEs: 'Relieve vertical 3D', subEn: 'Vertical 3D relief' },
                      { id: 'mural', es: '🖼️ Mural Plano 2D', en: '🖼️ Flat 2D Mural', subEs: 'Pared de 1 bloque', subEn: '1-block wall' }
                    ] as const
                  ).map((item) => {
                    const active = settings.archetype === item.id;
                    return (
                      <button
                        key={item.id}
                        type="button"
                        onClick={() => handleSelectArchetype(item.id)}
                        className={`rounded-xl border p-2.5 text-left transition ${
                          active
                            ? 'border-emerald-500 bg-emerald-500/20 text-white'
                            : 'border-slate-800 bg-slate-950/70 text-slate-300 hover:border-slate-700'
                        }`}
                      >
                        <div className="text-xs font-bold">{lang === 'es' ? item.es : item.en}</div>
                        <div className="text-[10px] text-slate-400">
                          {lang === 'es' ? item.subEs : item.subEn}
                        </div>
                      </button>
                    );
                  })}
                </div>

                {/* Selector de versión con explicación de qué bloques existen */}
                <div className="rounded-lg border border-slate-800 bg-slate-950/70 p-2.5 text-xs space-y-1">
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-semibold text-slate-300">
                      {lang === 'es' ? 'Tu versión de Minecraft:' : 'Your Minecraft version:'}
                    </span>
                    <select
                      value={settings.mcVersion}
                      onChange={(e) => handleVersionChange(e.target.value as MinecraftVersion)}
                      className="rounded-md border border-slate-700 bg-slate-900 px-2 py-1 text-xs font-bold text-emerald-300"
                    >
                      {MINECRAFT_VERSIONS.map((v) => (
                        <option key={v.version} value={v.version}>
                          {lang === 'es' ? v.labelEs : v.labelEn}
                        </option>
                      ))}
                    </select>
                  </div>
                  <p className="text-[11px] text-slate-400">
                    {lang === 'es' ? versionMeta.notesEs : versionMeta.notesEn}
                  </p>
                </div>

                {/* Escalas rápidas + deslizadores */}
                <div className="space-y-2 text-xs">
                  <div className="flex flex-wrap items-center gap-1.5">
                    <span className="text-slate-400">{lang === 'es' ? 'Escala:' : 'Scale:'}</span>
                    {[
                      { label: 'Compacto (56)', w: 56, d: 22 },
                      { label: 'Detallado (96)', w: 96, d: 34 },
                      { label: 'Épico (144)', w: 144, d: 46 }
                    ].map((presetSize) => (
                      <button
                        key={presetSize.w}
                        type="button"
                        onClick={() => {
                          const src = sourceImageRef.current;
                          let nextH = presetSize.w;
                          if (src) {
                            const sw =
                              ('naturalWidth' in src && src.naturalWidth ? src.naturalWidth : src.width) *
                              crop.w;
                            const sh =
                              ('naturalHeight' in src && src.naturalHeight
                                ? src.naturalHeight
                                : src.height) * crop.h;
                            nextH = Math.max(
                              12,
                              Math.min(versionMeta.maxHeight, Math.round((presetSize.w * sh) / Math.max(1, sw)))
                            );
                          }
                          handleUpdateSettings({
                            ...settings,
                            targetWidth: presetSize.w,
                            targetHeight: nextH,
                            targetDepth: presetSize.d
                          });
                        }}
                        className="rounded-md border border-slate-700 bg-slate-800 px-2 py-1 text-[11px] font-semibold text-slate-200 hover:border-emerald-500"
                      >
                        {presetSize.label}
                      </button>
                    ))}
                  </div>

                  <div>
                    <div className="flex justify-between">
                      <span>{lang === 'es' ? 'Ancho (X):' : 'Width (X):'}</span>
                      <span className="font-mono font-bold text-emerald-300">{settings.targetWidth} blq</span>
                    </div>
                    <input
                      type="range"
                      min={16}
                      max={192}
                      step={4}
                      value={settings.targetWidth}
                      onChange={(e) =>
                        handleUpdateSettings({ ...settings, targetWidth: Number(e.target.value) })
                      }
                      className="w-full accent-emerald-500"
                    />
                  </div>

                  <div>
                    <div className="flex justify-between">
                      <span>
                        {lang === 'es'
                          ? `Altura (Y, máx ${versionMeta.maxHeight}):`
                          : `Height (Y, max ${versionMeta.maxHeight}):`}
                      </span>
                      <span className="font-mono font-bold text-emerald-300">{settings.targetHeight} blq</span>
                    </div>
                    <input
                      type="range"
                      min={16}
                      max={versionMeta.maxHeight}
                      step={4}
                      value={settings.targetHeight}
                      onChange={(e) =>
                        handleUpdateSettings({ ...settings, targetHeight: Number(e.target.value) })
                      }
                      className="w-full accent-emerald-500"
                    />
                  </div>

                  {settings.mode !== 'wall_2d' && settings.mode !== 'floor_2d' && (
                    <div>
                      <div className="flex justify-between">
                        <span>{lang === 'es' ? 'Profundidad 3D (Z):' : '3D Depth (Z):'}</span>
                        <span className="font-mono font-bold text-emerald-300">{settings.targetDepth} blq</span>
                      </div>
                      <input
                        type="range"
                        min={8}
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
                </div>

                {/* Filtros anti-cielo nublado y corrección de luces nocturnas */}
                <div className="space-y-1.5 rounded-lg border border-slate-800 bg-slate-950/70 p-2.5 text-xs">
                  <label className="flex items-center justify-between">
                    <span className="text-slate-200">
                      {lang === 'es' ? 'Eliminar cielo y nubes automáticamente' : 'Smart cloudy sky removal'}
                    </span>
                    <input
                      type="checkbox"
                      checked={settings.smartSkyRemoval}
                      onChange={(e) =>
                        handleUpdateSettings({ ...settings, smartSkyRemoval: e.target.checked })
                      }
                      className="h-4 w-4 accent-emerald-500"
                    />
                  </label>
                  <label className="flex items-center justify-between">
                    <span className="text-slate-200">
                      {lang === 'es' ? 'Corregir luces naranjas/nocturnas en piedra' : 'Fix night/sunset warm light tint'}
                    </span>
                    <input
                      type="checkbox"
                      checked={settings.nightColorCorrection}
                      onChange={(e) =>
                        handleUpdateSettings({ ...settings, nightColorCorrection: e.target.checked })
                      }
                      className="h-4 w-4 accent-emerald-500"
                    />
                  </label>
                  <label className="flex items-center justify-between">
                    <span className="text-slate-200">
                      {lang === 'es' ? 'Vaciar interior oculto (Hollowing Survival)' : 'Hollow interior for Survival'}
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
                </div>

                {/* Botón opcional IA Depth-Anything gratis + Botón grande ir al Paso 2 */}
                <div className="space-y-2 pt-1">
                  {settings.mode !== 'mesh_3d' && (
                    <button
                      type="button"
                      disabled={Boolean(aiDepthBusy)}
                      onClick={handleRunBrowserDepthAi}
                      className="flex w-full items-center justify-center gap-1.5 rounded-xl border border-sky-400/50 bg-sky-500/15 px-3 py-2 text-xs font-bold text-sky-200 hover:bg-sky-500/25 disabled:opacity-60"
                    >
                      <Wand2 className="h-4 w-4" />
                      {aiDepthBusy
                        ? aiDepthBusy
                        : hasActiveAiDepth
                        ? lang === 'es'
                          ? '✓ Profundidad IA 3D Aplicada'
                          : '✓ AI 3D Depth Applied'
                        : lang === 'es'
                        ? '✨ Mejorar Profundidad 3D con IA (Gratis)'
                        : '✨ Enhance 3D Depth with Free AI'}
                    </button>
                  )}

                  {APP_CONFIG.aiWorkerEndpoint && lastUploadedPhotoFileRef.current && (
                    <button
                      type="button"
                      onClick={() => handleRunPhase2Ai('standard_trellis')}
                      className="flex w-full items-center justify-center gap-1.5 rounded-xl border border-amber-400/40 bg-amber-500/15 px-3 py-2 text-xs font-bold text-amber-200"
                    >
                      <Sparkles className="h-4 w-4" />
                      Cloud TRELLIS 360° (1 cr)
                    </button>
                  )}

                  <button
                    type="button"
                    disabled={busy || !grid}
                    onClick={() => setStep('preview')}
                    className="flex w-full items-center justify-center gap-2 rounded-xl bg-emerald-500 px-4 py-3 text-sm font-extrabold text-slate-950 shadow-lg shadow-emerald-500/20 hover:bg-emerald-400 disabled:opacity-50"
                  >
                    <span>
                      {busy
                        ? lang === 'es'
                          ? 'Calculando modelo 3D...'
                          : 'Building 3D preview...'
                        : lang === 'es'
                        ? 'Ver Cómo Quedará Terminado (Paso 2)'
                        : 'Preview Finished Build (Step 2)'}
                    </span>
                    <ArrowRight className="h-4 w-4" />
                  </button>
                </div>
              </div>
            </div>
          </div>
        )}

        {/* ================= PASO 2: PANTALLA DE RESULTADO FINAL Y DECORADO SUGERIDO ================= */}
        {step === 'preview' && grid && (
          <FinalPreviewScreen
            grid={grid}
            atlas={atlas}
            textureMode={textureMode}
            onToggleTextureMode={handleToggleTextureMode}
            settings={settings}
            onChangeSettings={handleUpdateSettings}
            onChangeDecorations={(nextDec: DecorationOptions) =>
              setSettings((prev) => ({ ...prev, decorations: nextDec }))
            }
            croppedPreviewUrl={croppedPreviewUrl}
            aiDepthBusy={aiDepthBusy}
            hasActiveAiDepth={hasActiveAiDepth}
            onRunAiDepth={handleRunBrowserDepthAi}
            onBackToScan={() => setStep('scan')}
            onApproveToBuild={() => {
              setCurrentSlice(0);
              setCutMode3D('up_to_slice');
              setStep('build');
            }}
            lang={lang}
          />
        )}

        {/* ================= PASO 3: TALLER DE CONSTRUCCIÓN CAPA POR CAPA ================= */}
        {step === 'build' && grid && (
          <div className="grid grid-cols-1 gap-4 lg:grid-cols-12">
            {/* Panel lateral izquierdo: Materiales disponibles + Ajustes rápidos de dithering */}
            <div className="space-y-4 lg:col-span-4">
              <PaletteConfigurator
                settings={settings}
                onChangeSettings={handleUpdateSettings}
                atlas={atlas}
                isPro={entitlements.isProLifetime}
                onUploadResourcePack={async (file) => {
                  const res = await loadLocalResourcePackZip(file);
                  setAtlas(res.atlas);
                  setTextureMode('custom_zip');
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

              <div className="rounded-xl border border-slate-800 bg-slate-900/60 p-3.5 text-xs space-y-2">
                <div className="flex items-center justify-between">
                  <span className="font-bold text-slate-200">
                    {lang === 'es' ? 'Ajustes de texturas y difusión' : 'Texture & dithering'}
                  </span>
                  <button
                    type="button"
                    onClick={() =>
                      handleToggleTextureMode(textureMode === 'vanilla_cdn' ? 'cc0_safe' : 'vanilla_cdn')
                    }
                    className="rounded border border-emerald-500/40 bg-emerald-500/15 px-2 py-0.5 text-[11px] font-semibold text-emerald-300"
                  >
                    {textureMode === 'vanilla_cdn' ? 'Vanilla Reales' : 'CC0 Seguras'}
                  </button>
                </div>
                <div className="grid grid-cols-2 gap-2">
                  <select
                    value={settings.dither}
                    onChange={(e) =>
                      handleUpdateSettings({ ...settings, dither: e.target.value as DitherMode })
                    }
                    className="rounded-lg border border-slate-700 bg-slate-950 px-2 py-1 text-xs text-slate-200"
                  >
                    <option value="none">{lang === 'es' ? 'Sin Dithering' : 'No Dithering'}</option>
                    <option value="floyd-steinberg">Floyd-Steinberg</option>
                    <option value="atkinson">Atkinson</option>
                  </select>
                  <select
                    value={settings.maxTextureNoise}
                    onChange={(e) =>
                      handleUpdateSettings({
                        ...settings,
                        maxTextureNoise: Number(e.target.value) as 1 | 2 | 3
                      })
                    }
                    className="rounded-lg border border-slate-700 bg-slate-950 px-2 py-1 text-xs text-slate-200"
                  >
                    <option value={1}>{lang === 'es' ? 'Solo lisos' : 'Smooth only'}</option>
                    <option value={2}>{lang === 'es' ? 'Equilibrado' : 'Balanced'}</option>
                    <option value={3}>{lang === 'es' ? 'Todos' : 'All'}</option>
                  </select>
                </div>
              </div>
            </div>

            {/* Área principal derecha: Controlador de capas + Plano 2D Milimetrado + Visor 3D + Checklist */}
            <div className="space-y-4 lg:col-span-8">
              <div className="rounded-xl border border-slate-800 bg-slate-900/75 p-3.5 space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <Box className="h-5 w-5 text-emerald-400" />
                    <div>
                      <span className="text-sm font-extrabold text-white">
                        {lang === 'es' ? 'Construir Capa' : 'Build Layer'}{' '}
                        <span className="text-emerald-400">
                          {sliceAxis.toUpperCase()} = {currentSlice + 1} / {maxSlice + 1}
                        </span>
                      </span>
                      <span className="ml-2 text-xs text-slate-400">
                        ({grid.sizeX}×{grid.sizeY}×{grid.sizeZ} • {grid.nonAirCount.toLocaleString()} blq)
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
                        {ax === 'y' ? (lang === 'es' ? 'Pisos Y' : 'Layer Y') : ax === 'z' ? 'Corte Z' : 'Corte X'}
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
                          ? 'Capa Lista'
                          : 'Done'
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
                      ? 'Tu coordenada inicial en Minecraft:'
                      : 'Starting coordinate in Minecraft:'}
                  </span>
                  <div className="flex items-center gap-2">
                    {(['x', 'y', 'z'] as const).map((coordKey) => (
                      <label key={coordKey} className="inline-flex items-center gap-1">
                        <span className="font-mono uppercase text-slate-400">{coordKey}:</span>
                        <input
                          type="number"
                          min={coordKey === 'y' ? versionMeta.minY : -30000000}
                          max={coordKey === 'y' ? versionMeta.maxY : 30000000}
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

              <div className="grid min-h-[450px] grid-cols-1 gap-4 xl:grid-cols-2">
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
                  lightingPreset="day"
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
                  setBaseGrid((g) => (g ? applyBlockReskin(g, fromId, toId) : g))
                }
                lang={lang}
              />
            </div>
          </div>
        )}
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
