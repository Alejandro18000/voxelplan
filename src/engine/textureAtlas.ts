import { unzipSync } from 'fflate';
import { BLOCK_CATALOG } from '../data/blocks';
import { clampByte } from './colorScience';
import type { BlockDefinition, TextureSourceMode } from '../types/project';

const TILE_SIZE = 16;
const ATLAS_COLS = 16;
const VANILLA_CACHE_DB = 'voxelplan_textures_v2';
const VANILLA_CACHE_KEY = 'atlas_misode_v2';

// Repositorios públicos verificados (200 OK + CORS) para texturas reales de Minecraft
const VANILLA_CDN_BASES = [
  'https://raw.githubusercontent.com/misode/mcmeta/assets/assets/minecraft/textures/block/',
  'https://raw.githubusercontent.com/InventivetalentDev/minecraft-assets/1.21.4/assets/minecraft/textures/block/'
];

export interface BlockAtlasResult {
  sourceMode: TextureSourceMode;
  canvas: HTMLCanvasElement;
  tileSize: number;
  cols: number;
  rows: number;
  uvByBlockId: Map<string, { u0: number; v0: number; u1: number; v1: number; col: number; row: number }>;
  tileDataUrls: Map<string, string>;
  realTextureCount: number;
}

function seededNoise(seed: number, x: number, y: number): number {
  let h = seed ^ (x * 374761393) ^ (y * 668265263);
  h = (h ^ (h >> 13)) * 1274126177;
  return ((h ^ (h >> 16)) >>> 0) / 4294967295;
}

function drawProceduralTile(ctx: CanvasRenderingContext2D, block: BlockDefinition, ox: number, oy: number) {
  const [r, g, b] = block.sideRgb;
  let seed = 0;
  for (let i = 0; i < block.id.length; i++) {
    seed = (seed * 31 + block.id.charCodeAt(i)) | 0;
  }

  // Patrones especiales para elementos decorativos (farol, antorcha, estandarte, hojas)
  if (block.pattern === 'lantern') {
    ctx.fillStyle = '#1e293b';
    ctx.fillRect(ox + 4, oy + 2, 8, 12);
    ctx.fillStyle = '#f59e0b';
    ctx.fillRect(ox + 5, oy + 5, 6, 7);
    ctx.fillStyle = '#fef08a';
    ctx.fillRect(ox + 6, oy + 6, 4, 5);
    ctx.fillStyle = '#475569';
    ctx.fillRect(ox + 6, oy + 0, 4, 2);
    return;
  }
  if (block.pattern === 'torch') {
    ctx.fillStyle = '#78350f';
    ctx.fillRect(ox + 7, oy + 6, 2, 10);
    ctx.fillStyle = '#f97316';
    ctx.fillRect(ox + 6, oy + 3, 4, 4);
    ctx.fillStyle = '#fef08a';
    ctx.fillRect(ox + 7, oy + 4, 2, 2);
    return;
  }
  if (block.pattern === 'banner') {
    ctx.fillStyle = '#78350f';
    ctx.fillRect(ox + 7, oy + 1, 2, 15);
    ctx.fillStyle = '#dc2626';
    ctx.fillRect(ox + 3, oy + 2, 10, 10);
    ctx.fillStyle = '#facc15';
    ctx.fillRect(ox + 6, oy + 4, 4, 4);
    return;
  }

  for (let y = 0; y < TILE_SIZE; y++) {
    for (let x = 0; x < TILE_SIZE; x++) {
      let delta = 0;
      const n = seededNoise(seed, x, y);

      switch (block.pattern) {
        case 'smooth':
          delta = (n - 0.5) * 8;
          break;
        case 'wool':
          delta = ((x + y) % 2 === 0 ? 5 : -5) + (n - 0.5) * 14;
          break;
        case 'planks': {
          const plankRow = y % 4 === 0;
          const joint = x === ((Math.floor(y / 4) * 7) % 16);
          delta = plankRow || joint ? -22 : (n - 0.5) * 12 + Math.sin(x * 0.6) * 4;
          break;
        }
        case 'bricks': {
          const row = Math.floor(y / 4);
          const isMortarY = y % 4 === 0;
          const isMortarX = (x + (row % 2) * 4) % 8 === 0;
          delta = isMortarY || isMortarX ? -28 : (n - 0.5) * 14;
          break;
        }
        case 'cobble':
          delta = ((x * y + x) % 5 === 0 ? -24 : 8) + (n - 0.5) * 26;
          break;
        case 'striped':
          delta = (y % 3 === 0 ? 10 : -6) + (n - 0.5) * 8;
          break;
        case 'crystalline':
          delta = (((x + y) % 5 === 0 || (x - y + 16) % 6 === 0) ? 18 : -8) + (n - 0.5) * 12;
          break;
        case 'ore':
          delta = n > 0.82 ? 32 : (n - 0.5) * 16;
          break;
        case 'leaves':
          delta = n > 0.72 ? 20 : n < 0.24 ? -28 : (n - 0.5) * 16;
          break;
        case 'glass': {
          const border = x === 0 || y === 0 || x === 15 || y === 15;
          const streak = x + y === 5 || x + y === 6 || x + y === 10;
          delta = border ? 24 : streak ? 35 : -6;
          break;
        }
        case 'noisy':
        default:
          delta = (n - 0.5) * 24;
          break;
      }

      const pr = clampByte(r + delta);
      const pg = clampByte(g + delta);
      const pb = clampByte(b + delta);
      const alpha = block.translucent ? (x === 0 || y === 0 || x === 15 || y === 15 ? 0.92 : 0.55) : 1;

      ctx.fillStyle = `rgba(${pr},${pg},${pb},${alpha})`;
      ctx.fillRect(ox + x, oy + y, 1, 1);
    }
  }
}

function drawTintedImageToMini(
  miniCtx: CanvasRenderingContext2D,
  img: HTMLImageElement,
  tint?: [number, number, number]
) {
  miniCtx.clearRect(0, 0, TILE_SIZE, TILE_SIZE);
  // Algunas texturas vanilla son animadas verticales (ej. sea_lantern 16x80): recortamos el primer fotograma cuadrado
  const srcSide = Math.min(img.naturalWidth || img.width, img.naturalHeight || img.height);
  miniCtx.drawImage(img, 0, 0, srcSide, srcSide, 0, 0, TILE_SIZE, TILE_SIZE);

  if (tint) {
    const id = miniCtx.getImageData(0, 0, TILE_SIZE, TILE_SIZE);
    const [tr, tg, tb] = tint;
    for (let i = 0; i < id.data.length; i += 4) {
      id.data[i] = Math.round((id.data[i] * tr) / 255);
      id.data[i + 1] = Math.round((id.data[i + 1] * tg) / 255);
      id.data[i + 2] = Math.round((id.data[i + 2] * tb) / 255);
      if (id.data[i + 3] < 40) {
        // Relleno oscuro sutil en huecos de hojas para solidez visual en 3D
        id.data[i] = Math.round(tr * 0.25);
        id.data[i + 1] = Math.round(tg * 0.25);
        id.data[i + 2] = Math.round(tb * 0.25);
        id.data[i + 3] = 255;
      }
    }
    miniCtx.putImageData(id, 0, 0);
  }
}

function buildAtlasFromOverrides(
  sourceMode: TextureSourceMode,
  overrides?: Map<string, HTMLImageElement>
): BlockAtlasResult {
  const rows = Math.ceil(BLOCK_CATALOG.length / ATLAS_COLS);
  const canvas = document.createElement('canvas');
  canvas.width = ATLAS_COLS * TILE_SIZE;
  canvas.height = rows * TILE_SIZE;

  const ctx = canvas.getContext('2d')!;
  ctx.imageSmoothingEnabled = false;

  const uvByBlockId = new Map<string, { u0: number; v0: number; u1: number; v1: number; col: number; row: number }>();
  const tileDataUrls = new Map<string, string>();

  const mini = document.createElement('canvas');
  mini.width = TILE_SIZE;
  mini.height = TILE_SIZE;
  const miniCtx = mini.getContext('2d')!;
  miniCtx.imageSmoothingEnabled = false;

  let realCount = 0;

  BLOCK_CATALOG.forEach((block, idx) => {
    const col = idx % ATLAS_COLS;
    const row = Math.floor(idx / ATLAS_COLS);
    const ox = col * TILE_SIZE;
    const oy = row * TILE_SIZE;

    miniCtx.clearRect(0, 0, TILE_SIZE, TILE_SIZE);
    const overrideImg = overrides?.get(block.id);
    if (overrideImg) {
      drawTintedImageToMini(miniCtx, overrideImg, block.biomeTint);
      realCount++;
    } else {
      drawProceduralTile(miniCtx, block, 0, 0);
    }

    ctx.drawImage(mini, ox, oy);
    tileDataUrls.set(block.id, mini.toDataURL('image/png'));

    uvByBlockId.set(block.id, {
      u0: ox / canvas.width,
      v0: 1 - (oy + TILE_SIZE) / canvas.height,
      u1: (ox + TILE_SIZE) / canvas.width,
      v1: 1 - oy / canvas.height,
      col,
      row
    });
  });

  return {
    sourceMode,
    canvas,
    tileSize: TILE_SIZE,
    cols: ATLAS_COLS,
    rows,
    uvByBlockId,
    tileDataUrls,
    realTextureCount: realCount
  };
}

let cachedCc0Atlas: BlockAtlasResult | null = null;
let cachedVanillaAtlas: BlockAtlasResult | null = null;

export function getOrCreateBlockAtlas(customOverrides?: Map<string, HTMLImageElement>): BlockAtlasResult {
  if (customOverrides) {
    return buildAtlasFromOverrides('custom_zip', customOverrides);
  }
  if (!cachedCc0Atlas) {
    cachedCc0Atlas = buildAtlasFromOverrides('cc0_safe');
  }
  return cachedCc0Atlas;
}

// Caché ligera en IndexedDB para el atlas de texturas reales Vanilla
function openTexCacheDb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open(VANILLA_CACHE_DB, 1);
    req.onupgradeneeded = () => {
      if (!req.result.objectStoreNames.contains('blobs')) {
        req.result.createObjectStore('blobs');
      }
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

async function readCachedVanillaAtlasCanvas(): Promise<HTMLImageElement | null> {
  try {
    const db = await openTexCacheDb();
    const blob: Blob | undefined = await new Promise((resolve) => {
      const tx = db.transaction('blobs', 'readonly');
      const req = tx.objectStore('blobs').get(VANILLA_CACHE_KEY);
      req.onsuccess = () => resolve(req.result as Blob | undefined);
      req.onerror = () => resolve(undefined);
    });
    if (!blob) return null;
    const url = URL.createObjectURL(blob);
    return await new Promise((resolve) => {
      const img = new Image();
      img.onload = () => {
        URL.revokeObjectURL(url);
        resolve(img);
      };
      img.onerror = () => {
        URL.revokeObjectURL(url);
        resolve(null);
      };
      img.src = url;
    });
  } catch {
    return null;
  }
}

async function writeCachedVanillaAtlasCanvas(canvas: HTMLCanvasElement): Promise<void> {
  try {
    const blob: Blob | null = await new Promise((res) => canvas.toBlob((b) => res(b), 'image/png'));
    if (!blob) return;
    const db = await openTexCacheDb();
    await new Promise<void>((resolve) => {
      const tx = db.transaction('blobs', 'readwrite');
      tx.objectStore('blobs').put(blob, VANILLA_CACHE_KEY);
      tx.oncomplete = () => resolve();
      tx.onerror = () => resolve();
    });
  } catch {
    // Silencioso si IndexedDB está restringido
  }
}

function loadCorsImage(url: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error(`No se pudo cargar ${url}`));
    img.src = url;
  });
}

async function fetchVanillaTextureForBlock(block: BlockDefinition): Promise<HTMLImageElement | null> {
  if (block.category === 'drops_2026' || block.pattern === 'banner') return null;
  const stem = block.textureName || block.id.replace('minecraft:', '');

  for (const base of VANILLA_CDN_BASES) {
    try {
      return await loadCorsImage(`${base}${stem}.png`);
    } catch {
      // Intenta el siguiente espejo
    }
  }
  return null;
}

/**
 * Carga las texturas reales de Minecraft 16×16 directamente desde repositorios públicos verificados
 * (misode/mcmeta y InventivetalentDev/minecraft-assets) con caché local en IndexedDB.
 */
export async function loadVanillaTextureAtlas(
  onProgress?: (loaded: number, total: number) => void
): Promise<BlockAtlasResult> {
  if (cachedVanillaAtlas) return cachedVanillaAtlas;

  const expectedRows = Math.ceil(BLOCK_CATALOG.length / ATLAS_COLS);
  const expectedH = expectedRows * TILE_SIZE;
  const expectedW = ATLAS_COLS * TILE_SIZE;

  // 1. Intentar lectura instantánea desde caché local IndexedDB
  const cachedImg = await readCachedVanillaAtlasCanvas();
  if (cachedImg && cachedImg.width === expectedW && cachedImg.height === expectedH) {
    const canvas = document.createElement('canvas');
    canvas.width = expectedW;
    canvas.height = expectedH;
    const ctx = canvas.getContext('2d')!;
    ctx.imageSmoothingEnabled = false;
    ctx.drawImage(cachedImg, 0, 0);

    const uvByBlockId = new Map<string, { u0: number; v0: number; u1: number; v1: number; col: number; row: number }>();
    const tileDataUrls = new Map<string, string>();
    const mini = document.createElement('canvas');
    mini.width = TILE_SIZE;
    mini.height = TILE_SIZE;
    const mCtx = mini.getContext('2d')!;

    BLOCK_CATALOG.forEach((block, idx) => {
      const col = idx % ATLAS_COLS;
      const row = Math.floor(idx / ATLAS_COLS);
      const ox = col * TILE_SIZE;
      const oy = row * TILE_SIZE;
      mCtx.clearRect(0, 0, TILE_SIZE, TILE_SIZE);
      mCtx.drawImage(canvas, ox, oy, TILE_SIZE, TILE_SIZE, 0, 0, TILE_SIZE, TILE_SIZE);
      tileDataUrls.set(block.id, mini.toDataURL('image/png'));
      uvByBlockId.set(block.id, {
        u0: ox / canvas.width,
        v0: 1 - (oy + TILE_SIZE) / canvas.height,
        u1: (ox + TILE_SIZE) / canvas.width,
        v1: 1 - oy / canvas.height,
        col,
        row
      });
    });

    cachedVanillaAtlas = {
      sourceMode: 'vanilla_cdn',
      canvas,
      tileSize: TILE_SIZE,
      cols: ATLAS_COLS,
      rows: expectedRows,
      uvByBlockId,
      tileDataUrls,
      realTextureCount: BLOCK_CATALOG.length
    };
    return cachedVanillaAtlas;
  }

  // 2. Descarga en paralelo por lotes (sin saturar conexiones móviles)
  const overrides = new Map<string, HTMLImageElement>();
  const batchSize = 18;
  let completed = 0;

  for (let i = 0; i < BLOCK_CATALOG.length; i += batchSize) {
    const slice = BLOCK_CATALOG.slice(i, i + batchSize);
    const results = await Promise.all(
      slice.map(async (b) => ({ id: b.id, img: await fetchVanillaTextureForBlock(b) }))
    );
    for (const r of results) {
      if (r.img) overrides.set(r.id, r.img);
    }
    completed += slice.length;
    onProgress?.(completed, BLOCK_CATALOG.length);
  }

  const atlas = buildAtlasFromOverrides('vanilla_cdn', overrides);
  if (atlas.realTextureCount >= 20) {
    cachedVanillaAtlas = atlas;
    writeCachedVanillaAtlasCanvas(atlas.canvas);
  }
  return atlas;
}

export async function loadLocalResourcePackZip(file: File): Promise<{
  atlas: BlockAtlasResult;
  matchedCount: number;
}> {
  const buf = new Uint8Array(await file.arrayBuffer());
  const entries = unzipSync(buf);
  const overrides = new Map<string, HTMLImageElement>();

  const loadImage = (bytes: Uint8Array): Promise<HTMLImageElement> =>
    new Promise((resolve, reject) => {
      const blob = new Blob([bytes as unknown as BlobPart], { type: 'image/png' });
      const url = URL.createObjectURL(blob);
      const img = new Image();
      img.onload = () => {
        URL.revokeObjectURL(url);
        resolve(img);
      };
      img.onerror = (e) => {
        URL.revokeObjectURL(url);
        reject(e);
      };
      img.src = url;
    });

  const entryKeys = Object.keys(entries);
  for (const block of BLOCK_CATALOG) {
    const shortName = block.textureName || block.id.replace('minecraft:', '');
    const candidate = entryKeys.find(
      (k) =>
        k.endsWith(`/${shortName}.png`) ||
        k.endsWith(`/${shortName}_top.png`) ||
        k === `${shortName}.png`
    );
    if (candidate && entries[candidate]) {
      try {
        const img = await loadImage(entries[candidate]);
        overrides.set(block.id, img);
      } catch {
        // Conserva respaldo procedural
      }
    }
  }

  return {
    atlas: buildAtlasFromOverrides('custom_zip', overrides),
    matchedCount: overrides.size
  };
}
