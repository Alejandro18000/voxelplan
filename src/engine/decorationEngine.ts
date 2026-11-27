import { BLOCK_MAP, getVersionMeta, isVersionSupported } from '../data/blocks';
import type {
  BuildArchetype,
  DecorationOptions,
  Language,
  MaterialCountItem,
  MinecraftVersion,
  VoxelGridSerialized
} from '../types/project';

export interface SuggestedDecorationItem {
  key: keyof DecorationOptions;
  titleEs: string;
  titleEn: string;
  descEs: string;
  descEn: string;
  recommended: boolean;
}

export function getSuggestedDecorations(
  archetype: BuildArchetype,
  mcVersion: MinecraftVersion
): SuggestedDecorationItem[] {
  const lightNameEs = isVersionSupported('1.16.5', mcVersion) ? 'Faroles y Antorchas' : 'Antorchas Medievales';
  const lightNameEn = isVersionSupported('1.16.5', mcVersion) ? 'Lanterns & Torches' : 'Medieval Torches';

  return [
    {
      key: 'lightingFixtures',
      titleEs: `✨ Iluminación Estratégica (${lightNameEs})`,
      titleEn: `✨ Strategic Lighting (${lightNameEn})`,
      descEs: 'Coloca luces en almenas, bordes y entradas. Brilla en vista nocturna y evita creepers.',
      descEn: 'Places warm lights along ledges, battlements & entrances. Glows in Night preview.',
      recommended: archetype === 'castle' || archetype === 'house'
    },
    {
      key: 'medievalWeathering',
      titleEs: '🧱 Texturizado Builder Pro (Desgaste y Musgo)',
      titleEn: '🧱 Builder Pro Weathering (Cracked & Mossy)',
      descEs: 'Intercala ladrillos musgosos, agrietados y andesita en muros grandes para quitar el aspecto plano.',
      descEn: 'Blends mossy/cracked bricks & andesite into stone walls for pro builder depth.',
      recommended: archetype === 'castle'
    },
    {
      key: 'bannersAndSpires',
      titleEs: '🚩 Estandartes y Banderas en Torres',
      titleEn: '🚩 Spire Banners & Flags',
      descEs: 'Corona las torres y puntas más altas con mástiles y estandartes reales.',
      descEn: 'Crowns the tallest spires & towers with royal flags.',
      recommended: archetype === 'castle'
    },
    {
      key: 'baseFoliage',
      titleEs: '🌿 Vegetación y Jardineras en la Base',
      titleEn: '🌿 Foundation Foliage & Hedges',
      descEs: 'Añade arbustos de hojas y musgo rodeando la base o el acantilado.',
      descEn: 'Adds leaf bushes & moss hugging the lower walls or cliffside.',
      recommended: archetype === 'castle' || archetype === 'house' || archetype === 'terrain'
    },
    {
      key: 'monumentPedestal',
      titleEs: '🏛️ Pedestal Monumental Escalonado con Luz',
      titleEn: '🏛️ Lit Stepped Monument Pedestal',
      descEs: 'Añade una base escalonada de 3 pisos con linternas marinas en las esquinas.',
      descEn: 'Adds a grand 3-tier stepped base with corner sea lanterns.',
      recommended: archetype === 'statue' || archetype === 'mural'
    }
  ];
}

export function getDefaultDecorationsForArchetype(archetype: BuildArchetype): DecorationOptions {
  return {
    lightingFixtures: archetype === 'castle' || archetype === 'house',
    medievalWeathering: archetype === 'castle',
    bannersAndSpires: archetype === 'castle',
    baseFoliage: archetype === 'castle' || archetype === 'house',
    monumentPedestal: archetype === 'statue'
  };
}

function hash3(x: number, y: number, z: number): number {
  let h = (x * 374761393) ^ (y * 668265263) ^ (z * 2147483647);
  h = (h ^ (h >> 13)) * 1274126177;
  return ((h ^ (h >> 16)) >>> 0) / 4294967295;
}

/**
 * Aplica de forma 100% reversible las decoraciones sugeridas sobre una grilla base.
 * Contabiliza los bloques decorativos aparte para que el usuario decida si construirlos o no.
 */
export function applyContextualDecorations(
  baseGrid: VoxelGridSerialized,
  options: DecorationOptions,
  mcVersion: MinecraftVersion
): VoxelGridSerialized {
  const anyActive =
    options.medievalWeathering ||
    options.lightingFixtures ||
    options.bannersAndSpires ||
    options.baseFoliage ||
    options.monumentPedestal;

  if (!anyActive) return baseGrid;

  const maxH = getVersionMeta(mcVersion).maxHeight;
  const padYBottom = options.monumentPedestal && baseGrid.sizeY + 3 <= maxH ? 3 : 0;
  const padYTop = (options.bannersAndSpires || options.lightingFixtures) && baseGrid.sizeY + padYBottom + 3 <= maxH ? 3 : 0;
  const padXZ = options.monumentPedestal ? 2 : 0;

  const sizeX = baseGrid.sizeX + padXZ * 2;
  const sizeY = baseGrid.sizeY + padYBottom + padYTop;
  const sizeZ = baseGrid.sizeZ + padXZ * 2;
  const total = sizeX * sizeY * sizeZ;

  const palette = [...baseGrid.palette];
  const paletteIdxMap = new Map<string, number>();
  palette.forEach((id, i) => paletteIdxMap.set(id, i + 1));

  const getOrAddBlockIdx = (blockId: string): number => {
    const existing = paletteIdxMap.get(blockId);
    if (existing) return existing;
    palette.push(blockId);
    const idx = palette.length;
    paletteIdxMap.set(blockId, idx);
    return idx;
  };

  const data = new Uint16Array(total);
  const supportMask = new Uint8Array(total);
  const floatingMask = new Uint8Array(total);
  const decorativeMask = new Uint8Array(total);

  const oldLin = (x: number, y: number, z: number) =>
    x + z * baseGrid.sizeX + y * baseGrid.sizeX * baseGrid.sizeZ;
  const lin = (x: number, y: number, z: number) => x + z * sizeX + y * sizeX * sizeZ;

  // Copiar estructura base al lienzo expandido
  for (let y = 0; y < baseGrid.sizeY; y++) {
    for (let z = 0; z < baseGrid.sizeZ; z++) {
      for (let x = 0; x < baseGrid.sizeX; x++) {
        const src = oldLin(x, y, z);
        const v = baseGrid.data[src];
        if (v === 0) continue;
        const dst = lin(x + padXZ, y + padYBottom, z + padXZ);
        data[dst] = v;
        supportMask[dst] = baseGrid.supportMask[src];
        floatingMask[dst] = baseGrid.floatingMask[src];
      }
    }
  }

  // 1. PEDESTAL MONUMENTAL ESCALONADO (3 niveles + linternas en esquinas)
  if (padYBottom === 3) {
    const baseStoneId = isVersionSupported('1.17.1', mcVersion)
      ? 'minecraft:polished_deepslate'
      : 'minecraft:stone_bricks';
    const trimId = 'minecraft:quartz_block';
    const lampId = 'minecraft:sea_lantern';
    const baseIdx = getOrAddBlockIdx(baseStoneId);
    const trimIdx = getOrAddBlockIdx(trimId);
    const lampIdx = getOrAddBlockIdx(lampId);

    for (let step = 0; step < 3; step++) {
      const margin = step;
      for (let z = margin; z < sizeZ - margin; z++) {
        for (let x = margin; x < sizeX - margin; x++) {
          const isEdge =
            x === margin || x === sizeX - 1 - margin || z === margin || z === sizeZ - 1 - margin;
          const isCorner =
            (x === margin || x === sizeX - 1 - margin) &&
            (z === margin || z === sizeZ - 1 - margin);
          const idx = lin(x, step, z);
          if (step === 2 && isCorner) {
            data[idx] = lampIdx;
          } else if (step === 1 && isEdge) {
            data[idx] = trimIdx;
          } else {
            data[idx] = baseIdx;
          }
          decorativeMask[idx] = 1;
        }
      }
    }
  }

  // 2. TEXTURIZADO MEDIEVAL BUILDER PRO (ladrillos musgosos/agrietados en muros de piedra)
  if (options.medievalWeathering) {
    const mossyIdx = getOrAddBlockIdx('minecraft:mossy_stone_bricks');
    const crackedIdx = getOrAddBlockIdx('minecraft:cracked_stone_bricks');
    const andesiteIdx = getOrAddBlockIdx('minecraft:andesite');
    const stoneLike = new Set([
      'minecraft:stone',
      'minecraft:stone_bricks',
      'minecraft:smooth_stone',
      'minecraft:cobblestone',
      'minecraft:sandstone',
      'minecraft:smooth_sandstone',
      'minecraft:tuff'
    ]);

    for (let y = padYBottom; y < padYBottom + baseGrid.sizeY; y++) {
      const relY = (y - padYBottom) / Math.max(1, baseGrid.sizeY);
      for (let z = 0; z < sizeZ; z++) {
        for (let x = 0; x < sizeX; x++) {
          const i = lin(x, y, z);
          const v = data[i];
          if (v === 0 || supportMask[i]) continue;
          const id = palette[v - 1];
          if (!stoneLike.has(id)) continue;

          const r = hash3(x, y, z);
          if (relY < 0.35 && r < 0.17) {
            data[i] = mossyIdx;
            decorativeMask[i] = 1;
          } else if (r > 0.85) {
            data[i] = crackedIdx;
            decorativeMask[i] = 1;
          } else if (r > 0.78 && r <= 0.85 && id !== 'minecraft:sandstone' && id !== 'minecraft:smooth_sandstone') {
            data[i] = andesiteIdx;
            decorativeMask[i] = 1;
          }
        }
      }
    }
  }

  // 3. VEGETACIÓN EN BASE / ACANTILADO (Hojas de roble + musgo)
  if (options.baseFoliage) {
    const leavesIdx = getOrAddBlockIdx('minecraft:oak_leaves');
    const mossId = isVersionSupported('1.17.1', mcVersion) ? 'minecraft:moss_block' : 'minecraft:grass_block';
    const mossIdx = getOrAddBlockIdx(mossId);
    const maxFoliageY = Math.min(sizeY - 2, padYBottom + Math.max(3, Math.floor(baseGrid.sizeY * 0.22)));

    for (let y = padYBottom; y <= maxFoliageY; y++) {
      for (let z = 1; z < sizeZ - 1; z++) {
        for (let x = 1; x < sizeX - 1; x++) {
          const i = lin(x, y, z);
          if (data[i] !== 0) continue;
          // Adyacente a la fachada exterior inferior
          const touchesWall =
            data[lin(x - 1, y, z)] !== 0 ||
            data[lin(x + 1, y, z)] !== 0 ||
            data[lin(x, y, z - 1)] !== 0 ||
            data[lin(x, y, z + 1)] !== 0;
          const hasFloor = y === padYBottom || data[lin(x, y - 1, z)] !== 0;
          if (!touchesWall || !hasFloor) continue;

          const r = hash3(x * 3, y * 5, z * 7);
          if (r < 0.28) {
            data[i] = y === padYBottom && r < 0.14 ? mossIdx : leavesIdx;
            decorativeMask[i] = 1;
          }
        }
      }
    }
  }

  // 4. ILUMINACIÓN ESTRATÉGICA (Faroles en 1.16.5+ o Antorchas en 1.12.2 en cornisas/almenas)
  if (options.lightingFixtures) {
    const lightId = isVersionSupported('1.16.5', mcVersion) ? 'minecraft:lantern' : 'minecraft:torch';
    const lightIdx = getOrAddBlockIdx(lightId);

    for (let z = 0; z < sizeZ; z++) {
      for (let x = 0; x < sizeX; x++) {
        if ((x + z) % 6 !== 0 || x % 3 !== 0) continue;
        // Buscar una cornisa expuesta en altura media/alta o entrada inferior
        for (let y = sizeY - 2; y >= padYBottom; y--) {
          const below = data[lin(x, y, z)];
          const above = data[lin(x, y + 1, z)];
          if (below !== 0 && above === 0) {
            const belowDef = BLOCK_MAP.get(palette[below - 1]);
            if (belowDef && !belowDef.isDecorative && !belowDef.isCarpet && !belowDef.translucent) {
              const target = lin(x, y + 1, z);
              data[target] = lightIdx;
              decorativeMask[target] = 1;
            }
            break;
          }
        }
      }
    }
  }

  // 5. ESTANDARTES EN LAS PUNTAS DE LAS TORRES MÁS ALTAS
  if (options.bannersAndSpires && padYTop >= 2) {
    const ironIdx = getOrAddBlockIdx('minecraft:iron_bars');
    const bannerIdx = getOrAddBlockIdx('minecraft:red_banner');

    // Mapa de altura máxima por columna (x, z)
    const topYMap = new Int16Array(sizeX * sizeZ).fill(-1);
    let globalMaxY = 0;
    for (let z = 0; z < sizeZ; z++) {
      for (let x = 0; x < sizeX; x++) {
        for (let y = sizeY - 1; y >= padYBottom; y--) {
          const v = data[lin(x, y, z)];
          if (v !== 0 && !decorativeMask[lin(x, y, z)]) {
            topYMap[z * sizeX + x] = y;
            if (y > globalMaxY) globalMaxY = y;
            break;
          }
        }
      }
    }

    // Encontrar hasta 5 picos locales prominentes (separados al menos 6 bloques)
    const peaks: Array<{ x: number; y: number; z: number }> = [];
    const minPeakY = Math.max(padYBottom + 4, Math.floor(globalMaxY * 0.72));

    for (let z = 1; z < sizeZ - 1; z++) {
      for (let x = 1; x < sizeX - 1; x++) {
        const y = topYMap[z * sizeX + x];
        if (y < minPeakY) continue;
        if (
          y >= topYMap[z * sizeX + (x - 1)] &&
          y >= topYMap[z * sizeX + (x + 1)] &&
          y >= topYMap[(z - 1) * sizeX + x] &&
          y >= topYMap[(z + 1) * sizeX + x]
        ) {
          peaks.push({ x, y, z });
        }
      }
    }

    peaks.sort((a, b) => b.y - a.y);
    const chosen: Array<{ x: number; y: number; z: number }> = [];
    for (const pk of peaks) {
      if (chosen.length >= 5) break;
      const farEnough = chosen.every((c) => Math.hypot(c.x - pk.x, c.z - pk.z) >= 7);
      if (farEnough && pk.y + 2 < sizeY) {
        chosen.push(pk);
        const mast1 = lin(pk.x, pk.y + 1, pk.z);
        const flagTop = lin(pk.x, pk.y + 2, pk.z);
        data[mast1] = ironIdx;
        decorativeMask[mast1] = 1;
        data[flagTop] = bannerIdx;
        decorativeMask[flagTop] = 1;
      }
    }
  }

  // Recalcular resumen de materiales incluyendo desglose decorativo aparte
  const counts = new Map<string, number>();
  const supCounts = new Map<string, number>();
  const decCounts = new Map<string, number>();
  let nonAirCount = 0;

  for (let i = 0; i < total; i++) {
    const v = data[i];
    if (v === 0) continue;
    nonAirCount++;
    const bId = palette[v - 1];
    counts.set(bId, (counts.get(bId) ?? 0) + 1);
    if (supportMask[i]) supCounts.set(bId, (supCounts.get(bId) ?? 0) + 1);
    if (decorativeMask[i]) decCounts.set(bId, (decCounts.get(bId) ?? 0) + 1);
  }

  const materials: MaterialCountItem[] = Array.from(counts.entries())
    .map(([blockId, totalCount]) => ({
      blockId,
      totalCount,
      supportCount: supCounts.get(blockId) ?? 0,
      decorativeCount: decCounts.get(blockId) ?? 0,
      stacks: Math.floor(totalCount / 64),
      remainder: totalCount % 64,
      shulkers: Number((totalCount / 1728).toFixed(2))
    }))
    .sort((a, b) => b.totalCount - a.totalCount);

  return {
    ...baseGrid,
    sizeX,
    sizeY,
    sizeZ,
    data,
    supportMask,
    floatingMask,
    decorativeMask,
    palette,
    materials,
    nonAirCount
  };
}

export function estimateSurvivalBuildTime(nonAirCount: number, lang: Language): string {
  // Velocidad realista en Survival (~14 bloques/minuto contando andamios y cambio de inventario)
  const totalMinutes = Math.max(5, Math.round(nonAirCount / 14));
  const hours = Math.floor(totalMinutes / 60);
  const mins = totalMinutes % 60;
  if (hours === 0) return lang === 'es' ? `~${mins} min` : `~${mins} min`;
  return lang === 'es' ? `~${hours} h ${mins} min` : `~${hours}h ${mins}m`;
}
