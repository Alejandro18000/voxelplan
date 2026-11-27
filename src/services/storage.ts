import type { SavedProject, VoxelBuildSummaryStored, VoxelGridSerialized } from '../types/project';

const DB_NAME = 'voxelplan_db_v1';
const STORE_PROJECTS = 'projects';
const STORE_META = 'meta';

function openDatabase(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open(DB_NAME, 1);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains(STORE_PROJECTS)) {
        db.createObjectStore(STORE_PROJECTS, { keyPath: 'id' });
      }
      if (!db.objectStoreNames.contains(STORE_META)) {
        db.createObjectStore(STORE_META);
      }
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

function bytesToBase64(bytes: Uint8Array): string {
  let binary = '';
  const chunk = 0x8000;
  for (let i = 0; i < bytes.length; i += chunk) {
    binary += String.fromCharCode(...bytes.subarray(i, i + chunk));
  }
  return btoa(binary);
}

function base64ToBytes(b64: string): Uint8Array {
  const bin = atob(b64);
  const out = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) {
    out[i] = bin.charCodeAt(i);
  }
  return out;
}

export function serializeGridForStorage(grid: VoxelGridSerialized): VoxelBuildSummaryStored {
  return {
    sizeX: grid.sizeX,
    sizeY: grid.sizeY,
    sizeZ: grid.sizeZ,
    palette: grid.palette,
    dataBase64: bytesToBase64(new Uint8Array(grid.data.buffer, grid.data.byteOffset, grid.data.byteLength)),
    supportBase64: bytesToBase64(grid.supportMask),
    floatingBase64: bytesToBase64(grid.floatingMask),
    decorativeBase64: grid.decorativeMask ? bytesToBase64(grid.decorativeMask) : undefined,
    materials: grid.materials,
    substitutions: grid.substitutions,
    nonAirCount: grid.nonAirCount
  };
}

export function deserializeGridFromStorage(stored: VoxelBuildSummaryStored): VoxelGridSerialized {
  const rawBytes = base64ToBytes(stored.dataBase64);
  const aligned = new Uint8Array(rawBytes.length);
  aligned.set(rawBytes);
  return {
    sizeX: stored.sizeX,
    sizeY: stored.sizeY,
    sizeZ: stored.sizeZ,
    palette: stored.palette,
    data: new Uint16Array(aligned.buffer),
    supportMask: base64ToBytes(stored.supportBase64),
    floatingMask: base64ToBytes(stored.floatingBase64),
    decorativeMask: stored.decorativeBase64
      ? base64ToBytes(stored.decorativeBase64)
      : new Uint8Array(stored.sizeX * stored.sizeY * stored.sizeZ),
    materials: stored.materials,
    substitutions: stored.substitutions,
    nonAirCount: stored.nonAirCount,
    computeMs: 0
  };
}

export async function saveProjectToDb(project: SavedProject): Promise<void> {
  const db = await openDatabase();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE_PROJECTS, 'readwrite');
    tx.objectStore(STORE_PROJECTS).put(project);
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });
}

export async function listProjectsFromDb(): Promise<SavedProject[]> {
  const db = await openDatabase();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE_PROJECTS, 'readonly');
    const req = tx.objectStore(STORE_PROJECTS).getAll();
    req.onsuccess = () => {
      const items = (req.result as SavedProject[]) || [];
      items.sort((a, b) => b.updatedAt - a.updatedAt);
      resolve(items);
    };
    req.onerror = () => reject(req.error);
  });
}

export async function deleteProjectFromDb(id: string): Promise<void> {
  const db = await openDatabase();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE_PROJECTS, 'readwrite');
    tx.objectStore(STORE_PROJECTS).delete(id);
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });
}

export interface UserEntitlements {
  isProLifetime: boolean;
  aiCredits: number;
  freeRewardedExportsLeft: number;
}

const DEFAULT_ENTITLEMENTS: UserEntitlements = {
  isProLifetime: false,
  aiCredits: 2, // 2 créditos de bienvenida para probar el flujo
  freeRewardedExportsLeft: 1
};

export async function getUserEntitlements(): Promise<UserEntitlements> {
  try {
    const db = await openDatabase();
    return await new Promise((resolve) => {
      const tx = db.transaction(STORE_META, 'readonly');
      const req = tx.objectStore(STORE_META).get('entitlements');
      req.onsuccess = () => resolve((req.result as UserEntitlements) || DEFAULT_ENTITLEMENTS);
      req.onerror = () => resolve(DEFAULT_ENTITLEMENTS);
    });
  } catch {
    return DEFAULT_ENTITLEMENTS;
  }
}

export async function saveUserEntitlements(ent: UserEntitlements): Promise<void> {
  const db = await openDatabase();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE_META, 'readwrite');
    tx.objectStore(STORE_META).put(ent, 'entitlements');
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });
}
