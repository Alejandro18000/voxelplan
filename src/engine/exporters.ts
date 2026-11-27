import { gzipSync, strToU8, zipSync } from 'fflate';
import { Capacitor } from '@capacitor/core';
import { Filesystem, Directory } from '@capacitor/filesystem';
import { Share } from '@capacitor/share';
import { BinaryNbtWriter, TAG } from './nbtWriter';
import { BLOCK_MAP } from '../data/blocks';
import type { Language, MinecraftVersion, VoxelGridSerialized } from '../types/project';

const DATA_VERSION_BY_MC: Record<MinecraftVersion, number> = {
  '1.12.2': 1343,
  '1.16.5': 2586,
  '1.17.1': 2730,
  '1.18.2': 2975,
  '1.19.4': 3337,
  '1.20.4': 3700,
  '1.21.4': 4189,
  '26.1': 4320,
  '26.2': 4440,
  '26.3': 4580,
  '26.4': 4690
};

function sanitizeSlug(name: string): string {
  return (
    name
      .toLowerCase()
      .replace(/[^a-z0-9_-]+/g, '_')
      .replace(/^_+|_+$/g, '')
      .slice(0, 36) || 'voxelplan_build'
  );
}

function deterministicUuid(seedStr: string): string {
  let h1 = 0xdeadbeef ^ seedStr.length;
  let h2 = 0x41c6ce57 ^ seedStr.length;
  for (let i = 0; i < seedStr.length; i++) {
    const ch = seedStr.charCodeAt(i);
    h1 = Math.imul(h1 ^ ch, 2654435761);
    h2 = Math.imul(h2 ^ ch, 1597334677);
  }
  const hex = (n: number) => (n >>> 0).toString(16).padStart(8, '0');
  const full = `${hex(h1)}${hex(h2)}${hex(h1 ^ 0x9e3779b9)}${hex(h2 ^ 0x85ebca6b)}`;
  return `${full.slice(0, 8)}-${full.slice(8, 12)}-4${full.slice(13, 16)}-a${full.slice(17, 20)}-${full.slice(20, 32)}`;
}

/**
 * 1. Java Structure (.nbt) con CLAVES DUALES (1.21 + 26.3+)
 * En 26.3 Mojang renombró claves internas de estructuras; escribir ambos sets garantiza carga limpia en 1.20–26.4.
 */
export function exportJavaStructureNbt(grid: VoxelGridSerialized, mcVersion: MinecraftVersion): Uint8Array {
  const w = new BinaryNbtWriter(false);
  w.beginRootCompound('');
  w.tagInt('DataVersion', DATA_VERSION_BY_MC[mcVersion]);

  // Claves clásicas (1.20 - 26.2)
  w.beginList('size', TAG.INT, 3);
  w.writeInt(grid.sizeX);
  w.writeInt(grid.sizeY);
  w.writeInt(grid.sizeZ);

  // Clave moderna 26.3+
  w.tagIntArray('dimensions', [grid.sizeX, grid.sizeY, grid.sizeZ]);

  // Paleta clásica y paleta 26.3+
  const writePaletteList = (listName: string) => {
    w.beginList(listName, TAG.COMPOUND, grid.palette.length);
    for (const blockId of grid.palette) {
      w.tagString('Name', blockId);
      w.endCompound();
    }
  };
  writePaletteList('palette');
  writePaletteList('block_palette');

  // Bloques no vacíos
  const writeBlocksList = (listName: string, stateKey: string) => {
    w.beginList(listName, TAG.COMPOUND, grid.nonAirCount);
    for (let y = 0; y < grid.sizeY; y++) {
      for (let z = 0; z < grid.sizeZ; z++) {
        for (let x = 0; x < grid.sizeX; x++) {
          const val = grid.data[x + z * grid.sizeX + y * grid.sizeX * grid.sizeZ];
          if (val === 0) continue;
          w.beginList('pos', TAG.INT, 3);
          w.writeInt(x);
          w.writeInt(y);
          w.writeInt(z);
          w.tagInt(stateKey, val - 1);
          w.endCompound();
        }
      }
    }
  };
  writeBlocksList('blocks', 'state');
  writeBlocksList('structure_blocks', 'palette_index');

  w.beginList('entities', TAG.COMPOUND, 0);
  w.endCompound();
  return gzipSync(w.toUint8Array());
}

/**
 * 2. Sponge Schematic v2 (.schem) compatible con WorldEdit y FastAsyncWorldEdit
 */
export function exportSpongeSchem(grid: VoxelGridSerialized, mcVersion: MinecraftVersion): Uint8Array {
  const w = new BinaryNbtWriter(false);
  w.beginRootCompound('Schematic');
  w.tagInt('Version', 2);
  w.tagInt('DataVersion', DATA_VERSION_BY_MC[mcVersion]);
  w.tagShort('Width', grid.sizeX);
  w.tagShort('Height', grid.sizeY);
  w.tagShort('Length', grid.sizeZ);

  // Palette (0 = minecraft:air, 1..N = bloques)
  w.tagInt('PaletteMax', grid.palette.length + 1);
  w.beginCompound('Palette');
  w.tagInt('minecraft:air', 0);
  grid.palette.forEach((id, i) => {
    w.tagInt(id, i + 1);
  });
  w.endCompound();

  // VarInt codificado en BlockData orden (x + z * Width + y * Width * Length)
  const varintBytes: number[] = [];
  for (let i = 0; i < grid.data.length; i++) {
    let val = grid.data[i];
    while ((val & ~0x7f) !== 0) {
      varintBytes.push((val & 0x7f) | 0x80);
      val >>>= 7;
    }
    varintBytes.push(val & 0x7f);
  }
  w.tagByteArray('BlockData', new Uint8Array(varintBytes));
  w.endCompound();
  return gzipSync(w.toUint8Array());
}

/**
 * 3. Litematica (.litematic) con empaquetado de bits de 64-bit LongArray
 */
export function exportLitematic(
  grid: VoxelGridSerialized,
  projectName: string,
  mcVersion: MinecraftVersion
): Uint8Array {
  const w = new BinaryNbtWriter(false);
  const now = BigInt(Date.now());
  const paletteSize = grid.palette.length + 1; // 0 = air
  const bitsPerEntry = Math.max(2, Math.ceil(Math.log2(paletteSize)));
  const totalVolume = grid.sizeX * grid.sizeY * grid.sizeZ;
  const totalBits = totalVolume * bitsPerEntry;
  const numLongs = Math.ceil(totalBits / 64);
  const packed = new BigInt64Array(numLongs);
  const mask = (1n << BigInt(bitsPerEntry)) - 1n;

  for (let i = 0; i < totalVolume; i++) {
    const val = BigInt(grid.data[i]) & mask;
    const bitIndex = i * bitsPerEntry;
    const startLong = Math.floor(bitIndex / 64);
    const startOffset = BigInt(bitIndex % 64);

    packed[startLong] |= BigInt.asIntN(64, val << startOffset);
    const endOffset = Number(startOffset) + bitsPerEntry;
    if (endOffset > 64 && startLong + 1 < numLongs) {
      packed[startLong + 1] |= BigInt.asIntN(64, val >> (64n - startOffset));
    }
  }

  w.beginRootCompound('');
  w.tagInt('MinecraftDataVersion', DATA_VERSION_BY_MC[mcVersion]);
  w.tagInt('Version', 6);

  w.beginCompound('Metadata');
  w.tagString('Name', projectName || 'VoxelPlan Build');
  w.tagString('Author', 'VoxelPlan');
  w.tagString('Description', 'Generated with VoxelPlan Layer-by-Layer Architect');
  w.tagInt('RegionCount', 1);
  w.tagInt('TotalBlocks', grid.nonAirCount);
  w.tagInt('TotalVolume', totalVolume);
  w.tagLong('TimeCreated', now);
  w.tagLong('TimeModified', now);
  w.beginCompound('EnclosingSize');
  w.tagInt('x', grid.sizeX);
  w.tagInt('y', grid.sizeY);
  w.tagInt('z', grid.sizeZ);
  w.endCompound();
  w.endCompound();

  w.beginCompound('Regions');
  w.beginCompound('Main');
  w.beginCompound('Position');
  w.tagInt('x', 0);
  w.tagInt('y', 0);
  w.tagInt('z', 0);
  w.endCompound();
  w.beginCompound('Size');
  w.tagInt('x', grid.sizeX);
  w.tagInt('y', grid.sizeY);
  w.tagInt('z', grid.sizeZ);
  w.endCompound();

  w.beginList('BlockStatePalette', TAG.COMPOUND, paletteSize);
  w.tagString('Name', 'minecraft:air');
  w.endCompound();
  for (const id of grid.palette) {
    w.tagString('Name', id);
    w.endCompound();
  }

  w.tagLongArray('BlockStates', packed);
  w.beginList('Entities', TAG.COMPOUND, 0);
  w.beginList('PendingBlockTicks', TAG.COMPOUND, 0);
  w.beginList('TileEntities', TAG.COMPOUND, 0);
  w.endCompound(); // Main
  w.endCompound(); // Regions

  w.endCompound(); // Root
  return gzipSync(w.toUint8Array());
}

/**
 * 4. Bedrock Structure (.mcstructure — Little-Endian NBT sin comprimir, orden X -> Y -> Z)
 */
export function exportBedrockMcStructure(grid: VoxelGridSerialized): Uint8Array {
  const w = new BinaryNbtWriter(true);
  w.beginRootCompound('');
  w.tagInt('format_version', 1);

  w.beginList('size', TAG.INT, 3);
  w.writeInt(grid.sizeX);
  w.writeInt(grid.sizeY);
  w.writeInt(grid.sizeZ);

  w.beginCompound('structure');
  const total = grid.sizeX * grid.sizeY * grid.sizeZ;
  w.beginList('block_indices', TAG.LIST, 2);

  // Sublista 0: capa primaria (orden Bedrock X * sizeY * sizeZ + Y * sizeZ + Z; -1 = aire)
  w.writeUByte(TAG.INT);
  w.writeInt(total);
  for (let x = 0; x < grid.sizeX; x++) {
    for (let y = 0; y < grid.sizeY; y++) {
      for (let z = 0; z < grid.sizeZ; z++) {
        const v = grid.data[x + z * grid.sizeX + y * grid.sizeX * grid.sizeZ];
        w.writeInt(v === 0 ? -1 : v - 1);
      }
    }
  }

  // Sublista 1: capa secundaria waterlogged (-1 en todo)
  w.writeUByte(TAG.INT);
  w.writeInt(total);
  for (let i = 0; i < total; i++) {
    w.writeInt(-1);
  }

  w.beginList('entities', TAG.COMPOUND, 0);

  w.beginCompound('palette');
  w.beginCompound('default');
  w.beginList('block_palette', TAG.COMPOUND, grid.palette.length);
  for (const id of grid.palette) {
    const def = BLOCK_MAP.get(id);
    w.tagString('name', def?.bedrockId ?? id);
    w.beginCompound('states');
    w.endCompound();
    w.tagInt('version', 18100737);
    w.endCompound();
  }
  w.beginCompound('block_position_data');
  w.endCompound();
  w.endCompound(); // default
  w.endCompound(); // palette
  w.endCompound(); // structure

  w.beginList('structure_world_origin', TAG.INT, 3);
  w.writeInt(0);
  w.writeInt(0);
  w.writeInt(0);

  w.endCompound();
  return w.toUint8Array();
}

/**
 * 5. Paquete Bedrock 1-toque (.mcpack) SIN permisos invasivos ni depuración inalámbrica.
 * Se abre directo con Minecraft en Android/Windows/iOS y se carga con: /structure load voxelplan:<slug> ~ ~ ~
 */
export function exportBedrockMcPack(grid: VoxelGridSerialized, projectName: string): {
  bytes: Uint8Array;
  commandHint: string;
} {
  const slug = sanitizeSlug(projectName);
  const mcStructure = exportBedrockMcStructure(grid);
  const headerUuid = deterministicUuid(`hdr_${slug}_${grid.nonAirCount}`);
  const moduleUuid = deterministicUuid(`mod_${slug}_${grid.nonAirCount}`);

  const manifest = {
    format_version: 2,
    header: {
      name: `VoxelPlan - ${projectName || 'Plano'}`,
      description: `Carga en tu mundo con: /structure load voxelplan:${slug} ~ ~ ~`,
      uuid: headerUuid,
      version: [1, 0, 0],
      min_engine_version: [1, 20, 0]
    },
    modules: [
      {
        type: 'data',
        uuid: moduleUuid,
        version: [1, 0, 0]
      }
    ]
  };

  const zipped = zipSync({
    'manifest.json': strToU8(JSON.stringify(manifest, null, 2)),
    [`structures/voxelplan/${slug}.mcstructure`]: mcStructure
  });

  return {
    bytes: zipped,
    commandHint: `/structure load voxelplan:${slug} ~ ~ ~`
  };
}

/**
 * 6. Hoja resumen PNG en alta resolución (Capa actual + Lista de compra Survival)
 */
export async function exportBlueprintSheetPng(
  grid: VoxelGridSerialized,
  layerY: number,
  projectName: string,
  lang: Language,
  includeWatermark: boolean
): Promise<Uint8Array> {
  const cell = Math.max(8, Math.min(24, Math.floor(960 / Math.max(grid.sizeX, grid.sizeZ))));
  const gridW = grid.sizeX * cell;
  const gridH = grid.sizeZ * cell;
  const sidePanelW = 380;
  const pad = 32;

  const canvas = document.createElement('canvas');
  canvas.width = Math.max(760, gridW + sidePanelW + pad * 3);
  canvas.height = Math.max(540, gridH + pad * 2 + 96);
  const ctx = canvas.getContext('2d')!;

  ctx.fillStyle = '#090d16';
  ctx.fillRect(0, 0, canvas.width, canvas.height);

  // Encabezado
  ctx.fillStyle = '#34d399';
  ctx.font = 'bold 24px system-ui, sans-serif';
  ctx.fillText(
    `${projectName || 'VoxelPlan'} — ${lang === 'es' ? 'Capa' : 'Layer'} Y=${layerY + 1}/${grid.sizeY}`,
    pad,
    pad + 22
  );
  ctx.fillStyle = '#94a3b8';
  ctx.font = '14px system-ui, sans-serif';
  ctx.fillText(
    `${grid.sizeX}×${grid.sizeY}×${grid.sizeZ} • ${grid.nonAirCount.toLocaleString()} ${lang === 'es' ? 'bloques totales' : 'total blocks'}`,
    pad,
    pad + 46
  );

  const gx0 = pad;
  const gy0 = pad + 68;

  // Dibujar celdas de la capa
  for (let z = 0; z < grid.sizeZ; z++) {
    for (let x = 0; x < grid.sizeX; x++) {
      const px = gx0 + x * cell;
      const py = gy0 + z * cell;
      const val = grid.data[x + z * grid.sizeX + layerY * grid.sizeX * grid.sizeZ];
      if (val > 0) {
        const def = BLOCK_MAP.get(grid.palette[val - 1]);
        const [r, g, b] = def ? def.sideRgb : [180, 180, 180];
        ctx.fillStyle = `rgb(${r},${g},${b})`;
        ctx.fillRect(px, py, cell, cell);
      } else {
        ctx.fillStyle = '#0f172a';
        ctx.fillRect(px, py, cell, cell);
      }
      ctx.strokeStyle = x % 16 === 0 || z % 16 === 0 ? '#38bdf8' : '#1e293b';
      ctx.lineWidth = 1;
      ctx.strokeRect(px, py, cell, cell);
    }
  }

  // Panel derecho: Top Materiales en Stacks y Shulkers
  const sx = gx0 + gridW + pad;
  ctx.fillStyle = '#f8fafc';
  ctx.font = 'bold 16px system-ui, sans-serif';
  ctx.fillText(
    lang === 'es' ? 'Lista de Materiales (Total Obra)' : 'Survival Shopping List',
    sx,
    gy0 + 18
  );

  grid.materials.slice(0, 16).forEach((m, idx) => {
    const def = BLOCK_MAP.get(m.blockId);
    const rowY = gy0 + 44 + idx * 26;
    const [r, g, b] = def ? def.sideRgb : [200, 200, 200];
    ctx.fillStyle = `rgb(${r},${g},${b})`;
    ctx.fillRect(sx, rowY - 12, 16, 16);
    ctx.fillStyle = '#e2e8f0';
    ctx.font = '13px system-ui, sans-serif';
    const label = lang === 'es' ? def?.nameEs || m.blockId : def?.nameEn || m.blockId;
    ctx.fillText(
      `${label.slice(0, 24)}: ${m.totalCount} (${m.stacks} st + ${m.remainder})`,
      sx + 24,
      rowY
    );
  });

  if (includeWatermark) {
    ctx.fillStyle = 'rgba(148, 163, 184, 0.75)';
    ctx.font = 'bold 13px system-ui, sans-serif';
    ctx.fillText(
      'Generado gratis con VoxelPlan • Desbloquea Pro Vitalicio para planos sin marca de agua',
      pad,
      canvas.height - 14
    );
  }

  const blob: Blob = await new Promise((res) => canvas.toBlob((b) => res(b!), 'image/png'));
  return new Uint8Array(await blob.arrayBuffer());
}

/**
 * Descarga en navegador web o comparte nativamente en Android vía Capacitor Filesystem + Share
 */
export async function saveOrShareBinaryFile(
  bytes: Uint8Array,
  filename: string,
  mimeType = 'application/octet-stream'
): Promise<void> {
  if (Capacitor.isNativePlatform()) {
    let bin = '';
    const chunk = 0x8000;
    for (let i = 0; i < bytes.length; i += chunk) {
      bin += String.fromCharCode(...bytes.subarray(i, i + chunk));
    }
    const base64Data = btoa(bin);
    const written = await Filesystem.writeFile({
      path: filename,
      data: base64Data,
      directory: Directory.Cache
    });
    await Share.share({
      title: filename,
      url: written.uri,
      dialogTitle: `Exportar ${filename}`
    });
    return;
  }

  const blob = new Blob([bytes as unknown as BlobPart], { type: mimeType });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  setTimeout(() => URL.revokeObjectURL(url), 1500);
}
