import type { VoxelBuildSettings, VoxelGridSerialized } from '../types/project';
import {
  buildVoxelGridFromImage,
  buildVoxelGridFromMesh,
  type ImageInputPayload,
  type TriangleMeshPayload
} from './voxelProcessor';
import type { WorkerRequest, WorkerResponse } from '../workers/builder.worker';

let workerInstance: Worker | null = null;
let seq = 1;
const pending = new Map<
  number,
  { resolve: (val: VoxelGridSerialized) => void; reject: (err: Error) => void }
>();

function getWorker(): Worker | null {
  if (workerInstance) return workerInstance;
  try {
    workerInstance = new Worker(new URL('../workers/builder.worker.ts', import.meta.url), {
      type: 'module'
    });
    workerInstance.onmessage = (ev: MessageEvent<WorkerResponse>) => {
      const entry = pending.get(ev.data.id);
      if (!entry) return;
      pending.delete(ev.data.id);
      if (ev.data.ok) {
        entry.resolve(ev.data.result);
      } else {
        entry.reject(new Error(ev.data.error));
      }
    };
    workerInstance.onerror = (err) => {
      for (const [, entry] of pending) {
        entry.reject(new Error(err.message || 'Fallo en Web Worker'));
      }
      pending.clear();
    };
    return workerInstance;
  } catch {
    return null;
  }
}

export async function runImageVoxelJob(
  image: ImageInputPayload,
  settings: VoxelBuildSettings
): Promise<VoxelGridSerialized> {
  const worker = getWorker();
  if (!worker) {
    return buildVoxelGridFromImage(image, settings);
  }

  const id = seq++;
  const rgbaCopy = new Uint8ClampedArray(image.rgba);
  const depthCopy = image.depthMap ? new Uint8Array(image.depthMap) : undefined;
  const transferables: Transferable[] = [rgbaCopy.buffer];
  if (depthCopy) transferables.push(depthCopy.buffer);

  return new Promise<VoxelGridSerialized>((resolve, reject) => {
    pending.set(id, { resolve, reject });
    const req: WorkerRequest = {
      id,
      kind: 'image',
      image: {
        width: image.width,
        height: image.height,
        rgba: rgbaCopy,
        depthMap: depthCopy
      },
      settings
    };
    worker.postMessage(req, transferables);
  });
}

export async function runMeshVoxelJob(
  mesh: TriangleMeshPayload,
  settings: VoxelBuildSettings
): Promise<VoxelGridSerialized> {
  const worker = getWorker();
  if (!worker) {
    return buildVoxelGridFromMesh(mesh, settings);
  }

  const id = seq++;
  const posCopy = new Float32Array(mesh.positions);
  const colCopy = new Uint8Array(mesh.colors);
  return new Promise<VoxelGridSerialized>((resolve, reject) => {
    pending.set(id, { resolve, reject });
    const req: WorkerRequest = {
      id,
      kind: 'mesh',
      mesh: { positions: posCopy, colors: colCopy },
      settings
    };
    worker.postMessage(req, [posCopy.buffer, colCopy.buffer]);
  });
}
