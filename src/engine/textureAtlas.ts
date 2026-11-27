import { unzipSync } from 'fflate';
import { BLOCK_CATALOG } from '../data/blocks';
import { clampByte } from './colorScience';
import type { BlockDefinition } from '../types/project';

const TILE_SIZE = 16;
const ATLAS_COLS = 16;

export interface BlockAtlasResult {
  canvas: HTMLCanvasElement;
  tileSize: number;
  cols: number;
  rows: number;
  uvByBlockId: Map<string, { u0: number; v0: number; u1: number; v1: number; col: number; row: number }>;
  tileDataUrls: Map<string, string>;
}

/** Generador determinista simple para patrones pixel-art estilizados 100% libres de copyright (CC0) */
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
          const joint = (x === ((Math.floor(y / 4) * 7) % 16));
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

let cachedAtlas: BlockAtlasResult | null = null;

/**
 * Construye un único Atlas <= 512x512 px con todas las texturas estilizadas propias
 * o sobrescritas localmente por un paquete de texturas .zip del usuario.
 */
export function getOrCreateBlockAtlas(customOverrides?: Map<string, HTMLImageElement>): BlockAtlasResult {
  if (cachedAtlas && !customOverrides) {
    return cachedAtlas;
  }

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

  BLOCK_CATALOG.forEach((block, idx) => {
    const col = idx % ATLAS_COLS;
    const row = Math.floor(idx / ATLAS_COLS);
    const ox = col * TILE_SIZE;
    const oy = row * TILE_SIZE;

    miniCtx.clearRect(0, 0, TILE_SIZE, TILE_SIZE);
    const overrideImg = customOverrides?.get(block.id);
    if (overrideImg) {
      miniCtx.drawImage(overrideImg, 0, 0, TILE_SIZE, TILE_SIZE);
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

  const result: BlockAtlasResult = {
    canvas,
    tileSize: TILE_SIZE,
    cols: ATLAS_COLS,
    rows,
    uvByBlockId,
    tileDataUrls
  };

  if (!customOverrides) {
    cachedAtlas = result;
  }
  return result;
}

/**
 * Permite al usuario cargar localmente en su propio dispositivo un Resource Pack .zip
 * (función Pro legal: cero redistribución de texturas oficiales).
 */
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
    const shortName = block.id.replace('minecraft:', '');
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
        // Ignora PNG corrupto individual y conserva textura procedural
      }
    }
  }

  return {
    atlas: getOrCreateBlockAtlas(overrides),
    matchedCount: overrides.size
  };
}
