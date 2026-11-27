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
  id: string;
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
  noiseLevel: 1 | 2 | 3;
  survivalTier: SurvivalTier;
  hasGravity?: boolean;
  flammable?: boolean;
  meltable?: boolean;
  translucent?: boolean;
  isCarpet?: boolean;
  matchingCarpetId?: string;
}

export type BuildMode =
  | 'statue_3d'     // Imagen 2D -> Escultura / Personaje 3D Volumétrico (Inflado Esférico Poisson + IA Profundidad)
  | 'building_3d'   // Imagen 2D -> Edificio / Casa 3D Hueca (4 paredes + tejado 3D + ventanas con relieve)
  | 'terrain_3d'    // Imagen 2D -> Relieve / Diorama 3D en suelo con altura Y
  | 'wall_2d'       // Mural vertical plano 2D (1 bloque de grosor)
  | 'floor_2d'      // Mosaico de suelo / Map Art 128x128
  | 'relief_25d'    // Alias legado compatible con proyectos guardados
  | 'mesh_3d';      // Archivo 3D (.obj / .glb)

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
  spawnProofCarpets: boolean;
  stainedGlassDoubleLayer: boolean;
  blockBalancing: boolean;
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
  supportCount: number;
  stacks: number;
  remainder: number;
  shulkers: number;
}

export interface VoxelGridSerialized {
  sizeX: number;
  sizeY: number;
  sizeZ: number;
  data: Uint16Array;
  supportMask: Uint8Array;
  floatingMask: Uint8Array;
  palette: string[];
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
