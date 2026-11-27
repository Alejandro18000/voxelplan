export type Language = 'es' | 'en';

export type MinecraftVersion = '1.20' | '1.21' | '26.1' | '26.2' | '26.3' | '26.4';

export type BlockCategory =
  | 'wool'
  | 'concrete'
  | 'terracotta'
  | 'wood'
  | 'stone'
  | 'natural'
  | 'copper_prismarine'
  | 'glass'
  | 'precious'
  | 'drops_2026';

export type SurvivalTier = 'starter' | 'mid' | 'expensive';

export type TexturePattern =
  | 'smooth'
  | 'wool'
  | 'planks'
  | 'bricks'
  | 'cobble'
  | 'ore'
  | 'glass'
  | 'striped'
  | 'crystalline'
  | 'noisy';

export interface LabColor {
  L: number;
  a: number;
  b: number;
}

export interface BlockDefinition {
  id: string; // ej. 'minecraft:white_concrete'
  bedrockId?: string;
  nameEs: string;
  nameEn: string;
  category: BlockCategory;
  minVersion: MinecraftVersion;
  topRgb: [number, number, number];
  sideRgb: [number, number, number];
  topLab?: LabColor;
  sideLab?: LabColor;
  pattern: TexturePattern;
  noiseLevel: 1 | 2 | 3; // 1 = liso (concreto/terracota), 2 = medio (lana/madera), 3 = ruidoso (adoquín/menas)
  survivalTier: SurvivalTier;
  hasGravity?: boolean;
  flammable?: boolean;
  meltable?: boolean;
  translucent?: boolean;
  isCarpet?: boolean;
  matchingCarpetId?: string;
}

export type BuildMode =
  | 'wall_2d'       // Mural vertical 2D (caras laterales)
  | 'floor_2d'      // Mosaico de suelo / Map Art 128x128 (caras superiores)
  | 'relief_25d'    // Escultura con relieve volumétrico local (costo $0)
  | 'mesh_3d';      // Modelo 3D (.obj / .glb local o generado por IA TRELLIS en Fase 2)

export type DitherMode = 'none' | 'floyd-steinberg' | 'atkinson';

export type SurvivalPreset =
  | 'all_fidelity'
  | 'starter_cheap'
  | 'mid_survival'
  | 'safe_no_gravity_fire'
  | 'concrete_terracotta'
  | 'wool_only'
  | 'custom';

export type SliceAxis = 'y' | 'z' | 'x';

export interface WorldOrigin {
  x: number;
  y: number;
  z: number;
}

export interface VoxelBuildSettings {
  mode: BuildMode;
  mcVersion: MinecraftVersion;
  targetWidth: number;
  targetHeight: number;
  targetDepth: number;
  dither: DitherMode;
  maxTextureNoise: 1 | 2 | 3;
  removeBackground: boolean;
  backgroundTolerance: number;
  hollow3D: boolean;
  internalSupportPillars: boolean;
  spawnProofCarpets: boolean; // Pro feature / Rewarded unlock
  stainedGlassDoubleLayer: boolean; // Pro feature: PixelStacker double-layer glass
  blockBalancing: boolean; // Cartographer-style resource spreading across close matches
  allowedBlockIds: string[];
  preset: SurvivalPreset;
}

export interface SubstitutionSuggestion {
  fromBlockId: string;
  toBlockId: string;
  count: number;
  deltaE: number;
  toneChangePercent: number;
}

export interface MaterialCountItem {
  blockId: string;
  totalCount: number;
  supportCount: number; // Bloques de apoyo/pilares internos contabilizados aparte
  stacks: number;
  remainder: number;
  shulkers: number; // 1728 bloques por Shulker Box (27 stacks)
}

export interface VoxelGridSerialized {
  sizeX: number;
  sizeY: number;
  sizeZ: number;
  /** Índices en palette (0 = aire, 1..N = palette[idx - 1]). Uint16Array plano: x + z * sizeX + y * sizeX * sizeZ */
  data: Uint16Array;
  /** Índices marcados como pilar/soporte interno (1 = soporte) */
  supportMask: Uint8Array;
  /** Índices que estarían flotando en el aire con respecto a la capa inferior Y-1 */
  floatingMask: Uint8Array;
  palette: string[]; // Lista de blockIds usados (1-based desde data)
  materials: MaterialCountItem[];
  substitutions: SubstitutionSuggestion[];
  nonAirCount: number;
  computeMs: number;
}

export interface SavedProject {
  id: string;
  name: string;
  updatedAt: number;
  settings: VoxelBuildSettings;
  origin: WorldOrigin;
  completedLayers: number[];
  collectedBlockIds: string[];
  grid: VoxelBuildSummaryStored;
}

export interface VoxelBuildSummaryStored {
  sizeX: number;
  sizeY: number;
  sizeZ: number;
  palette: string[];
  dataBase64: string;
  supportBase64: string;
  floatingBase64: string;
  materials: MaterialCountItem[];
  substitutions: SubstitutionSuggestion[];
  nonAirCount: number;
}
