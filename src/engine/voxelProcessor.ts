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
}

export interface TriangleMeshPayload {
  /** 9 floats por triángulo: x0,y0,z0, x1,y1,z1, x2,y2,z2 */
  positions: Float32Array;
  /** 3 bytes RGB por triángulo: r,g,b */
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
    // Respaldo mínimo garantizado si el usuario desmarcó todo por error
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

  // Balanceo de bloques estilo Cartographer: reparte carga cuando 2 bloques seleccionados son casi idénticos
  if (enableBalancing && secondBest && secondDe - bestDe <= 1.75 && balancingSeed % 2 === 1) {
    return { block: secondBest, deltaE: secondDe };
  }

  return { block: best, deltaE: bestDe };
}

function buildGlassCombos(opaqueBlocks: BlockDefinition[], mcVersion: VoxelBuildSettings['mcVersion']): GlassCombo[] {
  const glasses = BLOCK_CATALOG.filter(
    (b) => b.category === 'glass' && isVersionSupported(b.minVersion, mcVersion)
  );
  // Limitamos a los 20 opacos más limpios para mantener velocidad instantánea en móvil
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

function detectBackgroundMask(img: ImageInputPayload, tolerance: number): Uint8Array {
  const { width, height, rgba } = img;
  const mask = new Uint8Array(width * height);
  // Muestreamos las 4 esquinas para detectar fondo uniforme
  const corners = [
    0,
    (width - 1) * 4,
    (height - 1) * width * 4,
    ((height - 1) * width + (width - 1)) * 4
  ];

  const bgR = (rgba[corners[0]] + rgba[corners[1]] + rgba[corners[2]] + rgba[corners[3]]) * 0.25;
  const bgG = (rgba[corners[0] + 1] + rgba[corners[1] + 1] + rgba[corners[2] + 1] + rgba[corners[3] + 1]) * 0.25;
  const bgB = (rgba[corners[0] + 2] + rgba[corners[1] + 2] + rgba[corners[2] + 2] + rgba[corners[3] + 2]) * 0.25;
  const bgLab = rgbToLab(bgR, bgG, bgB);

  for (let i = 0; i < width * height; i++) {
    const o = i * 4;
    if (rgba[o + 3] < 96) {
      mask[i] = 1;
      continue;
    }
    const pxLab = rgbToLab(rgba[o], rgba[o + 1], rgba[o + 2]);
    if (ciede2000(pxLab, bgLab) <= tolerance) {
      mask[i] = 1;
    }
  }
  return mask;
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

    // Sugerimos sustitución si el bloque es costoso (lapislázuli, oro, diamante, esponja...), tiene gravedad o se derrite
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
  // 1. Modificador Anti-Spawn (alfombras sobre bloques horizontales expuestos si cabe en altura <= 384)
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
          break; // Solo el bloque superior expuesto de la columna necesita alfombra
        }
      }
    }

    workingIds = expandedIds;
    workingSupport = expandedSupport;
  }

  // 2. Compactar paleta e índices Uint16 + detectar bloques flotantes y conteos Survival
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
          pIdx = palette.length; // 1-based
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

  // Detectar bloques que flotan sin apoyo en Y-1 ni vecino lateral en la misma capa (o bloques con gravedad sobre aire)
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
 * Procesa una imagen redimensionada en Mural 2D, Map Art / Suelo 2D, Doble Capa Cristal o Escultura 2.5D
 */
export function buildVoxelGridFromImage(
  img: ImageInputPayload,
  settings: VoxelBuildSettings
): VoxelGridSerialized {
  const startTime = performance.now();
  const w = Math.max(4, Math.min(256, img.width));
  const h = Math.max(4, Math.min(384, img.height));
  const useTopFace = settings.mode === 'floor_2d';
  const eligible = getEligibleBlocks(settings);

  const bgMask = settings.removeBackground
    ? detectBackgroundMask(img, settings.backgroundTolerance)
    : null;

  // Buffer flotante RGB acotado para difusión de error (Floyd-Steinberg / Atkinson)
  const floatRgb = new Float32Array(w * h * 3);
  const alphaMask = new Uint8Array(w * h);

  for (let i = 0; i < w * h; i++) {
    const o = i * 4;
    floatRgb[i * 3] = img.rgba[o];
    floatRgb[i * 3 + 1] = img.rgba[o + 1];
    floatRgb[i * 3 + 2] = img.rgba[o + 2];
    const transparent = img.rgba[o + 3] < 96 || (bgMask !== null && bgMask[i] === 1);
    alphaMask[i] = transparent ? 0 : 1;
  }

  const matchedMain = new Array<string>(w * h).fill('');
  const matchedFrontGlass = new Array<string>(w * h).fill('');
  const useDoubleGlass = settings.stainedGlassDoubleLayer && settings.mode === 'wall_2d';
  const glassCombos = useDoubleGlass ? buildGlassCombos(eligible, settings.mcVersion) : [];

  const diffuse = (px: number, py: number, er: number, eg: number, eb: number, weight: number) => {
    if (px < 0 || px >= w || py < 0 || py >= h) return;
    const idx = py * w + px;
    if (!alphaMask[idx]) return;
    const o = idx * 3;
    // Clamping estricto [0..255] para evitar saturaciones anómalas en claros/oscuros
    floatRgb[o] = clampByte(floatRgb[o] + er * weight);
    floatRgb[o + 1] = clampByte(floatRgb[o + 1] + eg * weight);
    floatRgb[o + 2] = clampByte(floatRgb[o + 2] + eb * weight);
  };

  for (let py = 0; py < h; py++) {
    for (let px = 0; px < w; px++) {
      const p = py * w + px;
      if (!alphaMask[p]) continue;

      const r = clampByte(floatRgb[p * 3]);
      const g = clampByte(floatRgb[p * 3 + 1]);
      const b = clampByte(floatRgb[p * 3 + 2]);
      const targetLab = rgbToLab(r, g, b);

      const single = findBestBlock(targetLab, eligible, useTopFace, px + py, settings.blockBalancing);
      let chosenRgb = useTopFace ? single.block.topRgb : single.block.sideRgb;
      matchedMain[p] = single.block.id;

      if (useDoubleGlass && glassCombos.length > 0) {
        let bestCombo: GlassCombo | null = null;
        let bestComboDe = single.deltaE - 1.2; // Solo añade cristal si mejora perceptiblemente el tono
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

  // Construir grilla 3D según el modo elegido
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

  if (settings.mode === 'relief_25d') {
    const sizeX = w;
    const sizeY = Math.min(384, h);
    const maxDepth = Math.max(3, Math.min(32, settings.targetDepth));
    const sizeZ = maxDepth;
    const rawIds = new Array<string>(sizeX * sizeY * sizeZ).fill('');
    const support = new Uint8Array(sizeX * sizeY * sizeZ);
    const lin = (x: number, y: number, z: number) => x + z * sizeX + y * sizeX * sizeZ;

    // Calculamos distancia al borde de silueta para dar volumen orgánico simétrico adelante/atrás
    const distMap = new Int16Array(w * h);
    for (let i = 0; i < w * h; i++) {
      distMap[i] = alphaMask[i] ? 999 : 0;
    }
    for (let py = 0; py < h; py++) {
      for (let px = 0; px < w; px++) {
        const i = py * w + px;
        if (!alphaMask[i]) continue;
        const top = py > 0 ? distMap[(py - 1) * w + px] : 0;
        const left = px > 0 ? distMap[py * w + (px - 1)] : 0;
        distMap[i] = Math.min(distMap[i], Math.min(top, left) + 1);
      }
    }
    for (let py = h - 1; py >= 0; py--) {
      for (let px = w - 1; px >= 0; px--) {
        const i = py * w + px;
        if (!alphaMask[i]) continue;
        const bot = py + 1 < h ? distMap[(py + 1) * w + px] : 0;
        const right = px + 1 < w ? distMap[py * w + (px + 1)] : 0;
        distMap[i] = Math.min(distMap[i], Math.min(bot, right) + 1);
      }
    }

    const centerZ = Math.floor(sizeZ / 2);
    for (let py = 0; py < sizeY; py++) {
      const y = sizeY - 1 - py;
      for (let x = 0; x < sizeX; x++) {
        const p = py * w + x;
        const blockId = matchedMain[p];
        if (!blockId) continue;

        const lum = (img.rgba[p * 4] * 0.299 + img.rgba[p * 4 + 1] * 0.587 + img.rgba[p * 4 + 2] * 0.114) / 255;
        const edgeFactor = Math.min(1, distMap[p] / 5);
        const halfSpan = Math.max(
          0,
          Math.min(centerZ, Math.round(((maxDepth - 1) * 0.5) * (0.35 + 0.65 * edgeFactor * (0.45 + 0.55 * lum))))
        );

        for (let z = centerZ - halfSpan; z <= centerZ + halfSpan; z++) {
          if (z >= 0 && z < sizeZ) {
            rawIds[lin(x, y, z)] = blockId;
          }
        }
      }
    }

    if (settings.hollow3D) {
      applyTransparencyAwareHollowing(sizeX, sizeY, sizeZ, rawIds, support, settings.internalSupportPillars);
    }

    return finalizeGrid(sizeX, sizeY, sizeZ, rawIds, support, settings, false, startTime);
  }

  // Mural Vertical 2D (o 2 capas si Doble Capa con Cristal Tintado está activo)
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

/**
 * Vaciado consciente de transparencia:
 * Solo elimina bloques interiores cuyos 6 vecinos directos existen y NO son translúcidos.
 * Opcionalmente añade pilares internos económicos para sostener techos internos en Survival.
 */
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

  // Pilares internos de adoquín cada 6 bloques bajo techos internos para construir cómodo sin volar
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

/**
 * Voxelizador local para archivos .obj / .glb (y salidas .glb de fal-ai/trellis en Fase 2)
 */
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

  // 1. Calcular Bounding Box de la malla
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

  // Escalamos manteniendo proporción exacta para encajar en la altura deseada (máx 384 bloques)
  const targetH = Math.max(8, Math.min(384, settings.targetHeight));
  const scale = (targetH - 1) / spanY;
  const sizeX = Math.max(4, Math.min(256, Math.ceil(spanX * scale) + 1));
  const sizeY = Math.max(4, Math.min(384, Math.ceil(spanY * scale) + 1));
  const sizeZ = Math.max(4, Math.min(256, Math.ceil(spanZ * scale) + 1));

  const total = sizeX * sizeY * sizeZ;
  const rawIds = new Array<string>(total).fill('');
  const support = new Uint8Array(total);
  const lin = (x: number, y: number, z: number) => x + z * sizeX + y * sizeX * sizeZ;

  // Caché rápida RGB cuantizado -> bloque para no recalcular CIEDE2000 millones de veces en mallas densas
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

  // 2. Rasterización por muestreo adaptativo baricéntrico de cada triángulo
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

  // Si NO pidió vaciar, rellenamos tramos interiores por scanline X; si pidió vaciar, aplicamos hollowing limpio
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

/**
 * Intercambia un material por otro en toda la obra ("Reskin" rápido de 1 toque estilo Build It)
 */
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
  let newPalette = [...grid.palette];

  if (existingToIdx === -1) {
    newPalette[fromIdx] = toBlockId;
  } else {
    const oldVal = fromIdx + 1;
    const newVal = existingToIdx + 1;
    for (let i = 0; i < newData.length; i++) {
      if (newData[i] === oldVal) newData[i] = newVal;
    }
  }

  // Recalcular conteo de materiales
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
