import type { BlockDefinition, MinecraftVersion, SurvivalPreset } from '../types/project';
import { rgbToLab } from '../engine/colorScience';

const VERSION_ORDER: Record<MinecraftVersion, number> = {
  '1.20': 1,
  '1.21': 2,
  '26.1': 3,
  '26.2': 4,
  '26.3': 5,
  '26.4': 6
};

export function isVersionSupported(blockMinVersion: MinecraftVersion, selectedVersion: MinecraftVersion): boolean {
  return VERSION_ORDER[blockMinVersion] <= VERSION_ORDER[selectedVersion];
}

const RAW_BLOCKS: BlockDefinition[] = [
  // ================= CONCRETO (16 colores — lisos, ideales para murales y estatuas) =================
  { id: 'minecraft:white_concrete', nameEs: 'Concreto Blanco', nameEn: 'White Concrete', category: 'concrete', minVersion: '1.20', topRgb: [207, 213, 214], sideRgb: [207, 213, 214], pattern: 'smooth', noiseLevel: 1, survivalTier: 'mid', matchingCarpetId: 'minecraft:white_carpet' },
  { id: 'minecraft:light_gray_concrete', nameEs: 'Concreto Gris Claro', nameEn: 'Light Gray Concrete', category: 'concrete', minVersion: '1.20', topRgb: [125, 125, 115], sideRgb: [125, 125, 115], pattern: 'smooth', noiseLevel: 1, survivalTier: 'mid', matchingCarpetId: 'minecraft:light_gray_carpet' },
  { id: 'minecraft:gray_concrete', nameEs: 'Concreto Gris', nameEn: 'Gray Concrete', category: 'concrete', minVersion: '1.20', topRgb: [54, 57, 61], sideRgb: [54, 57, 61], pattern: 'smooth', noiseLevel: 1, survivalTier: 'mid', matchingCarpetId: 'minecraft:gray_carpet' },
  { id: 'minecraft:black_concrete', nameEs: 'Concreto Negro', nameEn: 'Black Concrete', category: 'concrete', minVersion: '1.20', topRgb: [8, 10, 15], sideRgb: [8, 10, 15], pattern: 'smooth', noiseLevel: 1, survivalTier: 'mid', matchingCarpetId: 'minecraft:black_carpet' },
  { id: 'minecraft:brown_concrete', nameEs: 'Concreto Marrón', nameEn: 'Brown Concrete', category: 'concrete', minVersion: '1.20', topRgb: [96, 59, 31], sideRgb: [96, 59, 31], pattern: 'smooth', noiseLevel: 1, survivalTier: 'mid', matchingCarpetId: 'minecraft:brown_carpet' },
  { id: 'minecraft:red_concrete', nameEs: 'Concreto Rojo', nameEn: 'Red Concrete', category: 'concrete', minVersion: '1.20', topRgb: [142, 32, 32], sideRgb: [142, 32, 32], pattern: 'smooth', noiseLevel: 1, survivalTier: 'mid', matchingCarpetId: 'minecraft:red_carpet' },
  { id: 'minecraft:orange_concrete', nameEs: 'Concreto Naranja', nameEn: 'Orange Concrete', category: 'concrete', minVersion: '1.20', topRgb: [224, 97, 0], sideRgb: [224, 97, 0], pattern: 'smooth', noiseLevel: 1, survivalTier: 'mid', matchingCarpetId: 'minecraft:orange_carpet' },
  { id: 'minecraft:yellow_concrete', nameEs: 'Concreto Amarillo', nameEn: 'Yellow Concrete', category: 'concrete', minVersion: '1.20', topRgb: [240, 175, 21], sideRgb: [240, 175, 21], pattern: 'smooth', noiseLevel: 1, survivalTier: 'mid', matchingCarpetId: 'minecraft:yellow_carpet' },
  { id: 'minecraft:lime_concrete', nameEs: 'Concreto Verde Lima', nameEn: 'Lime Concrete', category: 'concrete', minVersion: '1.20', topRgb: [94, 168, 24], sideRgb: [94, 168, 24], pattern: 'smooth', noiseLevel: 1, survivalTier: 'mid', matchingCarpetId: 'minecraft:lime_carpet' },
  { id: 'minecraft:green_concrete', nameEs: 'Concreto Verde', nameEn: 'Green Concrete', category: 'concrete', minVersion: '1.20', topRgb: [73, 91, 36], sideRgb: [73, 91, 36], pattern: 'smooth', noiseLevel: 1, survivalTier: 'mid', matchingCarpetId: 'minecraft:green_carpet' },
  { id: 'minecraft:cyan_concrete', nameEs: 'Concreto Cian', nameEn: 'Cyan Concrete', category: 'concrete', minVersion: '1.20', topRgb: [21, 119, 136], sideRgb: [21, 119, 136], pattern: 'smooth', noiseLevel: 1, survivalTier: 'mid', matchingCarpetId: 'minecraft:cyan_carpet' },
  { id: 'minecraft:light_blue_concrete', nameEs: 'Concreto Azul Claro', nameEn: 'Light Blue Concrete', category: 'concrete', minVersion: '1.20', topRgb: [35, 137, 198], sideRgb: [35, 137, 198], pattern: 'smooth', noiseLevel: 1, survivalTier: 'mid', matchingCarpetId: 'minecraft:light_blue_carpet' },
  { id: 'minecraft:blue_concrete', nameEs: 'Concreto Azul', nameEn: 'Blue Concrete', category: 'concrete', minVersion: '1.20', topRgb: [44, 46, 143], sideRgb: [44, 46, 143], pattern: 'smooth', noiseLevel: 1, survivalTier: 'mid', matchingCarpetId: 'minecraft:blue_carpet' },
  { id: 'minecraft:purple_concrete', nameEs: 'Concreto Morado', nameEn: 'Purple Concrete', category: 'concrete', minVersion: '1.20', topRgb: [100, 31, 156], sideRgb: [100, 31, 156], pattern: 'smooth', noiseLevel: 1, survivalTier: 'mid', matchingCarpetId: 'minecraft:purple_carpet' },
  { id: 'minecraft:magenta_concrete', nameEs: 'Concreto Magenta', nameEn: 'Magenta Concrete', category: 'concrete', minVersion: '1.20', topRgb: [169, 48, 159], sideRgb: [169, 48, 159], pattern: 'smooth', noiseLevel: 1, survivalTier: 'mid', matchingCarpetId: 'minecraft:magenta_carpet' },
  { id: 'minecraft:pink_concrete', nameEs: 'Concreto Rosa', nameEn: 'Pink Concrete', category: 'concrete', minVersion: '1.20', topRgb: [213, 101, 142], sideRgb: [213, 101, 142], pattern: 'smooth', noiseLevel: 1, survivalTier: 'mid', matchingCarpetId: 'minecraft:pink_carpet' },

  // ================= LANA (16 colores — fácil farmeo inicial, inflamable) =================
  { id: 'minecraft:white_wool', nameEs: 'Lana Blanca', nameEn: 'White Wool', category: 'wool', minVersion: '1.20', topRgb: [233, 236, 236], sideRgb: [233, 236, 236], pattern: 'wool', noiseLevel: 2, survivalTier: 'starter', flammable: true, matchingCarpetId: 'minecraft:white_carpet' },
  { id: 'minecraft:light_gray_wool', nameEs: 'Lana Gris Claro', nameEn: 'Light Gray Wool', category: 'wool', minVersion: '1.20', topRgb: [142, 142, 134], sideRgb: [142, 142, 134], pattern: 'wool', noiseLevel: 2, survivalTier: 'starter', flammable: true, matchingCarpetId: 'minecraft:light_gray_carpet' },
  { id: 'minecraft:gray_wool', nameEs: 'Lana Gris', nameEn: 'Gray Wool', category: 'wool', minVersion: '1.20', topRgb: [62, 68, 71], sideRgb: [62, 68, 71], pattern: 'wool', noiseLevel: 2, survivalTier: 'starter', flammable: true, matchingCarpetId: 'minecraft:gray_carpet' },
  { id: 'minecraft:black_wool', nameEs: 'Lana Negra', nameEn: 'Black Wool', category: 'wool', minVersion: '1.20', topRgb: [20, 21, 25], sideRgb: [20, 21, 25], pattern: 'wool', noiseLevel: 2, survivalTier: 'starter', flammable: true, matchingCarpetId: 'minecraft:black_carpet' },
  { id: 'minecraft:brown_wool', nameEs: 'Lana Marrón', nameEn: 'Brown Wool', category: 'wool', minVersion: '1.20', topRgb: [114, 71, 40], sideRgb: [114, 71, 40], pattern: 'wool', noiseLevel: 2, survivalTier: 'starter', flammable: true, matchingCarpetId: 'minecraft:brown_carpet' },
  { id: 'minecraft:red_wool', nameEs: 'Lana Roja', nameEn: 'Red Wool', category: 'wool', minVersion: '1.20', topRgb: [160, 39, 34], sideRgb: [160, 39, 34], pattern: 'wool', noiseLevel: 2, survivalTier: 'starter', flammable: true, matchingCarpetId: 'minecraft:red_carpet' },
  { id: 'minecraft:orange_wool', nameEs: 'Lana Naranja', nameEn: 'Orange Wool', category: 'wool', minVersion: '1.20', topRgb: [240, 118, 19], sideRgb: [240, 118, 19], pattern: 'wool', noiseLevel: 2, survivalTier: 'starter', flammable: true, matchingCarpetId: 'minecraft:orange_carpet' },
  { id: 'minecraft:yellow_wool', nameEs: 'Lana Amarilla', nameEn: 'Yellow Wool', category: 'wool', minVersion: '1.20', topRgb: [248, 197, 39], sideRgb: [248, 197, 39], pattern: 'wool', noiseLevel: 2, survivalTier: 'starter', flammable: true, matchingCarpetId: 'minecraft:yellow_carpet' },
  { id: 'minecraft:lime_wool', nameEs: 'Lana Verde Lima', nameEn: 'Lime Wool', category: 'wool', minVersion: '1.20', topRgb: [112, 185, 25], sideRgb: [112, 185, 25], pattern: 'wool', noiseLevel: 2, survivalTier: 'starter', flammable: true, matchingCarpetId: 'minecraft:lime_carpet' },
  { id: 'minecraft:green_wool', nameEs: 'Lana Verde', nameEn: 'Green Wool', category: 'wool', minVersion: '1.20', topRgb: [84, 109, 27], sideRgb: [84, 109, 27], pattern: 'wool', noiseLevel: 2, survivalTier: 'starter', flammable: true, matchingCarpetId: 'minecraft:green_carpet' },
  { id: 'minecraft:cyan_wool', nameEs: 'Lana Cian', nameEn: 'Cyan Wool', category: 'wool', minVersion: '1.20', topRgb: [21, 137, 145], sideRgb: [21, 137, 145], pattern: 'wool', noiseLevel: 2, survivalTier: 'starter', flammable: true, matchingCarpetId: 'minecraft:cyan_carpet' },
  { id: 'minecraft:light_blue_wool', nameEs: 'Lana Azul Claro', nameEn: 'Light Blue Wool', category: 'wool', minVersion: '1.20', topRgb: [58, 175, 217], sideRgb: [58, 175, 217], pattern: 'wool', noiseLevel: 2, survivalTier: 'starter', flammable: true, matchingCarpetId: 'minecraft:light_blue_carpet' },
  { id: 'minecraft:blue_wool', nameEs: 'Lana Azul', nameEn: 'Blue Wool', category: 'wool', minVersion: '1.20', topRgb: [53, 57, 157], sideRgb: [53, 57, 157], pattern: 'wool', noiseLevel: 2, survivalTier: 'starter', flammable: true, matchingCarpetId: 'minecraft:blue_carpet' },
  { id: 'minecraft:purple_wool', nameEs: 'Lana Morada', nameEn: 'Purple Wool', category: 'wool', minVersion: '1.20', topRgb: [121, 42, 172], sideRgb: [121, 42, 172], pattern: 'wool', noiseLevel: 2, survivalTier: 'starter', flammable: true, matchingCarpetId: 'minecraft:purple_carpet' },
  { id: 'minecraft:magenta_wool', nameEs: 'Lana Magenta', nameEn: 'Magenta Wool', category: 'wool', minVersion: '1.20', topRgb: [189, 68, 179], sideRgb: [189, 68, 179], pattern: 'wool', noiseLevel: 2, survivalTier: 'starter', flammable: true, matchingCarpetId: 'minecraft:magenta_carpet' },
  { id: 'minecraft:pink_wool', nameEs: 'Lana Rosa', nameEn: 'Pink Wool', category: 'wool', minVersion: '1.20', topRgb: [237, 141, 172], sideRgb: [237, 141, 172], pattern: 'wool', noiseLevel: 2, survivalTier: 'starter', flammable: true, matchingCarpetId: 'minecraft:pink_carpet' },

  // ================= TERRACOTA (17 tonos — excelente para tonos piel y sombras) =================
  { id: 'minecraft:terracotta', nameEs: 'Terracota', nameEn: 'Terracotta', category: 'terracotta', minVersion: '1.20', topRgb: [152, 94, 67], sideRgb: [152, 94, 67], pattern: 'smooth', noiseLevel: 1, survivalTier: 'mid', matchingCarpetId: 'minecraft:orange_carpet' },
  { id: 'minecraft:white_terracotta', nameEs: 'Terracota Blanca', nameEn: 'White Terracotta', category: 'terracotta', minVersion: '1.20', topRgb: [209, 178, 161], sideRgb: [209, 178, 161], pattern: 'smooth', noiseLevel: 1, survivalTier: 'mid', matchingCarpetId: 'minecraft:white_carpet' },
  { id: 'minecraft:light_gray_terracotta', nameEs: 'Terracota Gris Claro', nameEn: 'Light Gray Terracotta', category: 'terracotta', minVersion: '1.20', topRgb: [135, 106, 97], sideRgb: [135, 106, 97], pattern: 'smooth', noiseLevel: 1, survivalTier: 'mid', matchingCarpetId: 'minecraft:light_gray_carpet' },
  { id: 'minecraft:gray_terracotta', nameEs: 'Terracota Gris', nameEn: 'Gray Terracotta', category: 'terracotta', minVersion: '1.20', topRgb: [57, 42, 35], sideRgb: [57, 42, 35], pattern: 'smooth', noiseLevel: 1, survivalTier: 'mid', matchingCarpetId: 'minecraft:gray_carpet' },
  { id: 'minecraft:black_terracotta', nameEs: 'Terracota Negra', nameEn: 'Black Terracotta', category: 'terracotta', minVersion: '1.20', topRgb: [37, 22, 16], sideRgb: [37, 22, 16], pattern: 'smooth', noiseLevel: 1, survivalTier: 'mid', matchingCarpetId: 'minecraft:black_carpet' },
  { id: 'minecraft:brown_terracotta', nameEs: 'Terracota Marrón', nameEn: 'Brown Terracotta', category: 'terracotta', minVersion: '1.20', topRgb: [77, 51, 35], sideRgb: [77, 51, 35], pattern: 'smooth', noiseLevel: 1, survivalTier: 'mid', matchingCarpetId: 'minecraft:brown_carpet' },
  { id: 'minecraft:red_terracotta', nameEs: 'Terracota Roja', nameEn: 'Red Terracotta', category: 'terracotta', minVersion: '1.20', topRgb: [143, 61, 46], sideRgb: [143, 61, 46], pattern: 'smooth', noiseLevel: 1, survivalTier: 'mid', matchingCarpetId: 'minecraft:red_carpet' },
  { id: 'minecraft:orange_terracotta', nameEs: 'Terracota Naranja', nameEn: 'Orange Terracotta', category: 'terracotta', minVersion: '1.20', topRgb: [161, 83, 37], sideRgb: [161, 83, 37], pattern: 'smooth', noiseLevel: 1, survivalTier: 'mid', matchingCarpetId: 'minecraft:orange_carpet' },
  { id: 'minecraft:yellow_terracotta', nameEs: 'Terracota Amarilla', nameEn: 'Yellow Terracotta', category: 'terracotta', minVersion: '1.20', topRgb: [186, 133, 35], sideRgb: [186, 133, 35], pattern: 'smooth', noiseLevel: 1, survivalTier: 'mid', matchingCarpetId: 'minecraft:yellow_carpet' },
  { id: 'minecraft:lime_terracotta', nameEs: 'Terracota Verde Lima', nameEn: 'Lime Terracotta', category: 'terracotta', minVersion: '1.20', topRgb: [103, 117, 52], sideRgb: [103, 117, 52], pattern: 'smooth', noiseLevel: 1, survivalTier: 'mid', matchingCarpetId: 'minecraft:lime_carpet' },
  { id: 'minecraft:green_terracotta', nameEs: 'Terracota Verde', nameEn: 'Green Terracotta', category: 'terracotta', minVersion: '1.20', topRgb: [76, 83, 42], sideRgb: [76, 83, 42], pattern: 'smooth', noiseLevel: 1, survivalTier: 'mid', matchingCarpetId: 'minecraft:green_carpet' },
  { id: 'minecraft:cyan_terracotta', nameEs: 'Terracota Cian', nameEn: 'Cyan Terracotta', category: 'terracotta', minVersion: '1.20', topRgb: [86, 91, 91], sideRgb: [86, 91, 91], pattern: 'smooth', noiseLevel: 1, survivalTier: 'mid', matchingCarpetId: 'minecraft:cyan_carpet' },
  { id: 'minecraft:light_blue_terracotta', nameEs: 'Terracota Azul Claro', nameEn: 'Light Blue Terracotta', category: 'terracotta', minVersion: '1.20', topRgb: [113, 108, 137], sideRgb: [113, 108, 137], pattern: 'smooth', noiseLevel: 1, survivalTier: 'mid', matchingCarpetId: 'minecraft:light_blue_carpet' },
  { id: 'minecraft:blue_terracotta', nameEs: 'Terracota Azul', nameEn: 'Blue Terracotta', category: 'terracotta', minVersion: '1.20', topRgb: [74, 59, 91], sideRgb: [74, 59, 91], pattern: 'smooth', noiseLevel: 1, survivalTier: 'mid', matchingCarpetId: 'minecraft:blue_carpet' },
  { id: 'minecraft:purple_terracotta', nameEs: 'Terracota Morada', nameEn: 'Purple Terracotta', category: 'terracotta', minVersion: '1.20', topRgb: [118, 70, 86], sideRgb: [118, 70, 86], pattern: 'smooth', noiseLevel: 1, survivalTier: 'mid', matchingCarpetId: 'minecraft:purple_carpet' },
  { id: 'minecraft:magenta_terracotta', nameEs: 'Terracota Magenta', nameEn: 'Magenta Terracotta', category: 'terracotta', minVersion: '1.20', topRgb: [149, 88, 108], sideRgb: [149, 88, 108], pattern: 'smooth', noiseLevel: 1, survivalTier: 'mid', matchingCarpetId: 'minecraft:magenta_carpet' },
  { id: 'minecraft:pink_terracotta', nameEs: 'Terracota Rosa', nameEn: 'Pink Terracotta', category: 'terracotta', minVersion: '1.20', topRgb: [161, 78, 78], sideRgb: [161, 78, 78], pattern: 'smooth', noiseLevel: 1, survivalTier: 'mid', matchingCarpetId: 'minecraft:pink_carpet' },

  // ================= MADERAS Y TABLONES (Survival económico) =================
  { id: 'minecraft:oak_planks', nameEs: 'Tablones de Roble', nameEn: 'Oak Planks', category: 'wood', minVersion: '1.20', topRgb: [162, 130, 78], sideRgb: [162, 130, 78], pattern: 'planks', noiseLevel: 2, survivalTier: 'starter', flammable: true, matchingCarpetId: 'minecraft:brown_carpet' },
  { id: 'minecraft:spruce_planks', nameEs: 'Tablones de Abeto', nameEn: 'Spruce Planks', category: 'wood', minVersion: '1.20', topRgb: [114, 84, 48], sideRgb: [114, 84, 48], pattern: 'planks', noiseLevel: 2, survivalTier: 'starter', flammable: true, matchingCarpetId: 'minecraft:brown_carpet' },
  { id: 'minecraft:birch_planks', nameEs: 'Tablones de Abedul', nameEn: 'Birch Planks', category: 'wood', minVersion: '1.20', topRgb: [192, 175, 121], sideRgb: [192, 175, 121], pattern: 'planks', noiseLevel: 2, survivalTier: 'starter', flammable: true, matchingCarpetId: 'minecraft:yellow_carpet' },
  { id: 'minecraft:jungle_planks', nameEs: 'Tablones de Jungla', nameEn: 'Jungle Planks', category: 'wood', minVersion: '1.20', topRgb: [160, 115, 80], sideRgb: [160, 115, 80], pattern: 'planks', noiseLevel: 2, survivalTier: 'starter', flammable: true, matchingCarpetId: 'minecraft:orange_carpet' },
  { id: 'minecraft:acacia_planks', nameEs: 'Tablones de Acacia', nameEn: 'Acacia Planks', category: 'wood', minVersion: '1.20', topRgb: [168, 90, 50], sideRgb: [168, 90, 50], pattern: 'planks', noiseLevel: 2, survivalTier: 'starter', flammable: true, matchingCarpetId: 'minecraft:orange_carpet' },
  { id: 'minecraft:dark_oak_planks', nameEs: 'Tablones de Roble Oscuro', nameEn: 'Dark Oak Planks', category: 'wood', minVersion: '1.20', topRgb: [66, 43, 20], sideRgb: [66, 43, 20], pattern: 'planks', noiseLevel: 2, survivalTier: 'starter', flammable: true, matchingCarpetId: 'minecraft:brown_carpet' },
  { id: 'minecraft:mangrove_planks', nameEs: 'Tablones de Manglar', nameEn: 'Mangrove Planks', category: 'wood', minVersion: '1.20', topRgb: [117, 54, 48], sideRgb: [117, 54, 48], pattern: 'planks', noiseLevel: 2, survivalTier: 'starter', flammable: true, matchingCarpetId: 'minecraft:red_carpet' },
  { id: 'minecraft:cherry_planks', nameEs: 'Tablones de Cerezo', nameEn: 'Cherry Planks', category: 'wood', minVersion: '1.20', topRgb: [226, 178, 172], sideRgb: [226, 178, 172], pattern: 'planks', noiseLevel: 2, survivalTier: 'starter', flammable: true, matchingCarpetId: 'minecraft:pink_carpet' },
  { id: 'minecraft:bamboo_planks', nameEs: 'Tablones de Bambú', nameEn: 'Bamboo Planks', category: 'wood', minVersion: '1.20', topRgb: [193, 173, 80], sideRgb: [193, 173, 80], pattern: 'planks', noiseLevel: 2, survivalTier: 'starter', flammable: true, matchingCarpetId: 'minecraft:yellow_carpet' },
  { id: 'minecraft:pale_oak_planks', nameEs: 'Tablones de Roble Pálido', nameEn: 'Pale Oak Planks', category: 'wood', minVersion: '1.21', topRgb: [227, 219, 214], sideRgb: [227, 219, 214], pattern: 'planks', noiseLevel: 2, survivalTier: 'starter', flammable: true, matchingCarpetId: 'minecraft:white_carpet' },
  { id: 'minecraft:crimson_planks', nameEs: 'Tablones Carmesí', nameEn: 'Crimson Planks', category: 'wood', minVersion: '1.20', topRgb: [101, 48, 70], sideRgb: [101, 48, 70], pattern: 'planks', noiseLevel: 2, survivalTier: 'mid', matchingCarpetId: 'minecraft:purple_carpet' },
  { id: 'minecraft:warped_planks', nameEs: 'Tablones Distorsionados', nameEn: 'Warped Planks', category: 'wood', minVersion: '1.20', topRgb: [43, 104, 99], sideRgb: [43, 104, 99], pattern: 'planks', noiseLevel: 2, survivalTier: 'mid', matchingCarpetId: 'minecraft:cyan_carpet' },

  // ================= PIEDRAS, LADRILLOS Y MINERALES DE CONSTRUCCIÓN =================
  { id: 'minecraft:stone', nameEs: 'Piedra', nameEn: 'Stone', category: 'stone', minVersion: '1.20', topRgb: [125, 125, 125], sideRgb: [125, 125, 125], pattern: 'smooth', noiseLevel: 2, survivalTier: 'starter', matchingCarpetId: 'minecraft:light_gray_carpet' },
  { id: 'minecraft:cobblestone', nameEs: 'Adoquín', nameEn: 'Cobblestone', category: 'stone', minVersion: '1.20', topRgb: [127, 127, 127], sideRgb: [127, 127, 127], pattern: 'cobble', noiseLevel: 3, survivalTier: 'starter', matchingCarpetId: 'minecraft:light_gray_carpet' },
  { id: 'minecraft:smooth_stone', nameEs: 'Piedra Lisa', nameEn: 'Smooth Stone', category: 'stone', minVersion: '1.20', topRgb: [158, 158, 158], sideRgb: [158, 158, 158], pattern: 'smooth', noiseLevel: 1, survivalTier: 'starter', matchingCarpetId: 'minecraft:light_gray_carpet' },
  { id: 'minecraft:stone_bricks', nameEs: 'Ladrillos de Piedra', nameEn: 'Stone Bricks', category: 'stone', minVersion: '1.20', topRgb: [122, 121, 122], sideRgb: [122, 121, 122], pattern: 'bricks', noiseLevel: 2, survivalTier: 'starter', matchingCarpetId: 'minecraft:light_gray_carpet' },
  { id: 'minecraft:andesite', nameEs: 'Andesita', nameEn: 'Andesite', category: 'stone', minVersion: '1.20', topRgb: [136, 136, 136], sideRgb: [136, 136, 136], pattern: 'noisy', noiseLevel: 2, survivalTier: 'starter', matchingCarpetId: 'minecraft:light_gray_carpet' },
  { id: 'minecraft:diorite', nameEs: 'Diorita', nameEn: 'Diorite', category: 'stone', minVersion: '1.20', topRgb: [188, 188, 189], sideRgb: [188, 188, 189], pattern: 'noisy', noiseLevel: 3, survivalTier: 'starter', matchingCarpetId: 'minecraft:white_carpet' },
  { id: 'minecraft:granite', nameEs: 'Granito', nameEn: 'Granite', category: 'stone', minVersion: '1.20', topRgb: [149, 103, 85], sideRgb: [149, 103, 85], pattern: 'noisy', noiseLevel: 2, survivalTier: 'starter', matchingCarpetId: 'minecraft:orange_carpet' },
  { id: 'minecraft:calcite', nameEs: 'Calcita', nameEn: 'Calcite', category: 'stone', minVersion: '1.20', topRgb: [223, 224, 220], sideRgb: [223, 224, 220], pattern: 'crystalline', noiseLevel: 2, survivalTier: 'mid', matchingCarpetId: 'minecraft:white_carpet' },
  { id: 'minecraft:tuff', nameEs: 'Toba', nameEn: 'Tuff', category: 'stone', minVersion: '1.20', topRgb: [108, 109, 102], sideRgb: [108, 109, 102], pattern: 'noisy', noiseLevel: 2, survivalTier: 'starter', matchingCarpetId: 'minecraft:gray_carpet' },
  { id: 'minecraft:tuff_bricks', nameEs: 'Ladrillos de Toba', nameEn: 'Tuff Bricks', category: 'stone', minVersion: '1.21', topRgb: [98, 100, 94], sideRgb: [98, 100, 94], pattern: 'bricks', noiseLevel: 2, survivalTier: 'starter', matchingCarpetId: 'minecraft:gray_carpet' },
  { id: 'minecraft:deepslate_bricks', nameEs: 'Ladrillos de Pizarra Profunda', nameEn: 'Deepslate Bricks', category: 'stone', minVersion: '1.20', topRgb: [70, 70, 71], sideRgb: [70, 70, 71], pattern: 'bricks', noiseLevel: 2, survivalTier: 'starter', matchingCarpetId: 'minecraft:gray_carpet' },
  { id: 'minecraft:polished_deepslate', nameEs: 'Pizarra Profunda Pulida', nameEn: 'Polished Deepslate', category: 'stone', minVersion: '1.20', topRgb: [72, 72, 73], sideRgb: [72, 72, 73], pattern: 'smooth', noiseLevel: 1, survivalTier: 'starter', matchingCarpetId: 'minecraft:gray_carpet' },
  { id: 'minecraft:blackstone', nameEs: 'Piedra Negra', nameEn: 'Blackstone', category: 'stone', minVersion: '1.20', topRgb: [42, 35, 40], sideRgb: [42, 35, 40], pattern: 'cobble', noiseLevel: 2, survivalTier: 'mid', matchingCarpetId: 'minecraft:black_carpet' },
  { id: 'minecraft:bricks', nameEs: 'Ladrillos', nameEn: 'Bricks', category: 'stone', minVersion: '1.20', topRgb: [150, 97, 83], sideRgb: [150, 97, 83], pattern: 'bricks', noiseLevel: 2, survivalTier: 'mid', matchingCarpetId: 'minecraft:red_carpet' },
  { id: 'minecraft:mud_bricks', nameEs: 'Ladrillos de Barro', nameEn: 'Mud Bricks', category: 'stone', minVersion: '1.20', topRgb: [137, 103, 79], sideRgb: [137, 103, 79], pattern: 'bricks', noiseLevel: 2, survivalTier: 'starter', matchingCarpetId: 'minecraft:brown_carpet' },
  { id: 'minecraft:sandstone', nameEs: 'Arenisca', nameEn: 'Sandstone', category: 'stone', minVersion: '1.20', topRgb: [223, 214, 170], sideRgb: [216, 203, 155], pattern: 'striped', noiseLevel: 1, survivalTier: 'starter', matchingCarpetId: 'minecraft:yellow_carpet' },
  { id: 'minecraft:red_sandstone', nameEs: 'Arenisca Roja', nameEn: 'Red Sandstone', category: 'stone', minVersion: '1.20', topRgb: [181, 97, 31], sideRgb: [186, 99, 29], pattern: 'striped', noiseLevel: 1, survivalTier: 'mid', matchingCarpetId: 'minecraft:orange_carpet' },
  { id: 'minecraft:quartz_block', nameEs: 'Bloque de Cuarzo', nameEn: 'Block of Quartz', category: 'stone', minVersion: '1.20', topRgb: [235, 229, 222], sideRgb: [235, 229, 222], pattern: 'smooth', noiseLevel: 1, survivalTier: 'mid', matchingCarpetId: 'minecraft:white_carpet' },
  { id: 'minecraft:netherrack', nameEs: 'Netherrack', nameEn: 'Netherrack', category: 'stone', minVersion: '1.20', topRgb: [97, 38, 38], sideRgb: [97, 38, 38], pattern: 'cobble', noiseLevel: 3, survivalTier: 'starter', matchingCarpetId: 'minecraft:red_carpet' },
  { id: 'minecraft:end_stone_bricks', nameEs: 'Ladrillos del End', nameEn: 'End Stone Bricks', category: 'stone', minVersion: '1.20', topRgb: [218, 224, 162], sideRgb: [218, 224, 162], pattern: 'bricks', noiseLevel: 2, survivalTier: 'mid', matchingCarpetId: 'minecraft:yellow_carpet' },
  { id: 'minecraft:resin_bricks', nameEs: 'Ladrillos de Resina', nameEn: 'Resin Bricks', category: 'stone', minVersion: '1.21', topRgb: [204, 92, 28], sideRgb: [204, 92, 28], pattern: 'bricks', noiseLevel: 2, survivalTier: 'mid', matchingCarpetId: 'minecraft:orange_carpet' },

  // ================= NATURALES, GRAVEDAD Y BIOMA (Cara superior != Cara lateral en pasto) =================
  { id: 'minecraft:dirt', nameEs: 'Tierra', nameEn: 'Dirt', category: 'natural', minVersion: '1.20', topRgb: [134, 96, 67], sideRgb: [134, 96, 67], pattern: 'noisy', noiseLevel: 2, survivalTier: 'starter', matchingCarpetId: 'minecraft:brown_carpet' },
  { id: 'minecraft:grass_block', nameEs: 'Bloque de Pasto (Bioma Llanura)', nameEn: 'Grass Block (Plains Tint)', category: 'natural', minVersion: '1.20', topRgb: [124, 179, 84], sideRgb: [130, 105, 69], pattern: 'noisy', noiseLevel: 2, survivalTier: 'starter', matchingCarpetId: 'minecraft:lime_carpet' },
  { id: 'minecraft:moss_block', nameEs: 'Bloque de Musgo', nameEn: 'Moss Block', category: 'natural', minVersion: '1.20', topRgb: [89, 109, 45], sideRgb: [89, 109, 45], pattern: 'wool', noiseLevel: 2, survivalTier: 'starter', matchingCarpetId: 'minecraft:green_carpet' },
  { id: 'minecraft:clay', nameEs: 'Arcilla', nameEn: 'Clay', category: 'natural', minVersion: '1.20', topRgb: [160, 166, 179], sideRgb: [160, 166, 179], pattern: 'smooth', noiseLevel: 1, survivalTier: 'starter', matchingCarpetId: 'minecraft:light_gray_carpet' },
  { id: 'minecraft:sand', nameEs: 'Arena (Con Gravedad)', nameEn: 'Sand (Gravity)', category: 'natural', minVersion: '1.20', topRgb: [219, 207, 163], sideRgb: [219, 207, 163], pattern: 'noisy', noiseLevel: 1, survivalTier: 'starter', hasGravity: true, matchingCarpetId: 'minecraft:yellow_carpet' },
  { id: 'minecraft:red_sand', nameEs: 'Arena Roja (Con Gravedad)', nameEn: 'Red Sand (Gravity)', category: 'natural', minVersion: '1.20', topRgb: [190, 102, 33], sideRgb: [190, 102, 33], pattern: 'noisy', noiseLevel: 1, survivalTier: 'mid', hasGravity: true, matchingCarpetId: 'minecraft:orange_carpet' },
  { id: 'minecraft:gravel', nameEs: 'Grava (Con Gravedad)', nameEn: 'Gravel (Gravity)', category: 'natural', minVersion: '1.20', topRgb: [131, 127, 126], sideRgb: [131, 127, 126], pattern: 'cobble', noiseLevel: 3, survivalTier: 'starter', hasGravity: true, matchingCarpetId: 'minecraft:light_gray_carpet' },
  { id: 'minecraft:snow_block', nameEs: 'Bloque de Nieve', nameEn: 'Snow Block', category: 'natural', minVersion: '1.20', topRgb: [249, 254, 254], sideRgb: [249, 254, 254], pattern: 'smooth', noiseLevel: 1, survivalTier: 'starter', matchingCarpetId: 'minecraft:white_carpet' },
  { id: 'minecraft:ice', nameEs: 'Hielo (Se derrite)', nameEn: 'Ice (Meltable)', category: 'natural', minVersion: '1.20', topRgb: [145, 183, 253], sideRgb: [145, 183, 253], pattern: 'crystalline', noiseLevel: 1, survivalTier: 'mid', meltable: true, translucent: true, matchingCarpetId: 'minecraft:light_blue_carpet' },
  { id: 'minecraft:packed_ice', nameEs: 'Hielo Compacto', nameEn: 'Packed Ice', category: 'natural', minVersion: '1.20', topRgb: [141, 180, 250], sideRgb: [141, 180, 250], pattern: 'crystalline', noiseLevel: 1, survivalTier: 'mid', matchingCarpetId: 'minecraft:light_blue_carpet' },
  { id: 'minecraft:blue_ice', nameEs: 'Hielo Azul', nameEn: 'Blue Ice', category: 'natural', minVersion: '1.20', topRgb: [116, 167, 253], sideRgb: [116, 167, 253], pattern: 'crystalline', noiseLevel: 1, survivalTier: 'expensive', matchingCarpetId: 'minecraft:light_blue_carpet' },

  // ================= COBRE Y PRISMARINA =================
  { id: 'minecraft:waxed_copper_block', nameEs: 'Cobre Encerado', nameEn: 'Waxed Block of Copper', category: 'copper_prismarine', minVersion: '1.20', topRgb: [192, 107, 79], sideRgb: [192, 107, 79], pattern: 'smooth', noiseLevel: 1, survivalTier: 'mid', matchingCarpetId: 'minecraft:orange_carpet' },
  { id: 'minecraft:waxed_exposed_copper', nameEs: 'Cobre Expuesto Encerado', nameEn: 'Waxed Exposed Copper', category: 'copper_prismarine', minVersion: '1.20', topRgb: [161, 125, 103], sideRgb: [161, 125, 103], pattern: 'smooth', noiseLevel: 2, survivalTier: 'mid', matchingCarpetId: 'minecraft:light_gray_carpet' },
  { id: 'minecraft:waxed_weathered_copper', nameEs: 'Cobre Degradado Encerado', nameEn: 'Waxed Weathered Copper', category: 'copper_prismarine', minVersion: '1.20', topRgb: [108, 153, 110], sideRgb: [108, 153, 110], pattern: 'smooth', noiseLevel: 2, survivalTier: 'mid', matchingCarpetId: 'minecraft:cyan_carpet' },
  { id: 'minecraft:waxed_oxidized_copper', nameEs: 'Cobre Oxidado Encerado', nameEn: 'Waxed Oxidized Copper', category: 'copper_prismarine', minVersion: '1.20', topRgb: [82, 162, 132], sideRgb: [82, 162, 132], pattern: 'smooth', noiseLevel: 1, survivalTier: 'mid', matchingCarpetId: 'minecraft:cyan_carpet' },
  { id: 'minecraft:prismarine_bricks', nameEs: 'Ladrillos de Prismarina', nameEn: 'Prismarine Bricks', category: 'copper_prismarine', minVersion: '1.20', topRgb: [99, 171, 158], sideRgb: [99, 171, 158], pattern: 'bricks', noiseLevel: 2, survivalTier: 'mid', matchingCarpetId: 'minecraft:cyan_carpet' },
  { id: 'minecraft:dark_prismarine', nameEs: 'Prismarina Oscura', nameEn: 'Dark Prismarine', category: 'copper_prismarine', minVersion: '1.20', topRgb: [51, 91, 75], sideRgb: [51, 91, 75], pattern: 'bricks', noiseLevel: 2, survivalTier: 'mid', matchingCarpetId: 'minecraft:green_carpet' },

  // ================= BLOQUES COSTOSOS / RAROS (Disparan sugerencias de ahorro en Survival) =================
  { id: 'minecraft:lapis_block', nameEs: 'Bloque de Lapislázuli', nameEn: 'Block of Lapis Lazuli', category: 'precious', minVersion: '1.20', topRgb: [30, 67, 140], sideRgb: [30, 67, 140], pattern: 'ore', noiseLevel: 2, survivalTier: 'expensive', matchingCarpetId: 'minecraft:blue_carpet' },
  { id: 'minecraft:gold_block', nameEs: 'Bloque de Oro', nameEn: 'Block of Gold', category: 'precious', minVersion: '1.20', topRgb: [246, 208, 61], sideRgb: [246, 208, 61], pattern: 'smooth', noiseLevel: 1, survivalTier: 'expensive', matchingCarpetId: 'minecraft:yellow_carpet' },
  { id: 'minecraft:iron_block', nameEs: 'Bloque de Hierro', nameEn: 'Block of Iron', category: 'precious', minVersion: '1.20', topRgb: [220, 220, 220], sideRgb: [220, 220, 220], pattern: 'striped', noiseLevel: 1, survivalTier: 'expensive', matchingCarpetId: 'minecraft:white_carpet' },
  { id: 'minecraft:emerald_block', nameEs: 'Bloque de Esmeralda', nameEn: 'Block of Emerald', category: 'precious', minVersion: '1.20', topRgb: [42, 203, 87], sideRgb: [42, 203, 87], pattern: 'crystalline', noiseLevel: 2, survivalTier: 'expensive', matchingCarpetId: 'minecraft:lime_carpet' },
  { id: 'minecraft:diamond_block', nameEs: 'Bloque de Diamante', nameEn: 'Block of Diamond', category: 'precious', minVersion: '1.20', topRgb: [98, 237, 228], sideRgb: [98, 237, 228], pattern: 'crystalline', noiseLevel: 1, survivalTier: 'expensive', matchingCarpetId: 'minecraft:light_blue_carpet' },
  { id: 'minecraft:netherite_block', nameEs: 'Bloque de Netherita', nameEn: 'Block of Netherite', category: 'precious', minVersion: '1.20', topRgb: [66, 61, 63], sideRgb: [66, 61, 63], pattern: 'striped', noiseLevel: 2, survivalTier: 'expensive', matchingCarpetId: 'minecraft:gray_carpet' },
  { id: 'minecraft:amethyst_block', nameEs: 'Bloque de Amatista', nameEn: 'Block of Amethyst', category: 'precious', minVersion: '1.20', topRgb: [133, 97, 191], sideRgb: [133, 97, 191], pattern: 'crystalline', noiseLevel: 2, survivalTier: 'mid', matchingCarpetId: 'minecraft:purple_carpet' },
  { id: 'minecraft:sponge', nameEs: 'Esponja', nameEn: 'Sponge', category: 'precious', minVersion: '1.20', topRgb: [195, 192, 74], sideRgb: [195, 192, 74], pattern: 'noisy', noiseLevel: 3, survivalTier: 'expensive', matchingCarpetId: 'minecraft:yellow_carpet' },

  // ================= CRISTALES TINTADOS (Para transparencias 3D y Modo Doble Capa Pro) =================
  { id: 'minecraft:white_stained_glass', nameEs: 'Cristal Tintado Blanco', nameEn: 'White Stained Glass', category: 'glass', minVersion: '1.20', topRgb: [255, 255, 255], sideRgb: [255, 255, 255], pattern: 'glass', noiseLevel: 1, survivalTier: 'mid', translucent: true },
  { id: 'minecraft:light_gray_stained_glass', nameEs: 'Cristal Tintado Gris Claro', nameEn: 'Light Gray Stained Glass', category: 'glass', minVersion: '1.20', topRgb: [153, 153, 153], sideRgb: [153, 153, 153], pattern: 'glass', noiseLevel: 1, survivalTier: 'mid', translucent: true },
  { id: 'minecraft:gray_stained_glass', nameEs: 'Cristal Tintado Gris', nameEn: 'Gray Stained Glass', category: 'glass', minVersion: '1.20', topRgb: [76, 76, 76], sideRgb: [76, 76, 76], pattern: 'glass', noiseLevel: 1, survivalTier: 'mid', translucent: true },
  { id: 'minecraft:black_stained_glass', nameEs: 'Cristal Tintado Negro', nameEn: 'Black Stained Glass', category: 'glass', minVersion: '1.20', topRgb: [25, 25, 25], sideRgb: [25, 25, 25], pattern: 'glass', noiseLevel: 1, survivalTier: 'mid', translucent: true },
  { id: 'minecraft:red_stained_glass', nameEs: 'Cristal Tintado Rojo', nameEn: 'Red Stained Glass', category: 'glass', minVersion: '1.20', topRgb: [153, 51, 51], sideRgb: [153, 51, 51], pattern: 'glass', noiseLevel: 1, survivalTier: 'mid', translucent: true },
  { id: 'minecraft:orange_stained_glass', nameEs: 'Cristal Tintado Naranja', nameEn: 'Orange Stained Glass', category: 'glass', minVersion: '1.20', topRgb: [216, 127, 51], sideRgb: [216, 127, 51], pattern: 'glass', noiseLevel: 1, survivalTier: 'mid', translucent: true },
  { id: 'minecraft:yellow_stained_glass', nameEs: 'Cristal Tintado Amarillo', nameEn: 'Yellow Stained Glass', category: 'glass', minVersion: '1.20', topRgb: [229, 229, 51], sideRgb: [229, 229, 51], pattern: 'glass', noiseLevel: 1, survivalTier: 'mid', translucent: true },
  { id: 'minecraft:lime_stained_glass', nameEs: 'Cristal Tintado Lima', nameEn: 'Lime Stained Glass', category: 'glass', minVersion: '1.20', topRgb: [127, 204, 25], sideRgb: [127, 204, 25], pattern: 'glass', noiseLevel: 1, survivalTier: 'mid', translucent: true },
  { id: 'minecraft:cyan_stained_glass', nameEs: 'Cristal Tintado Cian', nameEn: 'Cyan Stained Glass', category: 'glass', minVersion: '1.20', topRgb: [76, 127, 153], sideRgb: [76, 127, 153], pattern: 'glass', noiseLevel: 1, survivalTier: 'mid', translucent: true },
  { id: 'minecraft:light_blue_stained_glass', nameEs: 'Cristal Tintado Azul Claro', nameEn: 'Light Blue Stained Glass', category: 'glass', minVersion: '1.20', topRgb: [102, 153, 216], sideRgb: [102, 153, 216], pattern: 'glass', noiseLevel: 1, survivalTier: 'mid', translucent: true },
  { id: 'minecraft:blue_stained_glass', nameEs: 'Cristal Tintado Azul', nameEn: 'Blue Stained Glass', category: 'glass', minVersion: '1.20', topRgb: [51, 76, 178], sideRgb: [51, 76, 178], pattern: 'glass', noiseLevel: 1, survivalTier: 'mid', translucent: true },
  { id: 'minecraft:purple_stained_glass', nameEs: 'Cristal Tintado Morado', nameEn: 'Purple Stained Glass', category: 'glass', minVersion: '1.20', topRgb: [127, 63, 178], sideRgb: [127, 63, 178], pattern: 'glass', noiseLevel: 1, survivalTier: 'mid', translucent: true },
  { id: 'minecraft:magenta_stained_glass', nameEs: 'Cristal Tintado Magenta', nameEn: 'Magenta Stained Glass', category: 'glass', minVersion: '1.20', topRgb: [178, 76, 216], sideRgb: [178, 76, 216], pattern: 'glass', noiseLevel: 1, survivalTier: 'mid', translucent: true },
  { id: 'minecraft:pink_stained_glass', nameEs: 'Cristal Tintado Rosa', nameEn: 'Pink Stained Glass', category: 'glass', minVersion: '1.20', topRgb: [242, 127, 165], sideRgb: [242, 127, 165], pattern: 'glass', noiseLevel: 1, survivalTier: 'mid', translucent: true },

  // ================= GAME DROPS 2026 (26.2 Chaos Cubed, 26.3 Wilderness Bound, 26.4 Deep Freeze) =================
  { id: 'minecraft:sulfur_stone', nameEs: 'Piedra de Azufre (26.2)', nameEn: 'Sulfur Stone (26.2)', category: 'drops_2026', minVersion: '26.2', topRgb: [216, 198, 74], sideRgb: [216, 198, 74], pattern: 'bricks', noiseLevel: 2, survivalTier: 'mid', matchingCarpetId: 'minecraft:yellow_carpet' },
  { id: 'minecraft:polished_sulfur', nameEs: 'Azufre Pulido (26.2)', nameEn: 'Polished Sulfur (26.2)', category: 'drops_2026', minVersion: '26.2', topRgb: [228, 212, 92], sideRgb: [228, 212, 92], pattern: 'smooth', noiseLevel: 1, survivalTier: 'mid', matchingCarpetId: 'minecraft:yellow_carpet' },
  { id: 'minecraft:cinnabar_stone', nameEs: 'Piedra de Cinabrio (26.2)', nameEn: 'Cinnabar Stone (26.2)', category: 'drops_2026', minVersion: '26.2', topRgb: [184, 52, 46], sideRgb: [184, 52, 46], pattern: 'crystalline', noiseLevel: 2, survivalTier: 'mid', matchingCarpetId: 'minecraft:red_carpet' },
  { id: 'minecraft:cinnabar_bricks', nameEs: 'Ladrillos de Cinabrio (26.2)', nameEn: 'Cinnabar Bricks (26.2)', category: 'drops_2026', minVersion: '26.2', topRgb: [168, 44, 41], sideRgb: [168, 44, 41], pattern: 'bricks', noiseLevel: 2, survivalTier: 'mid', matchingCarpetId: 'minecraft:red_carpet' },
  { id: 'minecraft:dappled_planks', nameEs: 'Tablones Moteados (26.3)', nameEn: 'Dappled Planks (26.3)', category: 'drops_2026', minVersion: '26.3', topRgb: [176, 152, 110], sideRgb: [176, 152, 110], pattern: 'planks', noiseLevel: 2, survivalTier: 'starter', flammable: true, matchingCarpetId: 'minecraft:brown_carpet' },
  { id: 'minecraft:thatch_block', nameEs: 'Fardo de Paja Tejida (26.3)', nameEn: 'Thatch Block (26.3)', category: 'drops_2026', minVersion: '26.3', topRgb: [208, 179, 92], sideRgb: [199, 168, 82], pattern: 'striped', noiseLevel: 2, survivalTier: 'starter', flammable: true, matchingCarpetId: 'minecraft:yellow_carpet' },
  { id: 'minecraft:packed_ice_bricks', nameEs: 'Ladrillos de Hielo Compacto (26.4)', nameEn: 'Packed Ice Bricks (26.4)', category: 'drops_2026', minVersion: '26.4', topRgb: [152, 190, 252], sideRgb: [152, 190, 252], pattern: 'bricks', noiseLevel: 1, survivalTier: 'mid', matchingCarpetId: 'minecraft:light_blue_carpet' },
  { id: 'minecraft:snow_bricks', nameEs: 'Ladrillos de Nieve (26.4)', nameEn: 'Snow Bricks (26.4)', category: 'drops_2026', minVersion: '26.4', topRgb: [241, 247, 250], sideRgb: [241, 247, 250], pattern: 'bricks', noiseLevel: 1, survivalTier: 'starter', matchingCarpetId: 'minecraft:white_carpet' },
  { id: 'minecraft:polished_calcite', nameEs: 'Calcita Pulida (26.4)', nameEn: 'Polished Calcite (26.4)', category: 'drops_2026', minVersion: '26.4', topRgb: [231, 232, 228], sideRgb: [231, 232, 228], pattern: 'smooth', noiseLevel: 1, survivalTier: 'mid', matchingCarpetId: 'minecraft:white_carpet' },

  // ================= ALFOMBRAS (16 colores — usadas automáticamente por el Modificador Anti-Spawn) =================
  { id: 'minecraft:white_carpet', nameEs: 'Alfombra Blanca (Anti-Spawn)', nameEn: 'White Carpet (Spawn-Proof)', category: 'wool', minVersion: '1.20', topRgb: [233, 236, 236], sideRgb: [233, 236, 236], pattern: 'wool', noiseLevel: 1, survivalTier: 'starter', isCarpet: true },
  { id: 'minecraft:light_gray_carpet', nameEs: 'Alfombra Gris Claro (Anti-Spawn)', nameEn: 'Light Gray Carpet (Spawn-Proof)', category: 'wool', minVersion: '1.20', topRgb: [142, 142, 134], sideRgb: [142, 142, 134], pattern: 'wool', noiseLevel: 1, survivalTier: 'starter', isCarpet: true },
  { id: 'minecraft:gray_carpet', nameEs: 'Alfombra Gris (Anti-Spawn)', nameEn: 'Gray Carpet (Spawn-Proof)', category: 'wool', minVersion: '1.20', topRgb: [62, 68, 71], sideRgb: [62, 68, 71], pattern: 'wool', noiseLevel: 1, survivalTier: 'starter', isCarpet: true },
  { id: 'minecraft:black_carpet', nameEs: 'Alfombra Negra (Anti-Spawn)', nameEn: 'Black Carpet (Spawn-Proof)', category: 'wool', minVersion: '1.20', topRgb: [20, 21, 25], sideRgb: [20, 21, 25], pattern: 'wool', noiseLevel: 1, survivalTier: 'starter', isCarpet: true },
  { id: 'minecraft:brown_carpet', nameEs: 'Alfombra Marrón (Anti-Spawn)', nameEn: 'Brown Carpet (Spawn-Proof)', category: 'wool', minVersion: '1.20', topRgb: [114, 71, 40], sideRgb: [114, 71, 40], pattern: 'wool', noiseLevel: 1, survivalTier: 'starter', isCarpet: true },
  { id: 'minecraft:red_carpet', nameEs: 'Alfombra Roja (Anti-Spawn)', nameEn: 'Red Carpet (Spawn-Proof)', category: 'wool', minVersion: '1.20', topRgb: [160, 39, 34], sideRgb: [160, 39, 34], pattern: 'wool', noiseLevel: 1, survivalTier: 'starter', isCarpet: true },
  { id: 'minecraft:orange_carpet', nameEs: 'Alfombra Naranja (Anti-Spawn)', nameEn: 'Orange Carpet (Spawn-Proof)', category: 'wool', minVersion: '1.20', topRgb: [240, 118, 19], sideRgb: [240, 118, 19], pattern: 'wool', noiseLevel: 1, survivalTier: 'starter', isCarpet: true },
  { id: 'minecraft:yellow_carpet', nameEs: 'Alfombra Amarilla (Anti-Spawn)', nameEn: 'Yellow Carpet (Spawn-Proof)', category: 'wool', minVersion: '1.20', topRgb: [248, 197, 39], sideRgb: [248, 197, 39], pattern: 'wool', noiseLevel: 1, survivalTier: 'starter', isCarpet: true },
  { id: 'minecraft:lime_carpet', nameEs: 'Alfombra Lima (Anti-Spawn)', nameEn: 'Lime Carpet (Spawn-Proof)', category: 'wool', minVersion: '1.20', topRgb: [112, 185, 25], sideRgb: [112, 185, 25], pattern: 'wool', noiseLevel: 1, survivalTier: 'starter', isCarpet: true },
  { id: 'minecraft:green_carpet', nameEs: 'Alfombra Verde (Anti-Spawn)', nameEn: 'Green Carpet (Spawn-Proof)', category: 'wool', minVersion: '1.20', topRgb: [84, 109, 27], sideRgb: [84, 109, 27], pattern: 'wool', noiseLevel: 1, survivalTier: 'starter', isCarpet: true },
  { id: 'minecraft:cyan_carpet', nameEs: 'Alfombra Cian (Anti-Spawn)', nameEn: 'Cyan Carpet (Spawn-Proof)', category: 'wool', minVersion: '1.20', topRgb: [21, 137, 145], sideRgb: [21, 137, 145], pattern: 'wool', noiseLevel: 1, survivalTier: 'starter', isCarpet: true },
  { id: 'minecraft:light_blue_carpet', nameEs: 'Alfombra Azul Claro (Anti-Spawn)', nameEn: 'Light Blue Carpet (Spawn-Proof)', category: 'wool', minVersion: '1.20', topRgb: [58, 175, 217], sideRgb: [58, 175, 217], pattern: 'wool', noiseLevel: 1, survivalTier: 'starter', isCarpet: true },
  { id: 'minecraft:blue_carpet', nameEs: 'Alfombra Azul (Anti-Spawn)', nameEn: 'Blue Carpet (Spawn-Proof)', category: 'wool', minVersion: '1.20', topRgb: [53, 57, 157], sideRgb: [53, 57, 157], pattern: 'wool', noiseLevel: 1, survivalTier: 'starter', isCarpet: true },
  { id: 'minecraft:purple_carpet', nameEs: 'Alfombra Morada (Anti-Spawn)', nameEn: 'Purple Carpet (Spawn-Proof)', category: 'wool', minVersion: '1.20', topRgb: [121, 42, 172], sideRgb: [121, 42, 172], pattern: 'wool', noiseLevel: 1, survivalTier: 'starter', isCarpet: true },
  { id: 'minecraft:magenta_carpet', nameEs: 'Alfombra Magenta (Anti-Spawn)', nameEn: 'Magenta Carpet (Spawn-Proof)', category: 'wool', minVersion: '1.20', topRgb: [189, 68, 179], sideRgb: [189, 68, 179], pattern: 'wool', noiseLevel: 1, survivalTier: 'starter', isCarpet: true },
  { id: 'minecraft:pink_carpet', nameEs: 'Alfombra Rosa (Anti-Spawn)', nameEn: 'Pink Carpet (Spawn-Proof)', category: 'wool', minVersion: '1.20', topRgb: [237, 141, 172], sideRgb: [237, 141, 172], pattern: 'wool', noiseLevel: 1, survivalTier: 'starter', isCarpet: true }
];

// Precalculamos colores CIELAB separados para cara superior (suelo/map art) y caras laterales (murales)
export const BLOCK_CATALOG: BlockDefinition[] = RAW_BLOCKS.map((b) => ({
  ...b,
  bedrockId: b.bedrockId ?? b.id,
  topLab: rgbToLab(b.topRgb[0], b.topRgb[1], b.topRgb[2]),
  sideLab: rgbToLab(b.sideRgb[0], b.sideRgb[1], b.sideRgb[2])
}));

export const BLOCK_MAP: Map<string, BlockDefinition> = new Map(
  BLOCK_CATALOG.map((b) => [b.id, b])
);

/** Bloques completos elegibles para paleta principal (excluyendo alfombras auxiliares) */
export const SOLID_PALETTE_BLOCKS: BlockDefinition[] = BLOCK_CATALOG.filter((b) => !b.isCarpet);

/**
 * Devuelve la lista de blockIds activados según un perfil preconfigurado de Supervivencia
 */
export function getBlockIdsForPreset(preset: SurvivalPreset, mcVersion: MinecraftVersion): string[] {
  const versionFiltered = SOLID_PALETTE_BLOCKS.filter((b) => isVersionSupported(b.minVersion, mcVersion));

  switch (preset) {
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
