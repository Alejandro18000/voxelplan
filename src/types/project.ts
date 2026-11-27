export type Language = 'es' | 'en';

export type MinecraftVersion =
  | '1.12.2'
  | '1.16.5'
  | '1.17.1'
  | '1.18.2'
  | '1.19.4'
  | '1.20.4'
  | '1.21.4'
  | '26.1'
  | '26.2'
  | '26.3'
  | '26.4';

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
  | 'drops_2026'
  | 'decoration';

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
  | 'noisy'
  | 'leaves'
  | 'lantern'
  | 'torch'
  | 'banner';

export type TextureSourceMode = 'vanilla_cdn' | 'cc0_safe' | 'custom_zip';

export type LightingPreset = 'day' | 'sunset' | 'night';

export type BuildArchetype = 'castle' | 'house' | 'statue' | 'terrain' | 'mural';

export interface LabColor {
  L: number;
  a: number;
  b: number;
}

export interface BlockDefinition {
  id: string;
  bedrockId?: string;
  legacyId?: string; // ID alternativo en 1.12.2 si fue renombrado
  textureName?: string; // Nombre exacto en assets/minecraft/textures/block/<name>.png
  biomeTint?: [number, number, number]; // Tinte de bioma para hojas/pasto en escala de grises vanilla
  nameEs: string;
  nameEn: string;
  category: BlockCategory;
  minVersion: MinecraftVersion;
  maxVersion?: MinecraftVersion;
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
  isDecorative?: boolean;
  emitsLight?: boolean;
  matchingCarpetId?: string;
}

export type BuildMode =
  | 'castle_3d'     // Arquitectura Multi-Torre 3D (Castillos, fortalezas, catedrales con chapiteles y profundidad real)
  | 'building_3d'   // Casa / Edificio 3D Hueco (4 paredes + tejado 3D + ventanas con relieve)
  | 'statue_3d'     // Escultura / Personaje 3D Volumétrico (Inflado Esférico Poisson + IA Profundidad)
  | 'terrain_3d'    // Relieve / Diorama 3D en suelo con altura Y
  | 'wall_2d'       // Mural vertical plano 2D
  | 'floor_2d'      // Mosaico de suelo / Map Art 128x128
  | 'relief_25d'    // Alias legado
  | 'mesh_3d';      // Archivo 3D (.obj / .glb)

export type DitherMode = 'none' | 'floyd-steinberg' | 'atkinson';

export type SurvivalPreset =
  | 'all_fidelity'
  | 'starter_cheap'
  | 'mid_survival'
  | 'safe_no_gravity_fire'
  | 'medieval_stone'
  | 'concrete_terracotta'
  | 'wool_only'
  | 'custom';

export type SliceAxis = 'y' | 'z' | 'x';

export interface WorldOrigin {
  x: number;
  y: number;
  z: number;
}

export interface CropRectNormalized {
  x: number; // 0..1
  y: number; // 0..1
  w: number; // 0.1..1
  h: number; // 0.1..1
}

export interface DecorationOptions {
  medievalWeathering: boolean;
  lightingFixtures: boolean;
  bannersAndSpires: boolean;
  baseFoliage: boolean;
  monumentPedestal: boolean;
}

export interface VoxelBuildSettings {
  mode: BuildMode;
  archetype: BuildArchetype;
  mcVersion: MinecraftVersion;
  targetWidth: number;
  targetHeight: number;
  targetDepth: number;
  dither: DitherMode;
  maxTextureNoise: 1 | 2 | 3;
  removeBackground: boolean;
  smartSkyRemoval: boolean;
  nightColorCorrection: boolean;
  backgroundTolerance: number;
  hollow3D: boolean;
  internalSupportPillars: boolean;
  spawnProofCarpets: boolean;
  stainedGlassDoubleLayer: boolean;
  blockBalancing: boolean;
  allowedBlockIds: string[];
  preset: SurvivalPreset;
  decorations: DecorationOptions;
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
  decorativeCount?: number;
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
  decorativeMask?: Uint8Array;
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
  decorativeBase64?: string;
  materials: MaterialCountItem[];
  substitutions: SubstitutionSuggestion[];
  nonAirCount: number;
}
