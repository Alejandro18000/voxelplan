import { BLOCK_CATALOG, BLOCK_MAP, SOLID_PALETTE_BLOCKS, isVersionSupported } from '../data/blocks';
import { blendGlassOverOpaque, ciede2000, clampByte, rgbToLab } from './colorScience';
import type {
  BlockDefinition,
  LabColor,
  MaterialCountItem,
  SubstitutionSuggestion,
  VoxelBuildSettings,
  VoxelGridSerialized
} from '../types/project';

export interface ImageInputPayload {
  width: number;
  height: number;
  rgba: Uint8ClampedArray; // width * height * 4
  /** Mapa de profundidad opcional [0..255] generado por IA Depth-Anything V2 en navegador */
  depthMap?: Uint8Array;
}

export interface TriangleMeshPayload {
  positions: Float32Array;
  colors: Uint8Array;
}

interface GlassCombo {
  backBlock: BlockDefinition;
  glassBlock: BlockDefinition;
  lab: LabColor;
}

function getEligibleBlocks(settings: VoxelBuildSettings): BlockDefinition[] {
  const allowedSet = new Set(settings.allowedBlockIds);
  let list = SOLID_PALETTE_BLOCKS.filter(
    (b) =>
      isVersionSupported(b.minVersion, settings.mcVersion) &&
      allowedSet.has(b.id) &&
      b.noiseLevel <= settings.maxTextureNoise &&
      !b.translucent
  );
  if (list.length === 0) {
    list = SOLID_PALETTE_BLOCKS.filter((b) => b.category === 'concrete' || b.category === 'stone').slice(0, 16);
  }
  return list;
}

function findBestBlock(
  targetLab: LabColor,
  candidates: BlockDefinition[],
  useTopFace: boolean,
  balancingSeed: number,
  enableBalancing: boolean
): { block: BlockDefinition; deltaE: number } {
  let best = candidates[0];
  let bestDe = Infinity;
  let secondBest: BlockDefinition | null = null;
  let secondDe = Infinity;

  for (let i = 0; i < candidates.length; i++) {
    const cand = candidates[i];
    const candLab = useTopFace ? cand.topLab! : cand.sideLab!;
    const de = ciede2000(targetLab, candLab);
    if (de < bestDe) {
      secondBest = best;
      secondDe = bestDe;
      best = cand;
      bestDe = de;
    } else if (de < secondDe) {
      secondBest = cand;
      secondDe = de;
    }
  }

  if (enableBalancing && secondBest && secondDe - bestDe <= 1.75 && balancingSeed % 2 === 1) {
    return { block: secondBest, deltaE: secondDe };
  }

  return { block: best, deltaE: bestDe };
}

function buildGlassCombos(opaqueBlocks: BlockDefinition[], mcVersion: VoxelBuildSettings['mcVersion']): GlassCombo[] {
  const glasses = BLOCK_CATALOG.filter(
    (b) => b.category === 'glass' && isVersionSupported(b.minVersion, mcVersion)
  );
  const baseOpaque = opaqueBlocks.slice(0, 20);
  const combos: GlassCombo[] = [];
  for (const backBlock of baseOpaque) {
    for (const glassBlock of glasses) {
      const blended = blendGlassOverOpaque(glassBlock.sideRgb, backBlock.sideRgb, 0.46);
      combos.push({
        backBlock,
        glassBlock,
        lab: rgbToLab(blended[0], blended[1], blended[2])
      });
    }
  }
  return combos;
}

/**
 * Segmentación inteligente de sujeto 2D para construir en 3D:
 * 1. Respeta canal alfa PNG transparente.
 * 2. Si hay mapa de profundidad IA (Depth-Anything), separa el fondo lejano conectado al borde.
 * 3. Ejecuta Flood-Fill (BFS) conectado desde el marco exterior deteniéndose en bordes fuertes,
 *    con salvaguarda automática para jamás borrar el objeto principal si llena todo el encuadre.
 */
function segmentForegroundMask(img: ImageInputPayload, removeBg: boolean, tolerance: number): Uint8Array {
  const { width, height, rgba, depthMap } = img;
  const total = width * height;
  const fg = new Uint8Array(total).fill(1);

  // Siempre respetar transparencia real PNG
  let alphaTransparentCount = 0;
  for (let i = 0; i < total; i++) {
    if (rgba[i * 4 + 3] < 96) {
      fg[i] = 0;
      alphaTransparentCount++;
    }
  }

  if (!removeBg) return fg;
  // Si la imagen ya es un PNG recortado (>8% transparente), ya tenemos la silueta limpia
  if (alphaTransparentCount > total * 0.08) return fg;

  // Si tenemos mapa de profundidad IA, el fondo conectado a los bordes tiene profundidad baja
  if (depthMap && depthMap.length === total) {
    const visited = new Uint8Array(total);
    const queue = new Int32Array(total);
    let head = 0;
    let tail = 0;

    // Calcular mediana de profundidad en el marco exterior
    const borderDepths: number[] = [];
    for (let x = 0; x < width; x++) {
      borderDepths.push(depthMap[x], depthMap[(height - 1) * width + x]);
    }
    for (let y = 0; y < height; y++) {
      borderDepths.push(depthMap[y * width], depthMap[y * width + (width - 1)]);
    }
    borderDepths.sort((a, b) => a - b);
    const bgDepthCutoff = Math.min(115, borderDepths[Math.floor(borderDepths.length * 0.55)] + 28);

    const tryPush = (idx: number) => {
      if (visited[idx] || !fg[idx]) return;
      if (depthMap[idx] <= bgDepthCutoff) {
        visited[idx] = 1;
        queue[tail++] = idx;
      }
    };

    for (let x = 0; x < width; x++) {
      tryPush(x);
      tryPush((height - 1) * width + x);
    }
    for (let y = 0; y < height; y++) {
      tryPush(y * width);
      tryPush(y * width + (width - 1));
    }

    while (head < tail) {
      const cur = queue[head++];
      const cx = cur % width;
      const cy = Math.floor(cur / width);
      if (cx > 0) tryPush(cur - 1);
      if (cx + 1 < width) tryPush(cur + 1);
      if (cy > 0) tryPush(cur - width);
      if (cy + 1 < height) tryPush(cur + width);
    }

    if (tail < total * 0.88) {
      for (let i = 0; i < tail; i++) fg[queue[i]] = 0;
      return fg;
    }
  }

  // Flood-Fill cromático desde los bordes con parada en aristas (protege el interior del objeto)
  const pixelLabs: LabColor[] = new Array(total);
  for (let i = 0; i < total; i++) {
    const o = i * 4;
    pixelLabs[i] = rgbToLab(rgba[o], rgba[o + 1], rgba[o + 2]);
  }

  const runBorderFlood = (tol: number): Uint8Array => {
    const candidateFg = new Uint8Array(fg);
    const visited = new Uint8Array(total);
    const queue = new Int32Array(total);
    const seedLabRef: LabColor[] = new Array(total);
    let head = 0;
    let tail = 0;

    // Semillas en las 4 esquinas y bordes superior/laterales
    const corners = [
      0,
      width - 1,
      (height - 1) * width,
      (height - 1) * width + (width - 1),
      Math.floor(width / 2)
    ];
    const cornerLabs = corners.map((idx) => pixelLabs[idx]);

    const matchesAnyCorner = (lab: LabColor) =>
      cornerLabs.some((cLab) => ciede2000(lab, cLab) <= tol);

    const seedBorderPixel = (idx: number) => {
      if (visited[idx] || !candidateFg[idx]) return;
      if (matchesAnyCorner(pixelLabs[idx])) {
        visited[idx] = 1;
        seedLabRef[idx] = pixelLabs[idx];
        queue[tail++] = idx;
      }
    };

    for (let x = 0; x < width; x++) {
      seedBorderPixel(x);
      seedBorderPixel((height - 1) * width + x);
    }
    for (let y = 0; y < height; y++) {
      seedBorderPixel(y * width);
      seedBorderPixel(y * width + (width - 1));
    }

    const stepTol = Math.max(5.5, tol * 0.48);

    while (head < tail) {
      const cur = queue[head++];
      const curLab = pixelLabs[cur];
      const origSeed = seedLabRef[cur];
      const cx = cur % width;
      const cy = Math.floor(cur / width);

      const neighbors: number[] = [];
      if (cx > 0) neighbors.push(cur - 1);
      if (cx + 1 < width) neighbors.push(cur + 1);
      if (cy > 0) neighbors.push(cur - width);
      if (cy + 1 < height) neighbors.push(cur + width);

      for (const nb of neighbors) {
        if (visited[nb] || !candidateFg[nb]) continue;
        const nbLab = pixelLabs[nb];
        if (ciede2000(curLab, nbLab) <= stepTol && ciede2000(origSeed, nbLab) <= tol * 1.35) {
          visited[nb] = 1;
          seedLabRef[nb] = origSeed;
          queue[tail++] = nb;
        }
      }
    }

    for (let i = 0; i < tail; i++) {
      candidateFg[queue[i]] = 0;
    }
    return candidateFg;
  };

  let flooded = runBorderFlood(tolerance);
  let remaining = 0;
  for (let i = 0; i < total; i++) remaining += flooded[i];

  // Salvaguarda: si el fondo se comió casi toda la imagen (>88%), reintentamos con tolerancia estricta
  if (remaining < total * 0.12) {
    flooded = runBorderFlood(Math.max(5, tolerance * 0.45));
    remaining = 0;
    for (let i = 0; i < total; i++) remaining += flooded[i];
    if (remaining < total * 0.10) {
      return fg; // Conservar sujeto completo
    }
  }

  return flooded;
}

/**
 * Resuelve la ecuación en derivadas parciales de Poisson 2D (Laplaciano u = -1 con u = 0 en el borde)
 * y aplica raíz cuadrada normalizada sqrt(u / u_max) para inflar cualquier silueta 2D en un volumen
 * 3D esférico/cilíndrico proporcional (brazos finos -> cilindros finos; torso ancho -> torso profundo).
 */
function solvePoissonSphericalThickness(fgMask: Uint8Array, w: number, h: number): Float32Array {
  const u = new Float32Array(w * h);
  const iterations = 65;

  for (let iter = 0; iter < iterations; iter++) {
    for (let y = 0; y < h; y++) {
      for (let x = 0; x < w; x++) {
        const i = y * w + x;
        if (!fgMask[i]) {
          u[i] = 0;
          continue;
        }
        const left = x > 0 ? u[i - 1] : 0;
        const right = x + 1 < w ? u[i + 1] : 0;
        const top = y > 0 ? u[i - w] : 0;
        const bot = y + 1 < h ? u[i + w] : 0;
        u[i] = (left + right + top + bot + 1.0) * 0.25;
      }
    }
  }

  let maxU = 0;
  for (let i = 0; i < w * h; i++) {
    if (u[i] > maxU) maxU = u[i];
  }

  const thickness = new Float32Array(w * h);
  if (maxU <= 1e-5) return thickness;

  for (let i = 0; i < w * h; i++) {
    if (!fgMask[i]) continue;
    // Perfil elipsoidal exacto sqrt(u / maxU)
    thickness[i] = Math.sqrt(u[i] / maxU);
  }
  return thickness;
}

function computeSubstitutions(
  usedCounts: Map<string, number>,
  settings: VoxelBuildSettings,
  useTopFace: boolean
): SubstitutionSuggestion[] {
  const safeCheapPool = SOLID_PALETTE_BLOCKS.filter(
    (b) =>
      isVersionSupported(b.minVersion, settings.mcVersion) &&
      b.survivalTier !== 'expensive' &&
      !b.hasGravity &&
      !b.meltable &&
      !b.translucent
  );

  const suggestions: SubstitutionSuggestion[] = [];

  for (const [blockId, count] of usedCounts.entries()) {
    if (count < 4) continue;
    const block = BLOCK_MAP.get(blockId);
    if (!block) continue;

    if (block.survivalTier === 'expensive' || block.hasGravity || block.meltable) {
      const srcLab = useTopFace ? block.topLab! : block.sideLab!;
      let bestAlt: BlockDefinition | null = null;
      let bestDe = Infinity;

      for (const alt of safeCheapPool) {
        if (alt.id === block.id) continue;
        const altLab = useTopFace ? alt.topLab! : alt.sideLab!;
        const de = ciede2000(srcLab, altLab);
        if (de < bestDe) {
          bestDe = de;
          bestAlt = alt;
        }
      }

      if (bestAlt && bestDe <= 14) {
        suggestions.push({
          fromBlockId: block.id,
          toBlockId: bestAlt.id,
          count,
          deltaE: Number(bestDe.toFixed(2)),
          toneChangePercent: Number(Math.min(25, bestDe * 0.85).toFixed(1))
        });
      }
    }
  }

  return suggestions.sort((a, b) => b.count - a.count);
}

function finalizeGrid(
  sizeX: number,
  sizeY: number,
  sizeZ: number,
  rawIds: string[],
  supportFlags: Uint8Array,
  settings: VoxelBuildSettings,
  useTopFace: boolean,
  startTime: number
): VoxelGridSerialized {
  let finalSizeY = sizeY;
  let workingIds = rawIds;
  let workingSupport = supportFlags;

  const idx = (x: number, y: number, z: number) => x + z * sizeX + y * sizeX * sizeZ;

  if (settings.spawnProofCarpets && sizeY < 384) {
    finalSizeY = sizeY + 1;
    const expandedIds = new Array<string>(sizeX * finalSizeY * sizeZ).fill('');
    const expandedSupport = new Uint8Array(sizeX * finalSizeY * sizeZ);
    for (let i = 0; i < rawIds.length; i++) {
      expandedIds[i] = rawIds[i];
      expandedSupport[i] = supportFlags[i];
    }

    for (let z = 0; z < sizeZ; z++) {
      for (let x = 0; x < sizeX; x++) {
        for (let y = sizeY - 1; y >= 0; y--) {
          const curId = expandedIds[idx(x, y, z)];
          if (!curId) continue;
          const aboveId = expandedIds[idx(x, y + 1, z)];
          if (!aboveId) {
            const block = BLOCK_MAP.get(curId);
            if (block && !block.translucent && !block.isCarpet && block.matchingCarpetId) {
              expandedIds[idx(x, y + 1, z)] = block.matchingCarpetId;
            }
          }
          break;
        }
      }
    }

    workingIds = expandedIds;
    workingSupport = expandedSupport;
  }

  const palette: string[] = [];
  const paletteIndexMap = new Map<string, number>();
  const totalVoxels = sizeX * finalSizeY * sizeZ;
  const data = new Uint16Array(totalVoxels);
  const floatingMask = new Uint8Array(totalVoxels);

  const usedCounts = new Map<string, number>();
  const supportCounts = new Map<string, number>();
  let nonAirCount = 0;

  const getIndex = (x: number, y: number, z: number) => x + z * sizeX + y * sizeX * sizeZ;

  for (let y = 0; y < finalSizeY; y++) {
    for (let z = 0; z < sizeZ; z++) {
      for (let x = 0; x < sizeX; x++) {
        const linear = getIndex(x, y, z);
        const blockId = workingIds[linear];
        if (!blockId) continue;

        let pIdx = paletteIndexMap.get(blockId);
        if (!pIdx) {
          palette.push(blockId);
          pIdx = palette.length;
          paletteIndexMap.set(blockId, pIdx);
        }

        data[linear] = pIdx;
        nonAirCount++;
        usedCounts.set(blockId, (usedCounts.get(blockId) ?? 0) + 1);
        if (workingSupport[linear]) {
          supportCounts.set(blockId, (supportCounts.get(blockId) ?? 0) + 1);
        }
      }
    }
  }

  for (let y = 1; y < finalSizeY; y++) {
    for (let z = 0; z < sizeZ; z++) {
      for (let x = 0; x < sizeX; x++) {
        const linear = getIndex(x, y, z);
        const pIdx = data[linear];
        if (pIdx === 0) continue;

        const blockId = palette[pIdx - 1];
        const block = BLOCK_MAP.get(blockId);
        const hasBelow = data[getIndex(x, y - 1, z)] !== 0;

        if (block?.hasGravity && !hasBelow) {
          floatingMask[linear] = 1;
          continue;
        }

        if (!hasBelow) {
          const hasSide =
            (x > 0 && data[getIndex(x - 1, y, z)] !== 0) ||
            (x + 1 < sizeX && data[getIndex(x + 1, y, z)] !== 0) ||
            (z > 0 && data[getIndex(x, y, z - 1)] !== 0) ||
            (z + 1 < sizeZ && data[getIndex(x, y, z + 1)] !== 0);
          if (!hasSide) {
            floatingMask[linear] = 1;
          }
        }
      }
    }
  }

  const materials: MaterialCountItem[] = Array.from(usedCounts.entries())
    .map(([blockId, totalCount]) => ({
      blockId,
      totalCount,
      supportCount: supportCounts.get(blockId) ?? 0,
      stacks: Math.floor(totalCount / 64),
      remainder: totalCount % 64,
      shulkers: Number((totalCount / 1728).toFixed(2))
    }))
    .sort((a, b) => b.totalCount - a.totalCount);

  const substitutions = computeSubstitutions(usedCounts, settings, useTopFace);

  return {
    sizeX,
    sizeY: finalSizeY,
    sizeZ,
    data,
    supportMask: workingSupport,
    floatingMask,
    palette,
    materials,
    substitutions,
    nonAirCount,
    computeMs: Math.round(performance.now() - startTime)
  };
}

/**
 * Convierte cualquier imagen 2D en:
 * - statue_3d / relief_25d: Escultura 3D redondeada real (inflado esférico Poisson + desplazamiento Z por profundidad IA/sombreado)
 * - building_3d: Edificio / Casa 3D hueca de 4 paredes con tejado 3D y ventanas con relieve
 * - terrain_3d: Diorama / Terreno 3D con elevación vertical Y
 * - wall_2d: Mural vertical 2D (o doble capa con cristal tintado)
 * - floor_2d: Map Art / Suelo 2D
 */
export function buildVoxelGridFromImage(
  img: ImageInputPayload,
  settings: VoxelBuildSettings
): VoxelGridSerialized {
  const startTime = performance.now();
  const w = Math.max(4, Math.min(256, img.width));
  const h = Math.max(4, Math.min(384, img.height));
  const useTopFace = settings.mode === 'floor_2d' || settings.mode === 'terrain_3d';
  const eligible = getEligibleBlocks(settings);

  const isVolumetricFrom2D =
    settings.mode === 'statue_3d' ||
    settings.mode === 'relief_25d' ||
    settings.mode === 'building_3d';

  const fgMask = segmentForegroundMask(
    img,
    settings.removeBackground,
    settings.backgroundTolerance
  );

  const floatRgb = new Float32Array(w * h * 3);
  for (let i = 0; i < w * h; i++) {
    const o = i * 4;
    floatRgb[i * 3] = img.rgba[o];
    floatRgb[i * 3 + 1] = img.rgba[o + 1];
    floatRgb[i * 3 + 2] = img.rgba[o + 2];
  }

  const matchedMain = new Array<string>(w * h).fill('');
  const matchedFrontGlass = new Array<string>(w * h).fill('');
  const useDoubleGlass = settings.stainedGlassDoubleLayer && settings.mode === 'wall_2d';
  const glassCombos = useDoubleGlass ? buildGlassCombos(eligible, settings.mcVersion) : [];

  const diffuse = (px: number, py: number, er: number, eg: number, eb: number, weight: number) => {
    if (px < 0 || px >= w || py < 0 || py >= h) return;
    const idx = py * w + px;
    if (!fgMask[idx]) return;
    const o = idx * 3;
    floatRgb[o] = clampByte(floatRgb[o] + er * weight);
    floatRgb[o + 1] = clampByte(floatRgb[o + 1] + eg * weight);
    floatRgb[o + 2] = clampByte(floatRgb[o + 2] + eb * weight);
  };

  for (let py = 0; py < h; py++) {
    for (let px = 0; px < w; px++) {
      const p = py * w + px;
      if (!fgMask[p]) continue;

      const r = clampByte(floatRgb[p * 3]);
      const g = clampByte(floatRgb[p * 3 + 1]);
      const b = clampByte(floatRgb[p * 3 + 2]);
      const targetLab = rgbToLab(r, g, b);

      const single = findBestBlock(targetLab, eligible, useTopFace, px + py, settings.blockBalancing);
      let chosenRgb = useTopFace ? single.block.topRgb : single.block.sideRgb;
      matchedMain[p] = single.block.id;

      if (useDoubleGlass && glassCombos.length > 0) {
        let bestCombo: GlassCombo | null = null;
        let bestComboDe = single.deltaE - 1.2;
        for (let c = 0; c < glassCombos.length; c++) {
          const de = ciede2000(targetLab, glassCombos[c].lab);
          if (de < bestComboDe) {
            bestComboDe = de;
            bestCombo = glassCombos[c];
          }
        }
        if (bestCombo) {
          matchedMain[p] = bestCombo.backBlock.id;
          matchedFrontGlass[p] = bestCombo.glassBlock.id;
          chosenRgb = blendGlassOverOpaque(bestCombo.glassBlock.sideRgb, bestCombo.backBlock.sideRgb, 0.46);
        }
      }

      if (settings.dither !== 'none') {
        const er = r - chosenRgb[0];
        const eg = g - chosenRgb[1];
        const eb = b - chosenRgb[2];

        if (settings.dither === 'floyd-steinberg') {
          diffuse(px + 1, py, er, eg, eb, 7 / 16);
          diffuse(px - 1, py + 1, er, eg, eb, 3 / 16);
          diffuse(px, py + 1, er, eg, eb, 5 / 16);
          diffuse(px + 1, py + 1, er, eg, eb, 1 / 16);
        } else if (settings.dither === 'atkinson') {
          const w8 = 1 / 8;
          diffuse(px + 1, py, er, eg, eb, w8);
          diffuse(px + 2, py, er, eg, eb, w8);
          diffuse(px - 1, py + 1, er, eg, eb, w8);
          diffuse(px, py + 1, er, eg, eb, w8);
          diffuse(px + 1, py + 1, er, eg, eb, w8);
          diffuse(px, py + 2, er, eg, eb, w8);
        }
      }
    }
  }

  // ================= MODO 1: ESCULTURA / PERSONAJE 3D VOLUMÉTRICO =================
  if (settings.mode === 'statue_3d' || settings.mode === 'relief_25d') {
    const sizeX = w;
    const sizeY = Math.min(384, h);
    const maxDepth = Math.max(6, Math.min(96, settings.targetDepth));
    // Añadimos margen extra Z para permitir relieve hacia adelante/atrás según profundidad
    const sizeZ = maxDepth + 4;
    const rawIds = new Array<string>(sizeX * sizeY * sizeZ).fill('');
    const support = new Uint8Array(sizeX * sizeY * sizeZ);
    const lin = (x: number, y: number, z: number) => x + z * sizeX + y * sizeX * sizeZ;

    // Inflado esférico Poisson sobre la silueta del sujeto
    const poissonProfile = solvePoissonSphericalThickness(fgMask, w, sizeY);
    const hasAiDepth = Boolean(img.depthMap && img.depthMap.length === w * h);
    const midZ = Math.floor(sizeZ / 2);

    for (let py = 0; py < sizeY; py++) {
      const y = sizeY - 1 - py;
      for (let x = 0; x < sizeX; x++) {
        const p = py * w + x;
        const blockId = matchedMain[p];
        if (!blockId) continue;

        const lum =
          (img.rgba[p * 4] * 0.299 + img.rgba[p * 4 + 1] * 0.587 + img.rgba[p * 4 + 2] * 0.114) / 255;
        const depthNorm = hasAiDepth ? img.depthMap![p] / 255 : 0.35 + 0.65 * lum;

        // Grosor volumétrico redondeado (Poisson) modulado por mapa de profundidad
        const sphereFactor = Math.max(0.18, poissonProfile[p]);
        const halfRadius = Math.max(
          1,
          Math.round(((maxDepth - 2) * 0.5) * sphereFactor * (0.65 + 0.35 * depthNorm))
        );

        // Desplazamiento del centro Z para que narices, brazos adelantados o relieves sobresalgan hacia el frente (+Z)
        const frontShift = Math.round((depthNorm - 0.5) * Math.min(6, maxDepth * 0.22));
        const zStart = Math.max(0, midZ - halfRadius + Math.floor(frontShift * 0.5));
        const zEnd = Math.min(sizeZ - 1, midZ + halfRadius + frontShift);

        for (let z = zStart; z <= zEnd; z++) {
          rawIds[lin(x, y, z)] = blockId;
        }
      }
    }

    if (settings.hollow3D) {
      applyTransparencyAwareHollowing(sizeX, sizeY, sizeZ, rawIds, support, settings.internalSupportPillars);
    }

    return finalizeGrid(sizeX, sizeY, sizeZ, rawIds, support, settings, false, startTime);
  }

  // ================= MODO 2: EDIFICIO / CASA 3D DESDE FACHADA 2D =================
  if (settings.mode === 'building_3d') {
    const sizeX = w;
    const sizeY = Math.min(384, h);
    const sizeZ = Math.max(8, Math.min(96, settings.targetDepth));
    const rawIds = new Array<string>(sizeX * sizeY * sizeZ).fill('');
    const support = new Uint8Array(sizeX * sizeY * sizeZ);
    const lin = (x: number, y: number, z: number) => x + z * sizeX + y * sizeX * sizeZ;

    // Medir el ancho del edificio en cada piso Y para detectar muros vs tejado inclinado
    const rowMinX = new Int16Array(sizeY).fill(-1);
    const rowMaxX = new Int16Array(sizeY).fill(-1);
    let maxSpanW = 1;

    for (let py = 0; py < sizeY; py++) {
      const y = sizeY - 1 - py;
      for (let x = 0; x < sizeX; x++) {
        if (matchedMain[py * w + x]) {
          if (rowMinX[y] === -1) rowMinX[y] = x;
          rowMaxX[y] = x;
        }
      }
      if (rowMinX[y] !== -1) {
        const span = rowMaxX[y] - rowMinX[y] + 1;
        if (span > maxSpanW) maxSpanW = span;
      }
    }

    const midZ = Math.floor(sizeZ / 2);
    const hasAiDepth = Boolean(img.depthMap && img.depthMap.length === w * h);

    for (let py = 0; py < sizeY; py++) {
      const y = sizeY - 1 - py;
      const leftX = rowMinX[y];
      const rightX = rowMaxX[y];
      if (leftX === -1 || rightX === -1) continue;

      const rowSpan = rightX - leftX + 1;
      const isUpperRoofZone = y > sizeY * 0.52 && rowSpan < maxSpanW * 0.92;
      const zRatio = isUpperRoofZone ? Math.max(0.18, rowSpan / maxSpanW) : 0.92;
      const halfDepth = Math.max(1, Math.floor(((sizeZ - 2) * 0.5) * zRatio));
      const zBack = Math.max(0, midZ - halfDepth);
      const zFront = Math.min(sizeZ - 1, midZ + halfDepth);

      // Encontrar el bloque estructural dominante del piso para levantar las paredes laterales y trasera
      const freq = new Map<string, number>();
      for (let x = leftX; x <= rightX; x++) {
        const bId = matchedMain[py * w + x];
        if (bId) freq.set(bId, (freq.get(bId) ?? 0) + 1);
      }
      let wallBlock = matchedMain[py * w + leftX] || 'minecraft:stone_bricks';
      let bestCount = 0;
      for (const [bId, cnt] of freq.entries()) {
        if (cnt > bestCount) {
          bestCount = cnt;
          wallBlock = bId;
        }
      }
      const cornerLeftBlock = matchedMain[py * w + leftX] || wallBlock;
      const cornerRightBlock = matchedMain[py * w + rightX] || wallBlock;

      // 1. Construir fachada frontal (con relieve arquitectónico 3D en marcos/ventanas) y fachada trasera
      for (let x = leftX; x <= rightX; x++) {
        const p = py * w + x;
        const frontId = matchedMain[p];
        if (!frontId) continue;

        const lum =
          (img.rgba[p * 4] * 0.299 + img.rgba[p * 4 + 1] * 0.587 + img.rgba[p * 4 + 2] * 0.114) / 255;
        const depthVal = hasAiDepth ? img.depthMap![p] / 255 : lum;

        // Ventanas oscuras o huecos se hunden 1 bloque hacia adentro para dar relieve arquitectónico real
        const isRecessedDetail = !isUpperRoofZone && x > leftX + 1 && x < rightX - 1 && depthVal < 0.28 && zFront > zBack + 2;
        const actualFrontZ = isRecessedDetail ? zFront - 1 : zFront;

        if (!settings.hollow3D || y === 0 || isUpperRoofZone) {
          // Suelo base y tejado cerrados (o macizo si desactivó hollowing)
          for (let z = zBack; z <= actualFrontZ; z++) {
            rawIds[lin(x, y, z)] = z === actualFrontZ ? frontId : wallBlock;
          }
        } else {
          rawIds[lin(x, y, actualFrontZ)] = frontId;
          if (isRecessedDetail) {
            // Cerrar marco lateral del hueco de ventana para que no queden agujeros abiertos al interior
            rawIds[lin(x, y, zFront - 1)] = frontId;
          }
          rawIds[lin(x, y, zBack)] = x === leftX ? cornerLeftBlock : x === rightX ? cornerRightBlock : wallBlock;
        }
      }

      // 2. Construir paredes laterales izquierda y derecha a lo largo del eje Z
      for (let z = zBack; z <= zFront; z++) {
        const isCornerZ = z === zBack || z === zFront;
        rawIds[lin(leftX, y, z)] = isCornerZ ? cornerLeftBlock : wallBlock;
        rawIds[lin(rightX, y, z)] = isCornerZ ? cornerRightBlock : wallBlock;
      }
    }

    if (settings.hollow3D) {
      applyTransparencyAwareHollowing(sizeX, sizeY, sizeZ, rawIds, support, settings.internalSupportPillars);
    }

    return finalizeGrid(sizeX, sizeY, sizeZ, rawIds, support, settings, false, startTime);
  }

  // ================= MODO 3: TERRENO / DIORAMA 3D CON ALTURA Y =================
  if (settings.mode === 'terrain_3d') {
    const sizeX = w;
    const sizeZ = h;
    const maxElevation = Math.max(4, Math.min(128, settings.targetDepth));
    const sizeY = maxElevation;
    const rawIds = new Array<string>(sizeX * sizeY * sizeZ).fill('');
    const support = new Uint8Array(sizeX * sizeY * sizeZ);
    const lin = (x: number, y: number, z: number) => x + z * sizeX + y * sizeX * sizeZ;
    const hasAiDepth = Boolean(img.depthMap && img.depthMap.length === w * h);

    for (let z = 0; z < sizeZ; z++) {
      for (let x = 0; x < sizeX; x++) {
        const p = z * w + x;
        const blockId = matchedMain[p];
        if (!blockId) continue;

        const lum =
          (img.rgba[p * 4] * 0.299 + img.rgba[p * 4 + 1] * 0.587 + img.rgba[p * 4 + 2] * 0.114) / 255;
        const hNorm = hasAiDepth ? img.depthMap![p] / 255 : lum;
        const colHeight = Math.max(1, Math.round(1 + hNorm * (maxElevation - 1)));

        for (let y = 0; y < colHeight; y++) {
          rawIds[lin(x, y, z)] = y === colHeight - 1 ? blockId : 'minecraft:stone';
          if (y < colHeight - 2) {
            support[lin(x, y, z)] = 1;
          }
        }
      }
    }

    if (settings.hollow3D) {
      applyTransparencyAwareHollowing(sizeX, sizeY, sizeZ, rawIds, support, settings.internalSupportPillars);
    }

    return finalizeGrid(sizeX, sizeY, sizeZ, rawIds, support, settings, true, startTime);
  }

  // ================= MODO 4: MAP ART / SUELO PLANO 2D =================
  if (settings.mode === 'floor_2d') {
    const sizeX = w;
    const sizeY = 1;
    const sizeZ = h;
    const rawIds = new Array<string>(sizeX * sizeY * sizeZ).fill('');
    const support = new Uint8Array(sizeX * sizeY * sizeZ);

    for (let z = 0; z < sizeZ; z++) {
      for (let x = 0; x < sizeX; x++) {
        rawIds[x + z * sizeX] = matchedMain[z * w + x];
      }
    }
    return finalizeGrid(sizeX, sizeY, sizeZ, rawIds, support, settings, true, startTime);
  }

  // ================= MODO 5: MURAL VERTICAL PLANO 2D =================
  const sizeX = w;
  const sizeY = Math.min(384, h);
  const sizeZ = useDoubleGlass ? 2 : 1;
  const rawIds = new Array<string>(sizeX * sizeY * sizeZ).fill('');
  const support = new Uint8Array(sizeX * sizeY * sizeZ);
  const lin = (x: number, y: number, z: number) => x + z * sizeX + y * sizeX * sizeZ;

  for (let py = 0; py < sizeY; py++) {
    const y = sizeY - 1 - py;
    for (let x = 0; x < sizeX; x++) {
      const p = py * w + x;
      if (!matchedMain[p]) continue;
      rawIds[lin(x, y, 0)] = matchedMain[p];
      if (useDoubleGlass && matchedFrontGlass[p]) {
        rawIds[lin(x, y, 1)] = matchedFrontGlass[p];
      }
    }
  }

  return finalizeGrid(sizeX, sizeY, sizeZ, rawIds, support, settings, false, startTime);
}

export function applyTransparencyAwareHollowing(
  sizeX: number,
  sizeY: number,
  sizeZ: number,
  rawIds: string[],
  supportFlags: Uint8Array,
  addInternalPillars: boolean
): void {
  const lin = (x: number, y: number, z: number) => x + z * sizeX + y * sizeX * sizeZ;

  const isOpaqueSolid = (x: number, y: number, z: number): boolean => {
    if (x < 0 || x >= sizeX || y < 0 || y >= sizeY || z < 0 || z >= sizeZ) return false;
    const id = rawIds[lin(x, y, z)];
    if (!id) return false;
    const def = BLOCK_MAP.get(id);
    return Boolean(def && !def.translucent && !def.isCarpet);
  };

  const toClear: number[] = [];
  for (let y = 1; y < sizeY - 1; y++) {
    for (let z = 1; z < sizeZ - 1; z++) {
      for (let x = 1; x < sizeX - 1; x++) {
        if (!isOpaqueSolid(x, y, z)) continue;
        if (
          isOpaqueSolid(x - 1, y, z) &&
          isOpaqueSolid(x + 1, y, z) &&
          isOpaqueSolid(x, y - 1, z) &&
          isOpaqueSolid(x, y + 1, z) &&
          isOpaqueSolid(x, y, z - 1) &&
          isOpaqueSolid(x, y, z + 1)
        ) {
          toClear.push(lin(x, y, z));
        }
      }
    }
  }

  for (let i = 0; i < toClear.length; i++) {
    rawIds[toClear[i]] = '';
  }

  if (addInternalPillars) {
    for (let z = 2; z < sizeZ - 2; z += 6) {
      for (let x = 2; x < sizeX - 2; x += 6) {
        let topSolidY = -1;
        for (let y = sizeY - 1; y >= 1; y--) {
          if (rawIds[lin(x, y, z)] !== '' && rawIds[lin(x, y - 1, z)] === '') {
            topSolidY = y;
            break;
          }
        }
        if (topSolidY > 1) {
          for (let y = topSolidY - 1; y >= 0; y--) {
            const idx = lin(x, y, z);
            if (rawIds[idx] !== '') break;
            rawIds[idx] = 'minecraft:cobblestone';
            supportFlags[idx] = 1;
          }
        }
      }
    }
  }
}

export function buildVoxelGridFromMesh(
  mesh: TriangleMeshPayload,
  settings: VoxelBuildSettings
): VoxelGridSerialized {
  const startTime = performance.now();
  const triCount = Math.floor(mesh.positions.length / 9);
  const eligible = getEligibleBlocks(settings);

  if (triCount === 0) {
    return finalizeGrid(1, 1, 1, ['minecraft:stone'], new Uint8Array(1), settings, false, startTime);
  }

  let minX = Infinity, minY = Infinity, minZ = Infinity;
  let maxX = -Infinity, maxY = -Infinity, maxZ = -Infinity;

  for (let i = 0; i < mesh.positions.length; i += 3) {
    const x = mesh.positions[i];
    const y = mesh.positions[i + 1];
    const z = mesh.positions[i + 2];
    if (x < minX) minX = x;
    if (y < minY) minY = y;
    if (z < minZ) minZ = z;
    if (x > maxX) maxX = x;
    if (y > maxY) maxY = y;
    if (z > maxZ) maxZ = z;
  }

  const spanX = Math.max(1e-4, maxX - minX);
  const spanY = Math.max(1e-4, maxY - minY);
  const spanZ = Math.max(1e-4, maxZ - minZ);

  const targetH = Math.max(8, Math.min(384, settings.targetHeight));
  const scale = (targetH - 1) / spanY;
  const sizeX = Math.max(4, Math.min(256, Math.ceil(spanX * scale) + 1));
  const sizeY = Math.max(4, Math.min(384, Math.ceil(spanY * scale) + 1));
  const sizeZ = Math.max(4, Math.min(256, Math.ceil(spanZ * scale) + 1));

  const total = sizeX * sizeY * sizeZ;
  const rawIds = new Array<string>(total).fill('');
  const support = new Uint8Array(total);
  const lin = (x: number, y: number, z: number) => x + z * sizeX + y * sizeX * sizeZ;

  const colorCache = new Map<number, string>();
  const matchColorFast = (r: number, g: number, b: number, seed: number): string => {
    const key = ((r >> 2) << 12) | ((g >> 2) << 6) | (b >> 2);
    if (!settings.blockBalancing) {
      const hit = colorCache.get(key);
      if (hit) return hit;
    }
    const lab = rgbToLab(r, g, b);
    const matched = findBestBlock(lab, eligible, false, seed, settings.blockBalancing).block.id;
    if (!settings.blockBalancing) {
      colorCache.set(key, matched);
    }
    return matched;
  };

  for (let t = 0; t < triCount; t++) {
    const p = t * 9;
    const x0 = (mesh.positions[p] - minX) * scale;
    const y0 = (mesh.positions[p + 1] - minY) * scale;
    const z0 = (mesh.positions[p + 2] - minZ) * scale;

    const x1 = (mesh.positions[p + 3] - minX) * scale;
    const y1 = (mesh.positions[p + 4] - minY) * scale;
    const z1 = (mesh.positions[p + 5] - minZ) * scale;

    const x2 = (mesh.positions[p + 6] - minX) * scale;
    const y2 = (mesh.positions[p + 7] - minY) * scale;
    const z2 = (mesh.positions[p + 8] - minZ) * scale;

    const edge1 = Math.hypot(x1 - x0, y1 - y0, z1 - z0);
    const edge2 = Math.hypot(x2 - x0, y2 - y0, z2 - z0);
    const edge3 = Math.hypot(x2 - x1, y2 - y1, z2 - z1);
    const maxEdge = Math.max(edge1, edge2, edge3);
    const steps = Math.max(1, Math.min(96, Math.ceil(maxEdge * 1.75)));

    const cr = mesh.colors[t * 3];
    const cg = mesh.colors[t * 3 + 1];
    const cb = mesh.colors[t * 3 + 2];
    const blockId = matchColorFast(cr, cg, cb, t);

    for (let i = 0; i <= steps; i++) {
      const u = i / steps;
      const maxJ = steps - i;
      for (let j = 0; j <= maxJ; j++) {
        const v = steps === 0 ? 0 : j / steps;
        const w = 1 - u - v;
        if (w < -1e-4) continue;

        const vx = Math.min(sizeX - 1, Math.max(0, Math.round(u * x0 + v * x1 + w * x2)));
        const vy = Math.min(sizeY - 1, Math.max(0, Math.round(u * y0 + v * y1 + w * y2)));
        const vz = Math.min(sizeZ - 1, Math.max(0, Math.round(u * z0 + v * z1 + w * z2)));
        rawIds[lin(vx, vy, vz)] = blockId;
      }
    }
  }

  if (!settings.hollow3D) {
    for (let y = 0; y < sizeY; y++) {
      for (let z = 0; z < sizeZ; z++) {
        let firstX = -1;
        let lastX = -1;
        let fillId = '';
        for (let x = 0; x < sizeX; x++) {
          const id = rawIds[lin(x, y, z)];
          if (id) {
            if (firstX === -1) {
              firstX = x;
              fillId = id;
            }
            lastX = x;
          }
        }
        if (firstX !== -1 && lastX - firstX > 1) {
          for (let x = firstX + 1; x < lastX; x++) {
            if (!rawIds[lin(x, y, z)]) rawIds[lin(x, y, z)] = fillId;
          }
        }
      }
    }
  } else {
    applyTransparencyAwareHollowing(sizeX, sizeY, sizeZ, rawIds, support, settings.internalSupportPillars);
  }

  return finalizeGrid(sizeX, sizeY, sizeZ, rawIds, support, settings, false, startTime);
}

export function applyBlockReskin(
  grid: VoxelGridSerialized,
  fromBlockId: string,
  toBlockId: string
): VoxelGridSerialized {
  if (fromBlockId === toBlockId) return grid;
  const fromIdx = grid.palette.indexOf(fromBlockId);
  if (fromIdx === -1) return grid;

  const existingToIdx = grid.palette.indexOf(toBlockId);
  const newData = new Uint16Array(grid.data);
  const newPalette = [...grid.palette];

  if (existingToIdx === -1) {
    newPalette[fromIdx] = toBlockId;
  } else {
    const oldVal = fromIdx + 1;
    const newVal = existingToIdx + 1;
    for (let i = 0; i < newData.length; i++) {
      if (newData[i] === oldVal) newData[i] = newVal;
    }
  }

  const counts = new Map<string, number>();
  const supCounts = new Map<string, number>();
  for (let i = 0; i < newData.length; i++) {
    const v = newData[i];
    if (v === 0) continue;
    const bId = newPalette[v - 1];
    counts.set(bId, (counts.get(bId) ?? 0) + 1);
    if (grid.supportMask[i]) {
      supCounts.set(bId, (supCounts.get(bId) ?? 0) + 1);
    }
  }

  const materials: MaterialCountItem[] = Array.from(counts.entries())
    .map(([blockId, totalCount]) => ({
      blockId,
      totalCount,
      supportCount: supCounts.get(blockId) ?? 0,
      stacks: Math.floor(totalCount / 64),
      remainder: totalCount % 64,
      shulkers: Number((totalCount / 1728).toFixed(2))
    }))
    .sort((a, b) => b.totalCount - a.totalCount);

  return {
    ...grid,
    data: newData,
    palette: newPalette,
    materials,
    substitutions: grid.substitutions.filter((s) => s.fromBlockId !== fromBlockId)
  };
}
