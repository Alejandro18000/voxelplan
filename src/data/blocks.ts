import type {
  BlockDefinition,
  MaterialCountItem,
  MinecraftVersion,
  SurvivalPreset,
  VoxelGridSerialized
} from '../types/project';
import { ciede2000, rgbToLab } from '../engine/colorScience';

export interface VersionMetadata {
  version: MinecraftVersion;
  order: number;
  labelEs: string;
  labelEn: string;
  minY: number;
  maxY: number;
  maxHeight: number;
  notesEs: string;
  notesEn: string;
}

export const MINECRAFT_VERSIONS: VersionMetadata[] = [
  {
    version: '26.4',
    order: 11,
    labelEs: '26.4 — Deep Freeze (Nov 2026)',
    labelEn: '26.4 — Deep Freeze (Nov 2026)',
    minY: -64,
    maxY: 320,
    maxHeight: 384,
    notesEs: 'Incluye ladrillos de hielo compacto, nieve, calcita pulida y todos los bloques anteriores.',
    notesEn: 'Includes packed ice bricks, snow bricks, polished calcite and all earlier blocks.'
  },
  {
    version: '26.3',
    order: 10,
    labelEs: '26.3 — Wilderness Bound',
    labelEn: '26.3 — Wilderness Bound',
    minY: -64,
    maxY: 320,
    maxHeight: 384,
    notesEs: 'Añade tablones moteados y paja tejida; formato .nbt con claves duales.',
    notesEn: 'Adds dappled planks & thatch; dual-key .nbt format.'
  },
  {
    version: '26.2',
    order: 9,
    labelEs: '26.2 — Chaos Cubed',
    labelEn: '26.2 — Chaos Cubed',
    minY: -64,
    maxY: 320,
    maxHeight: 384,
    notesEs: 'Añade bloques de azufre y cinabrio.',
    notesEn: 'Adds sulfur stone & cinnabar sets.'
  },
  {
    version: '26.1',
    order: 8,
    labelEs: '26.1 — Tiny Takeover',
    labelEn: '26.1 — Tiny Takeover',
    minY: -64,
    maxY: 320,
    maxHeight: 384,
    notesEs: 'Primer Game Drop de 2026 (altura 384).',
    notesEn: 'First 2026 Game Drop (384 height).'
  },
  {
    version: '1.21.4',
    order: 7,
    labelEs: '1.21.4 — Tricky Trials / Pale Garden',
    labelEn: '1.21.4 — Tricky Trials / Pale Garden',
    minY: -64,
    maxY: 320,
    maxHeight: 384,
    notesEs: 'Incluye ladrillos de toba, roble pálido y ladrillos de resina (sin bloques 2026).',
    notesEn: 'Includes tuff bricks, pale oak & resin bricks (no 2026 drops).'
  },
  {
    version: '1.20.4',
    order: 6,
    labelEs: '1.20.4 — Trails & Tales',
    labelEn: '1.20.4 — Trails & Tales',
    minY: -64,
    maxY: 320,
    maxHeight: 384,
    notesEs: 'Incluye madera de cerezo y bambú; sin roble pálido, resina ni ladrillos de toba.',
    notesEn: 'Includes cherry & bamboo wood; excludes pale oak, resin & tuff bricks.'
  },
  {
    version: '1.19.4',
    order: 5,
    labelEs: '1.19.4 — The Wild Update',
    labelEn: '1.19.4 — The Wild Update',
    minY: -64,
    maxY: 320,
    maxHeight: 384,
    notesEs: 'Incluye ladrillos de barro y manglar; sin cerezo ni bambú.',
    notesEn: 'Includes mud bricks & mangrove; excludes cherry & bamboo.'
  },
  {
    version: '1.18.2',
    order: 4,
    labelEs: '1.18.2 — Caves & Cliffs II',
    labelEn: '1.18.2 — Caves & Cliffs II',
    minY: -64,
    maxY: 320,
    maxHeight: 384,
    notesEs: 'Primera versión con 384 bloques de altura (-64 a 320); sin barro ni manglar.',
    notesEn: 'First 384-height version (-64 to 320); excludes mud & mangrove.'
  },
  {
    version: '1.17.1',
    order: 3,
    labelEs: '1.17.1 — Caves & Cliffs I (Máx 256Y)',
    labelEn: '1.17.1 — Caves & Cliffs I (Max 256Y)',
    minY: 0,
    maxY: 255,
    maxHeight: 256,
    notesEs: 'Incluye pizarra profunda, cobre, calcita, toba y musgo; límite de altura 256.',
    notesEn: 'Adds deepslate, copper, calcite, tuff & moss; 256 max height.'
  },
  {
    version: '1.16.5',
    order: 2,
    labelEs: '1.16.5 — Nether Update (Máx 256Y)',
    labelEn: '1.16.5 — Nether Update (Max 256Y)',
    minY: 0,
    maxY: 255,
    maxHeight: 256,
    notesEs: 'Incluye piedra negra, carmesí/distorsionado y faroles; SIN pizarra profunda ni cobre.',
    notesEn: 'Includes blackstone, crimson/warped & lanterns; NO deepslate or copper.'
  },
  {
    version: '1.12.2',
    order: 1,
    labelEs: '1.12.2 — Clásico / Mods (Máx 256Y)',
    labelEn: '1.12.2 — Classic / Modded (Max 256Y)',
    minY: 0,
    maxY: 255,
    maxHeight: 256,
    notesEs: 'Límite 256Y. Incluye concreto, lana y terracota; sin piedra negra, faroles, cobre ni pizarra profunda.',
    notesEn: '256Y limit. Concrete, wool & terracotta; no blackstone, lanterns, copper or deepslate.'
  }
];

const VERSION_ORDER: Record<MinecraftVersion, number> = Object.fromEntries(
  MINECRAFT_VERSIONS.map((v) => [v.version, v.order])
) as Record<MinecraftVersion, number>;

export function getVersionMeta(version: MinecraftVersion): VersionMetadata {
  return MINECRAFT_VERSIONS.find((v) => v.version === version) ?? MINECRAFT_VERSIONS[0];
}

export function isVersionSupported(
  blockMinVersion: MinecraftVersion,
  selectedVersion: MinecraftVersion,
  blockMaxVersion?: MinecraftVersion
): boolean {
  const sel = VERSION_ORDER[selectedVersion] ?? 11;
  const min = VERSION_ORDER[blockMinVersion] ?? 1;
  const max = blockMaxVersion ? VERSION_ORDER[blockMaxVersion] ?? 11 : 99;
  return sel >= min && sel <= max;
}

const RAW_BLOCKS: BlockDefinition[] = [
  // ================= CONCRETO (1.12.2+) =================
  { id: 'minecraft:white_concrete', nameEs: 'Concreto Blanco', nameEn: 'White Concrete', category: 'concrete', minVersion: '1.12.2', topRgb: [207, 213, 214], sideRgb: [207, 213, 214], pattern: 'smooth', noiseLevel: 1, survivalTier: 'mid', matchingCarpetId: 'minecraft:white_carpet' },
  { id: 'minecraft:light_gray_concrete', nameEs: 'Concreto Gris Claro', nameEn: 'Light Gray Concrete', category: 'concrete', minVersion: '1.12.2', topRgb: [125, 125, 115], sideRgb: [125, 125, 115], pattern: 'smooth', noiseLevel: 1, survivalTier: 'mid', matchingCarpetId: 'minecraft:light_gray_carpet' },
  { id: 'minecraft:gray_concrete', nameEs: 'Concreto Gris', nameEn: 'Gray Concrete', category: 'concrete', minVersion: '1.12.2', topRgb: [54, 57, 61], sideRgb: [54, 57, 61], pattern: 'smooth', noiseLevel: 1, survivalTier: 'mid', matchingCarpetId: 'minecraft:gray_carpet' },
  { id: 'minecraft:black_concrete', nameEs: 'Concreto Negro', nameEn: 'Black Concrete', category: 'concrete', minVersion: '1.12.2', topRgb: [8, 10, 15], sideRgb: [8, 10, 15], pattern: 'smooth', noiseLevel: 1, survivalTier: 'mid', matchingCarpetId: 'minecraft:black_carpet' },
  { id: 'minecraft:brown_concrete', nameEs: 'Concreto Marrón', nameEn: 'Brown Concrete', category: 'concrete', minVersion: '1.12.2', topRgb: [96, 59, 31], sideRgb: [96, 59, 31], pattern: 'smooth', noiseLevel: 1, survivalTier: 'mid', matchingCarpetId: 'minecraft:brown_carpet' },
  { id: 'minecraft:red_concrete', nameEs: 'Concreto Rojo', nameEn: 'Red Concrete', category: 'concrete', minVersion: '1.12.2', topRgb: [142, 32, 32], sideRgb: [142, 32, 32], pattern: 'smooth', noiseLevel: 1, survivalTier: 'mid', matchingCarpetId: 'minecraft:red_carpet' },
  { id: 'minecraft:orange_concrete', nameEs: 'Concreto Naranja', nameEn: 'Orange Concrete', category: 'concrete', minVersion: '1.12.2', topRgb: [224, 97, 0], sideRgb: [224, 97, 0], pattern: 'smooth', noiseLevel: 1, survivalTier: 'mid', matchingCarpetId: 'minecraft:orange_carpet' },
  { id: 'minecraft:yellow_concrete', nameEs: 'Concreto Amarillo', nameEn: 'Yellow Concrete', category: 'concrete', minVersion: '1.12.2', topRgb: [240, 175, 21], sideRgb: [240, 175, 21], pattern: 'smooth', noiseLevel: 1, survivalTier: 'mid', matchingCarpetId: 'minecraft:yellow_carpet' },
  { id: 'minecraft:lime_concrete', nameEs: 'Concreto Verde Lima', nameEn: 'Lime Concrete', category: 'concrete', minVersion: '1.12.2', topRgb: [94, 168, 24], sideRgb: [94, 168, 24], pattern: 'smooth', noiseLevel: 1, survivalTier: 'mid', matchingCarpetId: 'minecraft:lime_carpet' },
  { id: 'minecraft:green_concrete', nameEs: 'Concreto Verde', nameEn: 'Green Concrete', category: 'concrete', minVersion: '1.12.2', topRgb: [73, 91, 36], sideRgb: [73, 91, 36], pattern: 'smooth', noiseLevel: 1, survivalTier: 'mid', matchingCarpetId: 'minecraft:green_carpet' },
  { id: 'minecraft:cyan_concrete', nameEs: 'Concreto Cian', nameEn: 'Cyan Concrete', category: 'concrete', minVersion: '1.12.2', topRgb: [21, 119, 136], sideRgb: [21, 119, 136], pattern: 'smooth', noiseLevel: 1, survivalTier: 'mid', matchingCarpetId: 'minecraft:cyan_carpet' },
  { id: 'minecraft:light_blue_concrete', nameEs: 'Concreto Azul Claro', nameEn: 'Light Blue Concrete', category: 'concrete', minVersion: '1.12.2', topRgb: [35, 137, 198], sideRgb: [35, 137, 198], pattern: 'smooth', noiseLevel: 1, survivalTier: 'mid', matchingCarpetId: 'minecraft:light_blue_carpet' },
  { id: 'minecraft:blue_concrete', nameEs: 'Concreto Azul', nameEn: 'Blue Concrete', category: 'concrete', minVersion: '1.12.2', topRgb: [44, 46, 143], sideRgb: [44, 46, 143], pattern: 'smooth', noiseLevel: 1, survivalTier: 'mid', matchingCarpetId: 'minecraft:blue_carpet' },
  { id: 'minecraft:purple_concrete', nameEs: 'Concreto Morado', nameEn: 'Purple Concrete', category: 'concrete', minVersion: '1.12.2', topRgb: [100, 31, 156], sideRgb: [100, 31, 156], pattern: 'smooth', noiseLevel: 1, survivalTier: 'mid', matchingCarpetId: 'minecraft:purple_carpet' },
  { id: 'minecraft:magenta_concrete', nameEs: 'Concreto Magenta', nameEn: 'Magenta Concrete', category: 'concrete', minVersion: '1.12.2', topRgb: [169, 48, 159], sideRgb: [169, 48, 159], pattern: 'smooth', noiseLevel: 1, survivalTier: 'mid', matchingCarpetId: 'minecraft:magenta_carpet' },
  { id: 'minecraft:pink_concrete', nameEs: 'Concreto Rosa', nameEn: 'Pink Concrete', category: 'concrete', minVersion: '1.12.2', topRgb: [213, 101, 142], sideRgb: [213, 101, 142], pattern: 'smooth', noiseLevel: 1, survivalTier: 'mid', matchingCarpetId: 'minecraft:pink_carpet' },

  // ================= LANA (1.12.2+) =================
  { id: 'minecraft:white_wool', nameEs: 'Lana Blanca', nameEn: 'White Wool', category: 'wool', minVersion: '1.12.2', topRgb: [233, 236, 236], sideRgb: [233, 236, 236], pattern: 'wool', noiseLevel: 2, survivalTier: 'starter', flammable: true, matchingCarpetId: 'minecraft:white_carpet' },
  { id: 'minecraft:light_gray_wool', nameEs: 'Lana Gris Claro', nameEn: 'Light Gray Wool', category: 'wool', minVersion: '1.12.2', topRgb: [142, 142, 134], sideRgb: [142, 142, 134], pattern: 'wool', noiseLevel: 2, survivalTier: 'starter', flammable: true, matchingCarpetId: 'minecraft:light_gray_carpet' },
  { id: 'minecraft:gray_wool', nameEs: 'Lana Gris', nameEn: 'Gray Wool', category: 'wool', minVersion: '1.12.2', topRgb: [62, 68, 71], sideRgb: [62, 68, 71], pattern: 'wool', noiseLevel: 2, survivalTier: 'starter', flammable: true, matchingCarpetId: 'minecraft:gray_carpet' },
  { id: 'minecraft:black_wool', nameEs: 'Lana Negra', nameEn: 'Black Wool', category: 'wool', minVersion: '1.12.2', topRgb: [20, 21, 25], sideRgb: [20, 21, 25], pattern: 'wool', noiseLevel: 2, survivalTier: 'starter', flammable: true, matchingCarpetId: 'minecraft:black_carpet' },
  { id: 'minecraft:brown_wool', nameEs: 'Lana Marrón', nameEn: 'Brown Wool', category: 'wool', minVersion: '1.12.2', topRgb: [114, 71, 40], sideRgb: [114, 71, 40], pattern: 'wool', noiseLevel: 2, survivalTier: 'starter', flammable: true, matchingCarpetId: 'minecraft:brown_carpet' },
  { id: 'minecraft:red_wool', nameEs: 'Lana Roja', nameEn: 'Red Wool', category: 'wool', minVersion: '1.12.2', topRgb: [160, 39, 34], sideRgb: [160, 39, 34], pattern: 'wool', noiseLevel: 2, survivalTier: 'starter', flammable: true, matchingCarpetId: 'minecraft:red_carpet' },
  { id: 'minecraft:orange_wool', nameEs: 'Lana Naranja', nameEn: 'Orange Wool', category: 'wool', minVersion: '1.12.2', topRgb: [240, 118, 19], sideRgb: [240, 118, 19], pattern: 'wool', noiseLevel: 2, survivalTier: 'starter', flammable: true, matchingCarpetId: 'minecraft:orange_carpet' },
  { id: 'minecraft:yellow_wool', nameEs: 'Lana Amarilla', nameEn: 'Yellow Wool', category: 'wool', minVersion: '1.12.2', topRgb: [248, 197, 39], sideRgb: [248, 197, 39], pattern: 'wool', noiseLevel: 2, survivalTier: 'starter', flammable: true, matchingCarpetId: 'minecraft:yellow_carpet' },
  { id: 'minecraft:lime_wool', nameEs: 'Lana Verde Lima', nameEn: 'Lime Wool', category: 'wool', minVersion: '1.12.2', topRgb: [112, 185, 25], sideRgb: [112, 185, 25], pattern: 'wool', noiseLevel: 2, survivalTier: 'starter', flammable: true, matchingCarpetId: 'minecraft:lime_carpet' },
  { id: 'minecraft:green_wool', nameEs: 'Lana Verde', nameEn: 'Green Wool', category: 'wool', minVersion: '1.12.2', topRgb: [84, 109, 27], sideRgb: [84, 109, 27], pattern: 'wool', noiseLevel: 2, survivalTier: 'starter', flammable: true, matchingCarpetId: 'minecraft:green_carpet' },
  { id: 'minecraft:cyan_wool', nameEs: 'Lana Cian', nameEn: 'Cyan Wool', category: 'wool', minVersion: '1.12.2', topRgb: [21, 137, 145], sideRgb: [21, 137, 145], pattern: 'wool', noiseLevel: 2, survivalTier: 'starter', flammable: true, matchingCarpetId: 'minecraft:cyan_carpet' },
  { id: 'minecraft:light_blue_wool', nameEs: 'Lana Azul Claro', nameEn: 'Light Blue Wool', category: 'wool', minVersion: '1.12.2', topRgb: [58, 175, 217], sideRgb: [58, 175, 217], pattern: 'wool', noiseLevel: 2, survivalTier: 'starter', flammable: true, matchingCarpetId: 'minecraft:light_blue_carpet' },
  { id: 'minecraft:blue_wool', nameEs: 'Lana Azul', nameEn: 'Blue Wool', category: 'wool', minVersion: '1.12.2', topRgb: [53, 57, 157], sideRgb: [53, 57, 157], pattern: 'wool', noiseLevel: 2, survivalTier: 'starter', flammable: true, matchingCarpetId: 'minecraft:blue_carpet' },
  { id: 'minecraft:purple_wool', nameEs: 'Lana Morada', nameEn: 'Purple Wool', category: 'wool', minVersion: '1.12.2', topRgb: [121, 42, 172], sideRgb: [121, 42, 172], pattern: 'wool', noiseLevel: 2, survivalTier: 'starter', flammable: true, matchingCarpetId: 'minecraft:purple_carpet' },
  { id: 'minecraft:magenta_wool', nameEs: 'Lana Magenta', nameEn: 'Magenta Wool', category: 'wool', minVersion: '1.12.2', topRgb: [189, 68, 179], sideRgb: [189, 68, 179], pattern: 'wool', noiseLevel: 2, survivalTier: 'starter', flammable: true, matchingCarpetId: 'minecraft:magenta_carpet' },
  { id: 'minecraft:pink_wool', nameEs: 'Lana Rosa', nameEn: 'Pink Wool', category: 'wool', minVersion: '1.12.2', topRgb: [237, 141, 172], sideRgb: [237, 141, 172], pattern: 'wool', noiseLevel: 2, survivalTier: 'starter', flammable: true, matchingCarpetId: 'minecraft:pink_carpet' },

  // ================= TERRACOTA (1.12.2+, legacyId hardened_clay) =================
  { id: 'minecraft:terracotta', legacyId: 'minecraft:hardened_clay', nameEs: 'Terracota', nameEn: 'Terracotta', category: 'terracotta', minVersion: '1.12.2', topRgb: [152, 94, 67], sideRgb: [152, 94, 67], pattern: 'smooth', noiseLevel: 1, survivalTier: 'mid', matchingCarpetId: 'minecraft:orange_carpet' },
  { id: 'minecraft:white_terracotta', legacyId: 'minecraft:stained_hardened_clay', nameEs: 'Terracota Blanca', nameEn: 'White Terracotta', category: 'terracotta', minVersion: '1.12.2', topRgb: [209, 178, 161], sideRgb: [209, 178, 161], pattern: 'smooth', noiseLevel: 1, survivalTier: 'mid', matchingCarpetId: 'minecraft:white_carpet' },
  { id: 'minecraft:light_gray_terracotta', nameEs: 'Terracota Gris Claro', nameEn: 'Light Gray Terracotta', category: 'terracotta', minVersion: '1.12.2', topRgb: [135, 106, 97], sideRgb: [135, 106, 97], pattern: 'smooth', noiseLevel: 1, survivalTier: 'mid', matchingCarpetId: 'minecraft:light_gray_carpet' },
  { id: 'minecraft:gray_terracotta', nameEs: 'Terracota Gris', nameEn: 'Gray Terracotta', category: 'terracotta', minVersion: '1.12.2', topRgb: [57, 42, 35], sideRgb: [57, 42, 35], pattern: 'smooth', noiseLevel: 1, survivalTier: 'mid', matchingCarpetId: 'minecraft:gray_carpet' },
  { id: 'minecraft:black_terracotta', nameEs: 'Terracota Negra', nameEn: 'Black Terracotta', category: 'terracotta', minVersion: '1.12.2', topRgb: [37, 22, 16], sideRgb: [37, 22, 16], pattern: 'smooth', noiseLevel: 1, survivalTier: 'mid', matchingCarpetId: 'minecraft:black_carpet' },
  { id: 'minecraft:brown_terracotta', nameEs: 'Terracota Marrón', nameEn: 'Brown Terracotta', category: 'terracotta', minVersion: '1.12.2', topRgb: [77, 51, 35], sideRgb: [77, 51, 35], pattern: 'smooth', noiseLevel: 1, survivalTier: 'mid', matchingCarpetId: 'minecraft:brown_carpet' },
  { id: 'minecraft:red_terracotta', nameEs: 'Terracota Roja', nameEn: 'Red Terracotta', category: 'terracotta', minVersion: '1.12.2', topRgb: [143, 61, 46], sideRgb: [143, 61, 46], pattern: 'smooth', noiseLevel: 1, survivalTier: 'mid', matchingCarpetId: 'minecraft:red_carpet' },
  { id: 'minecraft:orange_terracotta', nameEs: 'Terracota Naranja', nameEn: 'Orange Terracotta', category: 'terracotta', minVersion: '1.12.2', topRgb: [161, 83, 37], sideRgb: [161, 83, 37], pattern: 'smooth', noiseLevel: 1, survivalTier: 'mid', matchingCarpetId: 'minecraft:orange_carpet' },
  { id: 'minecraft:yellow_terracotta', nameEs: 'Terracota Amarilla', nameEn: 'Yellow Terracotta', category: 'terracotta', minVersion: '1.12.2', topRgb: [186, 133, 35], sideRgb: [186, 133, 35], pattern: 'smooth', noiseLevel: 1, survivalTier: 'mid', matchingCarpetId: 'minecraft:yellow_carpet' },
  { id: 'minecraft:lime_terracotta', nameEs: 'Terracota Verde Lima', nameEn: 'Lime Terracotta', category: 'terracotta', minVersion: '1.12.2', topRgb: [103, 117, 52], sideRgb: [103, 117, 52], pattern: 'smooth', noiseLevel: 1, survivalTier: 'mid', matchingCarpetId: 'minecraft:lime_carpet' },
  { id: 'minecraft:green_terracotta', nameEs: 'Terracota Verde', nameEn: 'Green Terracotta', category: 'terracotta', minVersion: '1.12.2', topRgb: [76, 83, 42], sideRgb: [76, 83, 42], pattern: 'smooth', noiseLevel: 1, survivalTier: 'mid', matchingCarpetId: 'minecraft:green_carpet' },
  { id: 'minecraft:cyan_terracotta', nameEs: 'Terracota Cian', nameEn: 'Cyan Terracotta', category: 'terracotta', minVersion: '1.12.2', topRgb: [86, 91, 91], sideRgb: [86, 91, 91], pattern: 'smooth', noiseLevel: 1, survivalTier: 'mid', matchingCarpetId: 'minecraft:cyan_carpet' },
  { id: 'minecraft:light_blue_terracotta', nameEs: 'Terracota Azul Claro', nameEn: 'Light Blue Terracotta', category: 'terracotta', minVersion: '1.12.2', topRgb: [113, 108, 137], sideRgb: [113, 108, 137], pattern: 'smooth', noiseLevel: 1, survivalTier: 'mid', matchingCarpetId: 'minecraft:light_blue_carpet' },
  { id: 'minecraft:blue_terracotta', nameEs: 'Terracota Azul', nameEn: 'Blue Terracotta', category: 'terracotta', minVersion: '1.12.2', topRgb: [74, 59, 91], sideRgb: [74, 59, 91], pattern: 'smooth', noiseLevel: 1, survivalTier: 'mid', matchingCarpetId: 'minecraft:blue_carpet' },
  { id: 'minecraft:purple_terracotta', nameEs: 'Terracota Morada', nameEn: 'Purple Terracotta', category: 'terracotta', minVersion: '1.12.2', topRgb: [118, 70, 86], sideRgb: [118, 70, 86], pattern: 'smooth', noiseLevel: 1, survivalTier: 'mid', matchingCarpetId: 'minecraft:purple_carpet' },
  { id: 'minecraft:magenta_terracotta', nameEs: 'Terracota Magenta', nameEn: 'Magenta Terracotta', category: 'terracotta', minVersion: '1.12.2', topRgb: [149, 88, 108], sideRgb: [149, 88, 108], pattern: 'smooth', noiseLevel: 1, survivalTier: 'mid', matchingCarpetId: 'minecraft:magenta_carpet' },
  { id: 'minecraft:pink_terracotta', nameEs: 'Terracota Rosa', nameEn: 'Pink Terracotta', category: 'terracotta', minVersion: '1.12.2', topRgb: [161, 78, 78], sideRgb: [161, 78, 78], pattern: 'smooth', noiseLevel: 1, survivalTier: 'mid', matchingCarpetId: 'minecraft:pink_carpet' },

  // ================= MADERAS (por versión exacta de aparición) =================
  { id: 'minecraft:oak_planks', nameEs: 'Tablones de Roble', nameEn: 'Oak Planks', category: 'wood', minVersion: '1.12.2', topRgb: [162, 130, 78], sideRgb: [162, 130, 78], pattern: 'planks', noiseLevel: 2, survivalTier: 'starter', flammable: true, matchingCarpetId: 'minecraft:brown_carpet' },
  { id: 'minecraft:spruce_planks', nameEs: 'Tablones de Abeto', nameEn: 'Spruce Planks', category: 'wood', minVersion: '1.12.2', topRgb: [114, 84, 48], sideRgb: [114, 84, 48], pattern: 'planks', noiseLevel: 2, survivalTier: 'starter', flammable: true, matchingCarpetId: 'minecraft:brown_carpet' },
  { id: 'minecraft:birch_planks', nameEs: 'Tablones de Abedul', nameEn: 'Birch Planks', category: 'wood', minVersion: '1.12.2', topRgb: [192, 175, 121], sideRgb: [192, 175, 121], pattern: 'planks', noiseLevel: 2, survivalTier: 'starter', flammable: true, matchingCarpetId: 'minecraft:yellow_carpet' },
  { id: 'minecraft:jungle_planks', nameEs: 'Tablones de Jungla', nameEn: 'Jungle Planks', category: 'wood', minVersion: '1.12.2', topRgb: [160, 115, 80], sideRgb: [160, 115, 80], pattern: 'planks', noiseLevel: 2, survivalTier: 'starter', flammable: true, matchingCarpetId: 'minecraft:orange_carpet' },
  { id: 'minecraft:acacia_planks', nameEs: 'Tablones de Acacia', nameEn: 'Acacia Planks', category: 'wood', minVersion: '1.12.2', topRgb: [168, 90, 50], sideRgb: [168, 90, 50], pattern: 'planks', noiseLevel: 2, survivalTier: 'starter', flammable: true, matchingCarpetId: 'minecraft:orange_carpet' },
  { id: 'minecraft:dark_oak_planks', nameEs: 'Tablones de Roble Oscuro', nameEn: 'Dark Oak Planks', category: 'wood', minVersion: '1.12.2', topRgb: [66, 43, 20], sideRgb: [66, 43, 20], pattern: 'planks', noiseLevel: 2, survivalTier: 'starter', flammable: true, matchingCarpetId: 'minecraft:brown_carpet' },
  { id: 'minecraft:crimson_planks', nameEs: 'Tablones Carmesí', nameEn: 'Crimson Planks', category: 'wood', minVersion: '1.16.5', topRgb: [101, 48, 70], sideRgb: [101, 48, 70], pattern: 'planks', noiseLevel: 2, survivalTier: 'mid', matchingCarpetId: 'minecraft:purple_carpet' },
  { id: 'minecraft:warped_planks', nameEs: 'Tablones Distorsionados', nameEn: 'Warped Planks', category: 'wood', minVersion: '1.16.5', topRgb: [43, 104, 99], sideRgb: [43, 104, 99], pattern: 'planks', noiseLevel: 2, survivalTier: 'mid', matchingCarpetId: 'minecraft:cyan_carpet' },
  { id: 'minecraft:mangrove_planks', nameEs: 'Tablones de Manglar', nameEn: 'Mangrove Planks', category: 'wood', minVersion: '1.19.4', topRgb: [117, 54, 48], sideRgb: [117, 54, 48], pattern: 'planks', noiseLevel: 2, survivalTier: 'starter', flammable: true, matchingCarpetId: 'minecraft:red_carpet' },
  { id: 'minecraft:cherry_planks', nameEs: 'Tablones de Cerezo', nameEn: 'Cherry Planks', category: 'wood', minVersion: '1.20.4', topRgb: [226, 178, 172], sideRgb: [226, 178, 172], pattern: 'planks', noiseLevel: 2, survivalTier: 'starter', flammable: true, matchingCarpetId: 'minecraft:pink_carpet' },
  { id: 'minecraft:bamboo_planks', nameEs: 'Tablones de Bambú', nameEn: 'Bamboo Planks', category: 'wood', minVersion: '1.20.4', topRgb: [193, 173, 80], sideRgb: [193, 173, 80], pattern: 'planks', noiseLevel: 2, survivalTier: 'starter', flammable: true, matchingCarpetId: 'minecraft:yellow_carpet' },
  { id: 'minecraft:pale_oak_planks', nameEs: 'Tablones de Roble Pálido', nameEn: 'Pale Oak Planks', category: 'wood', minVersion: '1.21.4', topRgb: [227, 219, 214], sideRgb: [227, 219, 214], pattern: 'planks', noiseLevel: 2, survivalTier: 'starter', flammable: true, matchingCarpetId: 'minecraft:white_carpet' },

  // ================= PIEDRAS Y LADRILLOS ARQUITECTÓNICOS =================
  { id: 'minecraft:stone', nameEs: 'Piedra', nameEn: 'Stone', category: 'stone', minVersion: '1.12.2', topRgb: [125, 125, 125], sideRgb: [125, 125, 125], pattern: 'smooth', noiseLevel: 2, survivalTier: 'starter', matchingCarpetId: 'minecraft:light_gray_carpet' },
  { id: 'minecraft:cobblestone', nameEs: 'Adoquín', nameEn: 'Cobblestone', category: 'stone', minVersion: '1.12.2', topRgb: [127, 127, 127], sideRgb: [127, 127, 127], pattern: 'cobble', noiseLevel: 3, survivalTier: 'starter', matchingCarpetId: 'minecraft:light_gray_carpet' },
  { id: 'minecraft:smooth_stone', nameEs: 'Piedra Lisa', nameEn: 'Smooth Stone', category: 'stone', minVersion: '1.12.2', topRgb: [158, 158, 158], sideRgb: [158, 158, 158], pattern: 'smooth', noiseLevel: 1, survivalTier: 'starter', matchingCarpetId: 'minecraft:light_gray_carpet' },
  { id: 'minecraft:stone_bricks', nameEs: 'Ladrillos de Piedra', nameEn: 'Stone Bricks', category: 'stone', minVersion: '1.12.2', topRgb: [122, 121, 122], sideRgb: [122, 121, 122], pattern: 'bricks', noiseLevel: 2, survivalTier: 'starter', matchingCarpetId: 'minecraft:light_gray_carpet' },
  { id: 'minecraft:mossy_stone_bricks', nameEs: 'Ladrillos Musgosos', nameEn: 'Mossy Stone Bricks', category: 'stone', minVersion: '1.12.2', topRgb: [115, 122, 105], sideRgb: [115, 122, 105], pattern: 'bricks', noiseLevel: 2, survivalTier: 'starter', matchingCarpetId: 'minecraft:green_carpet' },
  { id: 'minecraft:cracked_stone_bricks', nameEs: 'Ladrillos Agrietados', nameEn: 'Cracked Stone Bricks', category: 'stone', minVersion: '1.12.2', topRgb: [114, 113, 114], sideRgb: [114, 113, 114], pattern: 'bricks', noiseLevel: 2, survivalTier: 'starter', matchingCarpetId: 'minecraft:gray_carpet' },
  { id: 'minecraft:andesite', nameEs: 'Andesita', nameEn: 'Andesite', category: 'stone', minVersion: '1.12.2', topRgb: [136, 136, 136], sideRgb: [136, 136, 136], pattern: 'noisy', noiseLevel: 2, survivalTier: 'starter', matchingCarpetId: 'minecraft:light_gray_carpet' },
  { id: 'minecraft:diorite', nameEs: 'Diorita', nameEn: 'Diorite', category: 'stone', minVersion: '1.12.2', topRgb: [188, 188, 189], sideRgb: [188, 188, 189], pattern: 'noisy', noiseLevel: 3, survivalTier: 'starter', matchingCarpetId: 'minecraft:white_carpet' },
  { id: 'minecraft:granite', nameEs: 'Granito', nameEn: 'Granite', category: 'stone', minVersion: '1.12.2', topRgb: [149, 103, 85], sideRgb: [149, 103, 85], pattern: 'noisy', noiseLevel: 2, survivalTier: 'starter', matchingCarpetId: 'minecraft:orange_carpet' },
  { id: 'minecraft:bricks', nameEs: 'Ladrillos', nameEn: 'Bricks', category: 'stone', minVersion: '1.12.2', topRgb: [150, 97, 83], sideRgb: [150, 97, 83], pattern: 'bricks', noiseLevel: 2, survivalTier: 'mid', matchingCarpetId: 'minecraft:red_carpet' },
  { id: 'minecraft:sandstone', textureName: 'sandstone', nameEs: 'Arenisca', nameEn: 'Sandstone', category: 'stone', minVersion: '1.12.2', topRgb: [223, 214, 170], sideRgb: [216, 203, 155], pattern: 'striped', noiseLevel: 1, survivalTier: 'starter', matchingCarpetId: 'minecraft:yellow_carpet' },
  { id: 'minecraft:smooth_sandstone', textureName: 'sandstone_top', nameEs: 'Arenisca Lisa', nameEn: 'Smooth Sandstone', category: 'stone', minVersion: '1.12.2', topRgb: [223, 214, 170], sideRgb: [223, 214, 170], pattern: 'smooth', noiseLevel: 1, survivalTier: 'starter', matchingCarpetId: 'minecraft:yellow_carpet' },
  { id: 'minecraft:red_sandstone', nameEs: 'Arenisca Roja', nameEn: 'Red Sandstone', category: 'stone', minVersion: '1.12.2', topRgb: [181, 97, 31], sideRgb: [186, 99, 29], pattern: 'striped', noiseLevel: 1, survivalTier: 'mid', matchingCarpetId: 'minecraft:orange_carpet' },
  { id: 'minecraft:quartz_block', textureName: 'quartz_block_side', nameEs: 'Bloque de Cuarzo', nameEn: 'Block of Quartz', category: 'stone', minVersion: '1.12.2', topRgb: [235, 229, 222], sideRgb: [235, 229, 222], pattern: 'smooth', noiseLevel: 1, survivalTier: 'mid', matchingCarpetId: 'minecraft:white_carpet' },
  { id: 'minecraft:netherrack', nameEs: 'Netherrack', nameEn: 'Netherrack', category: 'stone', minVersion: '1.12.2', topRgb: [97, 38, 38], sideRgb: [97, 38, 38], pattern: 'cobble', noiseLevel: 3, survivalTier: 'starter', matchingCarpetId: 'minecraft:red_carpet' },
  { id: 'minecraft:end_stone_bricks', nameEs: 'Ladrillos del End', nameEn: 'End Stone Bricks', category: 'stone', minVersion: '1.12.2', topRgb: [218, 224, 162], sideRgb: [218, 224, 162], pattern: 'bricks', noiseLevel: 2, survivalTier: 'mid', matchingCarpetId: 'minecraft:yellow_carpet' },
  { id: 'minecraft:blackstone', nameEs: 'Piedra Negra', nameEn: 'Blackstone', category: 'stone', minVersion: '1.16.5', topRgb: [42, 35, 40], sideRgb: [42, 35, 40], pattern: 'cobble', noiseLevel: 2, survivalTier: 'mid', matchingCarpetId: 'minecraft:black_carpet' },
  { id: 'minecraft:calcite', nameEs: 'Calcita', nameEn: 'Calcite', category: 'stone', minVersion: '1.17.1', topRgb: [223, 224, 220], sideRgb: [223, 224, 220], pattern: 'crystalline', noiseLevel: 2, survivalTier: 'mid', matchingCarpetId: 'minecraft:white_carpet' },
  { id: 'minecraft:tuff', nameEs: 'Toba', nameEn: 'Tuff', category: 'stone', minVersion: '1.17.1', topRgb: [108, 109, 102], sideRgb: [108, 109, 102], pattern: 'noisy', noiseLevel: 2, survivalTier: 'starter', matchingCarpetId: 'minecraft:gray_carpet' },
  { id: 'minecraft:deepslate_bricks', nameEs: 'Ladrillos de Pizarra Profunda', nameEn: 'Deepslate Bricks', category: 'stone', minVersion: '1.17.1', topRgb: [70, 70, 71], sideRgb: [70, 70, 71], pattern: 'bricks', noiseLevel: 2, survivalTier: 'starter', matchingCarpetId: 'minecraft:gray_carpet' },
  { id: 'minecraft:deepslate_tiles', nameEs: 'Tejas de Pizarra Profunda', nameEn: 'Deepslate Tiles', category: 'stone', minVersion: '1.17.1', topRgb: [54, 54, 58], sideRgb: [54, 54, 58], pattern: 'bricks', noiseLevel: 1, survivalTier: 'starter', matchingCarpetId: 'minecraft:gray_carpet' },
  { id: 'minecraft:polished_deepslate', nameEs: 'Pizarra Profunda Pulida', nameEn: 'Polished Deepslate', category: 'stone', minVersion: '1.17.1', topRgb: [72, 72, 73], sideRgb: [72, 72, 73], pattern: 'smooth', noiseLevel: 1, survivalTier: 'starter', matchingCarpetId: 'minecraft:gray_carpet' },
  { id: 'minecraft:mud_bricks', nameEs: 'Ladrillos de Barro', nameEn: 'Mud Bricks', category: 'stone', minVersion: '1.19.4', topRgb: [137, 103, 79], sideRgb: [137, 103, 79], pattern: 'bricks', noiseLevel: 2, survivalTier: 'starter', matchingCarpetId: 'minecraft:brown_carpet' },
  { id: 'minecraft:tuff_bricks', nameEs: 'Ladrillos de Toba', nameEn: 'Tuff Bricks', category: 'stone', minVersion: '1.21.4', topRgb: [98, 100, 94], sideRgb: [98, 100, 94], pattern: 'bricks', noiseLevel: 2, survivalTier: 'starter', matchingCarpetId: 'minecraft:gray_carpet' },
  { id: 'minecraft:resin_bricks', nameEs: 'Ladrillos de Resina', nameEn: 'Resin Bricks', category: 'stone', minVersion: '1.21.4', topRgb: [204, 92, 28], sideRgb: [204, 92, 28], pattern: 'bricks', noiseLevel: 2, survivalTier: 'mid', matchingCarpetId: 'minecraft:orange_carpet' },

  // ================= NATURALES =================
  { id: 'minecraft:dirt', nameEs: 'Tierra', nameEn: 'Dirt', category: 'natural', minVersion: '1.12.2', topRgb: [134, 96, 67], sideRgb: [134, 96, 67], pattern: 'noisy', noiseLevel: 2, survivalTier: 'starter', matchingCarpetId: 'minecraft:brown_carpet' },
  { id: 'minecraft:grass_block', textureName: 'grass_block_top', biomeTint: [124, 179, 84], nameEs: 'Bloque de Pasto', nameEn: 'Grass Block', category: 'natural', minVersion: '1.12.2', topRgb: [124, 179, 84], sideRgb: [130, 105, 69], pattern: 'noisy', noiseLevel: 2, survivalTier: 'starter', matchingCarpetId: 'minecraft:lime_carpet' },
  { id: 'minecraft:clay', nameEs: 'Arcilla', nameEn: 'Clay', category: 'natural', minVersion: '1.12.2', topRgb: [160, 166, 179], sideRgb: [160, 166, 179], pattern: 'smooth', noiseLevel: 1, survivalTier: 'starter', matchingCarpetId: 'minecraft:light_gray_carpet' },
  { id: 'minecraft:sand', nameEs: 'Arena (Gravedad)', nameEn: 'Sand (Gravity)', category: 'natural', minVersion: '1.12.2', topRgb: [219, 207, 163], sideRgb: [219, 207, 163], pattern: 'noisy', noiseLevel: 1, survivalTier: 'starter', hasGravity: true, matchingCarpetId: 'minecraft:yellow_carpet' },
  { id: 'minecraft:red_sand', nameEs: 'Arena Roja (Gravedad)', nameEn: 'Red Sand (Gravity)', category: 'natural', minVersion: '1.12.2', topRgb: [190, 102, 33], sideRgb: [190, 102, 33], pattern: 'noisy', noiseLevel: 1, survivalTier: 'mid', hasGravity: true, matchingCarpetId: 'minecraft:orange_carpet' },
  { id: 'minecraft:gravel', nameEs: 'Grava (Gravedad)', nameEn: 'Gravel (Gravity)', category: 'natural', minVersion: '1.12.2', topRgb: [131, 127, 126], sideRgb: [131, 127, 126], pattern: 'cobble', noiseLevel: 3, survivalTier: 'starter', hasGravity: true, matchingCarpetId: 'minecraft:light_gray_carpet' },
  { id: 'minecraft:snow_block', textureName: 'snow', nameEs: 'Bloque de Nieve', nameEn: 'Snow Block', category: 'natural', minVersion: '1.12.2', topRgb: [249, 254, 254], sideRgb: [249, 254, 254], pattern: 'smooth', noiseLevel: 1, survivalTier: 'starter', matchingCarpetId: 'minecraft:white_carpet' },
  { id: 'minecraft:ice', nameEs: 'Hielo (Se derrite)', nameEn: 'Ice (Meltable)', category: 'natural', minVersion: '1.12.2', topRgb: [145, 183, 253], sideRgb: [145, 183, 253], pattern: 'crystalline', noiseLevel: 1, survivalTier: 'mid', meltable: true, translucent: true, matchingCarpetId: 'minecraft:light_blue_carpet' },
  { id: 'minecraft:packed_ice', nameEs: 'Hielo Compacto', nameEn: 'Packed Ice', category: 'natural', minVersion: '1.12.2', topRgb: [141, 180, 250], sideRgb: [141, 180, 250], pattern: 'crystalline', noiseLevel: 1, survivalTier: 'mid', matchingCarpetId: 'minecraft:light_blue_carpet' },
  { id: 'minecraft:blue_ice', nameEs: 'Hielo Azul', nameEn: 'Blue Ice', category: 'natural', minVersion: '1.16.5', topRgb: [116, 167, 253], sideRgb: [116, 167, 253], pattern: 'crystalline', noiseLevel: 1, survivalTier: 'expensive', matchingCarpetId: 'minecraft:light_blue_carpet' },
  { id: 'minecraft:moss_block', nameEs: 'Bloque de Musgo', nameEn: 'Moss Block', category: 'natural', minVersion: '1.17.1', topRgb: [89, 109, 45], sideRgb: [89, 109, 45], pattern: 'wool', noiseLevel: 2, survivalTier: 'starter', matchingCarpetId: 'minecraft:green_carpet' },

  // ================= COBRE Y PRISMARINA =================
  { id: 'minecraft:prismarine_bricks', nameEs: 'Ladrillos de Prismarina', nameEn: 'Prismarine Bricks', category: 'copper_prismarine', minVersion: '1.12.2', topRgb: [99, 171, 158], sideRgb: [99, 171, 158], pattern: 'bricks', noiseLevel: 2, survivalTier: 'mid', matchingCarpetId: 'minecraft:cyan_carpet' },
  { id: 'minecraft:dark_prismarine', nameEs: 'Prismarina Oscura', nameEn: 'Dark Prismarine', category: 'copper_prismarine', minVersion: '1.12.2', topRgb: [51, 91, 75], sideRgb: [51, 91, 75], pattern: 'bricks', noiseLevel: 2, survivalTier: 'mid', matchingCarpetId: 'minecraft:green_carpet' },
  { id: 'minecraft:waxed_copper_block', textureName: 'copper_block', nameEs: 'Cobre Encerado', nameEn: 'Waxed Copper', category: 'copper_prismarine', minVersion: '1.17.1', topRgb: [192, 107, 79], sideRgb: [192, 107, 79], pattern: 'smooth', noiseLevel: 1, survivalTier: 'mid', matchingCarpetId: 'minecraft:orange_carpet' },
  { id: 'minecraft:waxed_exposed_copper', textureName: 'exposed_copper', nameEs: 'Cobre Expuesto', nameEn: 'Exposed Copper', category: 'copper_prismarine', minVersion: '1.17.1', topRgb: [161, 125, 103], sideRgb: [161, 125, 103], pattern: 'smooth', noiseLevel: 2, survivalTier: 'mid', matchingCarpetId: 'minecraft:light_gray_carpet' },
  { id: 'minecraft:waxed_weathered_copper', textureName: 'weathered_copper', nameEs: 'Cobre Degradado', nameEn: 'Weathered Copper', category: 'copper_prismarine', minVersion: '1.17.1', topRgb: [108, 153, 110], sideRgb: [108, 153, 110], pattern: 'smooth', noiseLevel: 2, survivalTier: 'mid', matchingCarpetId: 'minecraft:cyan_carpet' },
  { id: 'minecraft:waxed_oxidized_copper', textureName: 'oxidized_copper', nameEs: 'Cobre Oxidado', nameEn: 'Oxidized Copper', category: 'copper_prismarine', minVersion: '1.17.1', topRgb: [82, 162, 132], sideRgb: [82, 162, 132], pattern: 'smooth', noiseLevel: 1, survivalTier: 'mid', matchingCarpetId: 'minecraft:cyan_carpet' },

  // ================= BLOQUES COSTOSOS =================
  { id: 'minecraft:lapis_block', nameEs: 'Bloque de Lapislázuli', nameEn: 'Lapis Block', category: 'precious', minVersion: '1.12.2', topRgb: [30, 67, 140], sideRgb: [30, 67, 140], pattern: 'ore', noiseLevel: 2, survivalTier: 'expensive', matchingCarpetId: 'minecraft:blue_carpet' },
  { id: 'minecraft:gold_block', nameEs: 'Bloque de Oro', nameEn: 'Gold Block', category: 'precious', minVersion: '1.12.2', topRgb: [246, 208, 61], sideRgb: [246, 208, 61], pattern: 'smooth', noiseLevel: 1, survivalTier: 'expensive', matchingCarpetId: 'minecraft:yellow_carpet' },
  { id: 'minecraft:iron_block', nameEs: 'Bloque de Hierro', nameEn: 'Iron Block', category: 'precious', minVersion: '1.12.2', topRgb: [220, 220, 220], sideRgb: [220, 220, 220], pattern: 'striped', noiseLevel: 1, survivalTier: 'expensive', matchingCarpetId: 'minecraft:white_carpet' },
  { id: 'minecraft:emerald_block', nameEs: 'Bloque de Esmeralda', nameEn: 'Emerald Block', category: 'precious', minVersion: '1.12.2', topRgb: [42, 203, 87], sideRgb: [42, 203, 87], pattern: 'crystalline', noiseLevel: 2, survivalTier: 'expensive', matchingCarpetId: 'minecraft:lime_carpet' },
  { id: 'minecraft:diamond_block', nameEs: 'Bloque de Diamante', nameEn: 'Diamond Block', category: 'precious', minVersion: '1.12.2', topRgb: [98, 237, 228], sideRgb: [98, 237, 228], pattern: 'crystalline', noiseLevel: 1, survivalTier: 'expensive', matchingCarpetId: 'minecraft:light_blue_carpet' },
  { id: 'minecraft:sponge', nameEs: 'Esponja', nameEn: 'Sponge', category: 'precious', minVersion: '1.12.2', topRgb: [195, 192, 74], sideRgb: [195, 192, 74], pattern: 'noisy', noiseLevel: 3, survivalTier: 'expensive', matchingCarpetId: 'minecraft:yellow_carpet' },
  { id: 'minecraft:netherite_block', nameEs: 'Bloque de Netherita', nameEn: 'Netherite Block', category: 'precious', minVersion: '1.16.5', topRgb: [66, 61, 63], sideRgb: [66, 61, 63], pattern: 'striped', noiseLevel: 2, survivalTier: 'expensive', matchingCarpetId: 'minecraft:gray_carpet' },
  { id: 'minecraft:amethyst_block', nameEs: 'Bloque de Amatista', nameEn: 'Amethyst Block', category: 'precious', minVersion: '1.17.1', topRgb: [133, 97, 191], sideRgb: [133, 97, 191], pattern: 'crystalline', noiseLevel: 2, survivalTier: 'mid', matchingCarpetId: 'minecraft:purple_carpet' },

  // ================= CRISTALES TINTADOS (1.12.2+) =================
  { id: 'minecraft:white_stained_glass', nameEs: 'Cristal Blanco', nameEn: 'White Stained Glass', category: 'glass', minVersion: '1.12.2', topRgb: [255, 255, 255], sideRgb: [255, 255, 255], pattern: 'glass', noiseLevel: 1, survivalTier: 'mid', translucent: true },
  { id: 'minecraft:light_gray_stained_glass', nameEs: 'Cristal Gris Claro', nameEn: 'Light Gray Glass', category: 'glass', minVersion: '1.12.2', topRgb: [153, 153, 153], sideRgb: [153, 153, 153], pattern: 'glass', noiseLevel: 1, survivalTier: 'mid', translucent: true },
  { id: 'minecraft:gray_stained_glass', nameEs: 'Cristal Gris', nameEn: 'Gray Glass', category: 'glass', minVersion: '1.12.2', topRgb: [76, 76, 76], sideRgb: [76, 76, 76], pattern: 'glass', noiseLevel: 1, survivalTier: 'mid', translucent: true },
  { id: 'minecraft:black_stained_glass', nameEs: 'Cristal Negro', nameEn: 'Black Glass', category: 'glass', minVersion: '1.12.2', topRgb: [25, 25, 25], sideRgb: [25, 25, 25], pattern: 'glass', noiseLevel: 1, survivalTier: 'mid', translucent: true },
  { id: 'minecraft:red_stained_glass', nameEs: 'Cristal Rojo', nameEn: 'Red Glass', category: 'glass', minVersion: '1.12.2', topRgb: [153, 51, 51], sideRgb: [153, 51, 51], pattern: 'glass', noiseLevel: 1, survivalTier: 'mid', translucent: true },
  { id: 'minecraft:orange_stained_glass', nameEs: 'Cristal Naranja', nameEn: 'Orange Glass', category: 'glass', minVersion: '1.12.2', topRgb: [216, 127, 51], sideRgb: [216, 127, 51], pattern: 'glass', noiseLevel: 1, survivalTier: 'mid', translucent: true },
  { id: 'minecraft:yellow_stained_glass', nameEs: 'Cristal Amarillo', nameEn: 'Yellow Glass', category: 'glass', minVersion: '1.12.2', topRgb: [229, 229, 51], sideRgb: [229, 229, 51], pattern: 'glass', noiseLevel: 1, survivalTier: 'mid', translucent: true },
  { id: 'minecraft:lime_stained_glass', nameEs: 'Cristal Lima', nameEn: 'Lime Glass', category: 'glass', minVersion: '1.12.2', topRgb: [127, 204, 25], sideRgb: [127, 204, 25], pattern: 'glass', noiseLevel: 1, survivalTier: 'mid', translucent: true },
  { id: 'minecraft:cyan_stained_glass', nameEs: 'Cristal Cian', nameEn: 'Cyan Glass', category: 'glass', minVersion: '1.12.2', topRgb: [76, 127, 153], sideRgb: [76, 127, 153], pattern: 'glass', noiseLevel: 1, survivalTier: 'mid', translucent: true },
  { id: 'minecraft:light_blue_stained_glass', nameEs: 'Cristal Azul Claro', nameEn: 'Light Blue Glass', category: 'glass', minVersion: '1.12.2', topRgb: [102, 153, 216], sideRgb: [102, 153, 216], pattern: 'glass', noiseLevel: 1, survivalTier: 'mid', translucent: true },
  { id: 'minecraft:blue_stained_glass', nameEs: 'Cristal Azul', nameEn: 'Blue Glass', category: 'glass', minVersion: '1.12.2', topRgb: [51, 76, 178], sideRgb: [51, 76, 178], pattern: 'glass', noiseLevel: 1, survivalTier: 'mid', translucent: true },
  { id: 'minecraft:purple_stained_glass', nameEs: 'Cristal Morado', nameEn: 'Purple Glass', category: 'glass', minVersion: '1.12.2', topRgb: [127, 63, 178], sideRgb: [127, 63, 178], pattern: 'glass', noiseLevel: 1, survivalTier: 'mid', translucent: true },
  { id: 'minecraft:magenta_stained_glass', nameEs: 'Cristal Magenta', nameEn: 'Magenta Glass', category: 'glass', minVersion: '1.12.2', topRgb: [178, 76, 216], sideRgb: [178, 76, 216], pattern: 'glass', noiseLevel: 1, survivalTier: 'mid', translucent: true },
  { id: 'minecraft:pink_stained_glass', nameEs: 'Cristal Rosa', nameEn: 'Pink Glass', category: 'glass', minVersion: '1.12.2', topRgb: [242, 127, 165], sideRgb: [242, 127, 165], pattern: 'glass', noiseLevel: 1, survivalTier: 'mid', translucent: true },

  // ================= GAME DROPS 2026 =================
  { id: 'minecraft:sulfur_stone', nameEs: 'Piedra de Azufre (26.2)', nameEn: 'Sulfur Stone (26.2)', category: 'drops_2026', minVersion: '26.2', topRgb: [216, 198, 74], sideRgb: [216, 198, 74], pattern: 'bricks', noiseLevel: 2, survivalTier: 'mid', matchingCarpetId: 'minecraft:yellow_carpet' },
  { id: 'minecraft:polished_sulfur', nameEs: 'Azufre Pulido (26.2)', nameEn: 'Polished Sulfur (26.2)', category: 'drops_2026', minVersion: '26.2', topRgb: [228, 212, 92], sideRgb: [228, 212, 92], pattern: 'smooth', noiseLevel: 1, survivalTier: 'mid', matchingCarpetId: 'minecraft:yellow_carpet' },
  { id: 'minecraft:cinnabar_stone', nameEs: 'Piedra de Cinabrio (26.2)', nameEn: 'Cinnabar Stone (26.2)', category: 'drops_2026', minVersion: '26.2', topRgb: [184, 52, 46], sideRgb: [184, 52, 46], pattern: 'crystalline', noiseLevel: 2, survivalTier: 'mid', matchingCarpetId: 'minecraft:red_carpet' },
  { id: 'minecraft:cinnabar_bricks', nameEs: 'Ladrillos de Cinabrio (26.2)', nameEn: 'Cinnabar Bricks (26.2)', category: 'drops_2026', minVersion: '26.2', topRgb: [168, 44, 41], sideRgb: [168, 44, 41], pattern: 'bricks', noiseLevel: 2, survivalTier: 'mid', matchingCarpetId: 'minecraft:red_carpet' },
  { id: 'minecraft:dappled_planks', nameEs: 'Tablones Moteados (26.3)', nameEn: 'Dappled Planks (26.3)', category: 'drops_2026', minVersion: '26.3', topRgb: [176, 152, 110], sideRgb: [176, 152, 110], pattern: 'planks', noiseLevel: 2, survivalTier: 'starter', flammable: true, matchingCarpetId: 'minecraft:brown_carpet' },
  { id: 'minecraft:thatch_block', nameEs: 'Paja Tejida (26.3)', nameEn: 'Thatch Block (26.3)', category: 'drops_2026', minVersion: '26.3', topRgb: [208, 179, 92], sideRgb: [199, 168, 82], pattern: 'striped', noiseLevel: 2, survivalTier: 'starter', flammable: true, matchingCarpetId: 'minecraft:yellow_carpet' },
  { id: 'minecraft:packed_ice_bricks', nameEs: 'Ladrillos de Hielo (26.4)', nameEn: 'Packed Ice Bricks (26.4)', category: 'drops_2026', minVersion: '26.4', topRgb: [152, 190, 252], sideRgb: [152, 190, 252], pattern: 'bricks', noiseLevel: 1, survivalTier: 'mid', matchingCarpetId: 'minecraft:light_blue_carpet' },
  { id: 'minecraft:snow_bricks', nameEs: 'Ladrillos de Nieve (26.4)', nameEn: 'Snow Bricks (26.4)', category: 'drops_2026', minVersion: '26.4', topRgb: [241, 247, 250], sideRgb: [241, 247, 250], pattern: 'bricks', noiseLevel: 1, survivalTier: 'starter', matchingCarpetId: 'minecraft:white_carpet' },
  { id: 'minecraft:polished_calcite', nameEs: 'Calcita Pulida (26.4)', nameEn: 'Polished Calcite (26.4)', category: 'drops_2026', minVersion: '26.4', topRgb: [231, 232, 228], sideRgb: [231, 232, 228], pattern: 'smooth', noiseLevel: 1, survivalTier: 'mid', matchingCarpetId: 'minecraft:white_carpet' },

  // ================= BLOQUES DE DECORADO SUGERIDO (Iluminación, Naturaleza, Banderas) =================
  { id: 'minecraft:lantern', textureName: 'lantern', nameEs: 'Farol (Decoración + Luz)', nameEn: 'Lantern (Decor + Light)', category: 'decoration', minVersion: '1.16.5', topRgb: [248, 196, 86], sideRgb: [248, 196, 86], pattern: 'lantern', noiseLevel: 1, survivalTier: 'starter', isDecorative: true, emitsLight: true },
  { id: 'minecraft:torch', textureName: 'torch', nameEs: 'Antorcha (Decoración + Luz)', nameEn: 'Torch (Decor + Light)', category: 'decoration', minVersion: '1.12.2', topRgb: [255, 210, 96], sideRgb: [255, 210, 96], pattern: 'torch', noiseLevel: 1, survivalTier: 'starter', isDecorative: true, emitsLight: true },
  { id: 'minecraft:sea_lantern', textureName: 'sea_lantern', nameEs: 'Linterna Marina (Luz)', nameEn: 'Sea Lantern (Light)', category: 'decoration', minVersion: '1.12.2', topRgb: [176, 224, 218], sideRgb: [176, 224, 218], pattern: 'crystalline', noiseLevel: 1, survivalTier: 'mid', isDecorative: true, emitsLight: true },
  { id: 'minecraft:glowstone', textureName: 'glowstone', nameEs: 'Piedra Luminosa (Luz)', nameEn: 'Glowstone (Light)', category: 'decoration', minVersion: '1.12.2', topRgb: [236, 197, 114], sideRgb: [236, 197, 114], pattern: 'noisy', noiseLevel: 2, survivalTier: 'mid', isDecorative: true, emitsLight: true },
  { id: 'minecraft:oak_leaves', textureName: 'oak_leaves', biomeTint: [94, 152, 54], nameEs: 'Hojas de Roble (Vegetación)', nameEn: 'Oak Leaves (Foliage)', category: 'decoration', minVersion: '1.12.2', topRgb: [78, 128, 46], sideRgb: [78, 128, 46], pattern: 'leaves', noiseLevel: 2, survivalTier: 'starter', isDecorative: true },
  { id: 'minecraft:red_banner', textureName: 'red_wool', nameEs: 'Estandarte Real Rojo', nameEn: 'Royal Red Banner', category: 'decoration', minVersion: '1.12.2', topRgb: [188, 36, 36], sideRgb: [188, 36, 36], pattern: 'banner', noiseLevel: 1, survivalTier: 'starter', isDecorative: true },
  { id: 'minecraft:iron_bars', textureName: 'iron_bars', nameEs: 'Barrotes de Hierro', nameEn: 'Iron Bars', category: 'decoration', minVersion: '1.12.2', topRgb: [152, 158, 162], sideRgb: [152, 158, 162], pattern: 'glass', noiseLevel: 1, survivalTier: 'starter', isDecorative: true, translucent: true },

  // ================= ALFOMBRAS ANTI-SPAWN =================
  { id: 'minecraft:white_carpet', textureName: 'white_wool', nameEs: 'Alfombra Blanca', nameEn: 'White Carpet', category: 'wool', minVersion: '1.12.2', topRgb: [233, 236, 236], sideRgb: [233, 236, 236], pattern: 'wool', noiseLevel: 1, survivalTier: 'starter', isCarpet: true },
  { id: 'minecraft:light_gray_carpet', textureName: 'light_gray_wool', nameEs: 'Alfombra Gris Claro', nameEn: 'Light Gray Carpet', category: 'wool', minVersion: '1.12.2', topRgb: [142, 142, 134], sideRgb: [142, 142, 134], pattern: 'wool', noiseLevel: 1, survivalTier: 'starter', isCarpet: true },
  { id: 'minecraft:gray_carpet', textureName: 'gray_wool', nameEs: 'Alfombra Gris', nameEn: 'Gray Carpet', category: 'wool', minVersion: '1.12.2', topRgb: [62, 68, 71], sideRgb: [62, 68, 71], pattern: 'wool', noiseLevel: 1, survivalTier: 'starter', isCarpet: true },
  { id: 'minecraft:black_carpet', textureName: 'black_wool', nameEs: 'Alfombra Negra', nameEn: 'Black Carpet', category: 'wool', minVersion: '1.12.2', topRgb: [20, 21, 25], sideRgb: [20, 21, 25], pattern: 'wool', noiseLevel: 1, survivalTier: 'starter', isCarpet: true },
  { id: 'minecraft:brown_carpet', textureName: 'brown_wool', nameEs: 'Alfombra Marrón', nameEn: 'Brown Carpet', category: 'wool', minVersion: '1.12.2', topRgb: [114, 71, 40], sideRgb: [114, 71, 40], pattern: 'wool', noiseLevel: 1, survivalTier: 'starter', isCarpet: true },
  { id: 'minecraft:red_carpet', textureName: 'red_wool', nameEs: 'Alfombra Roja', nameEn: 'Red Carpet', category: 'wool', minVersion: '1.12.2', topRgb: [160, 39, 34], sideRgb: [160, 39, 34], pattern: 'wool', noiseLevel: 1, survivalTier: 'starter', isCarpet: true },
  { id: 'minecraft:orange_carpet', textureName: 'orange_wool', nameEs: 'Alfombra Naranja', nameEn: 'Orange Carpet', category: 'wool', minVersion: '1.12.2', topRgb: [240, 118, 19], sideRgb: [240, 118, 19], pattern: 'wool', noiseLevel: 1, survivalTier: 'starter', isCarpet: true },
  { id: 'minecraft:yellow_carpet', textureName: 'yellow_wool', nameEs: 'Alfombra Amarilla', nameEn: 'Yellow Carpet', category: 'wool', minVersion: '1.12.2', topRgb: [248, 197, 39], sideRgb: [248, 197, 39], pattern: 'wool', noiseLevel: 1, survivalTier: 'starter', isCarpet: true },
  { id: 'minecraft:lime_carpet', textureName: 'lime_wool', nameEs: 'Alfombra Lima', nameEn: 'Lime Carpet', category: 'wool', minVersion: '1.12.2', topRgb: [112, 185, 25], sideRgb: [112, 185, 25], pattern: 'wool', noiseLevel: 1, survivalTier: 'starter', isCarpet: true },
  { id: 'minecraft:green_carpet', textureName: 'green_wool', nameEs: 'Alfombra Verde', nameEn: 'Green Carpet', category: 'wool', minVersion: '1.12.2', topRgb: [84, 109, 27], sideRgb: [84, 109, 27], pattern: 'wool', noiseLevel: 1, survivalTier: 'starter', isCarpet: true },
  { id: 'minecraft:cyan_carpet', textureName: 'cyan_wool', nameEs: 'Alfombra Cian', nameEn: 'Cyan Carpet', category: 'wool', minVersion: '1.12.2', topRgb: [21, 137, 145], sideRgb: [21, 137, 145], pattern: 'wool', noiseLevel: 1, survivalTier: 'starter', isCarpet: true },
  { id: 'minecraft:light_blue_carpet', textureName: 'light_blue_wool', nameEs: 'Alfombra Azul Claro', nameEn: 'Light Blue Carpet', category: 'wool', minVersion: '1.12.2', topRgb: [58, 175, 217], sideRgb: [58, 175, 217], pattern: 'wool', noiseLevel: 1, survivalTier: 'starter', isCarpet: true },
  { id: 'minecraft:blue_carpet', textureName: 'blue_wool', nameEs: 'Alfombra Azul', nameEn: 'Blue Carpet', category: 'wool', minVersion: '1.12.2', topRgb: [53, 57, 157], sideRgb: [53, 57, 157], pattern: 'wool', noiseLevel: 1, survivalTier: 'starter', isCarpet: true },
  { id: 'minecraft:purple_carpet', textureName: 'purple_wool', nameEs: 'Alfombra Morada', nameEn: 'Purple Carpet', category: 'wool', minVersion: '1.12.2', topRgb: [121, 42, 172], sideRgb: [121, 42, 172], pattern: 'wool', noiseLevel: 1, survivalTier: 'starter', isCarpet: true },
  { id: 'minecraft:magenta_carpet', textureName: 'magenta_wool', nameEs: 'Alfombra Magenta', nameEn: 'Magenta Carpet', category: 'wool', minVersion: '1.12.2', topRgb: [189, 68, 179], sideRgb: [189, 68, 179], pattern: 'wool', noiseLevel: 1, survivalTier: 'starter', isCarpet: true },
  { id: 'minecraft:pink_carpet', textureName: 'pink_wool', nameEs: 'Alfombra Rosa', nameEn: 'Pink Carpet', category: 'wool', minVersion: '1.12.2', topRgb: [237, 141, 172], sideRgb: [237, 141, 172], pattern: 'wool', noiseLevel: 1, survivalTier: 'starter', isCarpet: true }
];

export const BLOCK_CATALOG: BlockDefinition[] = RAW_BLOCKS.map((b) => ({
  ...b,
  bedrockId: b.bedrockId ?? b.id,
  textureName: b.textureName ?? b.id.replace('minecraft:', ''),
  topLab: rgbToLab(b.topRgb[0], b.topRgb[1], b.topRgb[2]),
  sideLab: rgbToLab(b.sideRgb[0], b.sideRgb[1], b.sideRgb[2])
}));

export const BLOCK_MAP: Map<string, BlockDefinition> = new Map(
  BLOCK_CATALOG.map((b) => [b.id, b])
);

export const SOLID_PALETTE_BLOCKS: BlockDefinition[] = BLOCK_CATALOG.filter(
  (b) => !b.isCarpet && !b.isDecorative
);

export function getBlockIdsForPreset(preset: SurvivalPreset, mcVersion: MinecraftVersion): string[] {
  const versionFiltered = SOLID_PALETTE_BLOCKS.filter((b) =>
    isVersionSupported(b.minVersion, mcVersion, b.maxVersion)
  );

  switch (preset) {
    case 'medieval_stone':
      // Paleta curada estilo constructor de castillos: piedra, ladrillos, arenisca, calcita, pizarra, maderas oscuras y toba
      return versionFiltered
        .filter(
          (b) =>
            (b.category === 'stone' ||
              b.category === 'wood' ||
              b.id === 'minecraft:white_terracotta' ||
              b.id === 'minecraft:light_gray_terracotta' ||
              b.id === 'minecraft:gray_terracotta' ||
              b.id === 'minecraft:gray_concrete' ||
              b.id === 'minecraft:brown_terracotta' ||
              b.id === 'minecraft:moss_block') &&
            b.id !== 'minecraft:netherrack' &&
            b.id !== 'minecraft:red_sandstone' &&
            !b.translucent
        )
        .map((b) => b.id);

    case 'starter_cheap':
      return versionFiltered
        .filter((b) => b.survivalTier === 'starter' && !b.translucent)
        .map((b) => b.id);

    case 'mid_survival':
      return versionFiltered
        .filter(
          (b) =>
            (b.category === 'concrete' ||
              b.category === 'terracotta' ||
              b.category === 'stone' ||
              b.category === 'wood' ||
              b.category === 'drops_2026') &&
            b.survivalTier !== 'expensive' &&
            !b.translucent
        )
        .map((b) => b.id);

    case 'safe_no_gravity_fire':
      return versionFiltered
        .filter(
          (b) =>
            !b.hasGravity &&
            !b.flammable &&
            !b.meltable &&
            b.survivalTier !== 'expensive' &&
            !b.translucent
        )
        .map((b) => b.id);

    case 'concrete_terracotta':
      return versionFiltered
        .filter((b) => b.category === 'concrete' || b.category === 'terracotta')
        .map((b) => b.id);

    case 'wool_only':
      return versionFiltered.filter((b) => b.category === 'wool').map((b) => b.id);

    case 'all_fidelity':
    default:
      return versionFiltered.filter((b) => !b.translucent).map((b) => b.id);
  }
}

/**
 * Adapta una obra ya generada cuando el usuario cambia a una versión más antigua de Minecraft:
 * sustituye cualquier bloque inexistente en targetVersion por su equivalente más fiel (CIEDE2000).
 */
export function adaptGridToMinecraftVersion(
  grid: VoxelGridSerialized,
  targetVersion: MinecraftVersion
): {
  grid: VoxelGridSerialized;
  replacedCount: number;
  replacements: Array<{ from: string; to: string; count: number }>;
} {
  const validPool = BLOCK_CATALOG.filter((b) =>
    isVersionSupported(b.minVersion, targetVersion, b.maxVersion)
  );
  const validSolid = validPool.filter((b) => !b.isCarpet && !b.isDecorative && !b.translucent);

  const remapByPaletteIdx = new Map<number, string>();
  const replacements: Array<{ from: string; to: string; count: number }> = [];

  for (let i = 0; i < grid.palette.length; i++) {
    const id = grid.palette[i];
    const def = BLOCK_MAP.get(id);
    if (!def || isVersionSupported(def.minVersion, targetVersion, def.maxVersion)) continue;

    // Caso especial: farol no existe en 1.12.2 -> antorcha
    if (id === 'minecraft:lantern') {
      remapByPaletteIdx.set(i + 1, 'minecraft:torch');
      continue;
    }

    let best = validSolid[0];
    let bestDe = Infinity;
    for (const cand of validSolid) {
      const de = ciede2000(def.sideLab!, cand.sideLab!);
      if (de < bestDe) {
        bestDe = de;
        best = cand;
      }
    }
    remapByPaletteIdx.set(i + 1, best.id);
  }

  if (remapByPaletteIdx.size === 0) {
    return { grid, replacedCount: 0, replacements: [] };
  }

  const newPalette = [...grid.palette];
  const counts = new Map<string, number>();
  const supCounts = new Map<string, number>();
  const decCounts = new Map<string, number>();
  const replaceTallies = new Map<string, { to: string; count: number }>();

  for (let i = 0; i < grid.data.length; i++) {
    const v = grid.data[i];
    if (v === 0) continue;
    const origId = grid.palette[v - 1];
    const mappedId = remapByPaletteIdx.get(v) ?? origId;
    if (mappedId !== origId) {
      newPalette[v - 1] = mappedId;
      const prev = replaceTallies.get(origId);
      replaceTallies.set(origId, { to: mappedId, count: (prev?.count ?? 0) + 1 });
    }
    counts.set(mappedId, (counts.get(mappedId) ?? 0) + 1);
    if (grid.supportMask[i]) supCounts.set(mappedId, (supCounts.get(mappedId) ?? 0) + 1);
    if (grid.decorativeMask?.[i]) decCounts.set(mappedId, (decCounts.get(mappedId) ?? 0) + 1);
  }

  let totalReplaced = 0;
  for (const [from, info] of replaceTallies.entries()) {
    replacements.push({ from, to: info.to, count: info.count });
    totalReplaced += info.count;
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
    grid: { ...grid, palette: newPalette, materials },
    replacedCount: totalReplaced,
    replacements
  };
}
