import {
  buildVoxelGridFromImage,
  buildVoxelGridFromMesh,
  type ImageInputPayload,
  type TriangleMeshPayload
} from '../engine/voxelProcessor';
import type { VoxelBuildSettings, VoxelGridSerialized } from '../types/project';

export type WorkerRequest =
  | {
      id: number;
      kind: 'image';
      image: ImageInputPayload;
      settings: VoxelBuildSettings;
    }
  | {
      id: number;
      kind: 'mesh';
      mesh: TriangleMeshPayload;
      settings: VoxelBuildSettings;
    };

export type WorkerResponse =
  | {
      id: number;
      ok: true;
      result: VoxelGridSerialized;
    }
  | {
      id: number;
      ok: false;
      error: string;
    };

self.onmessage = (event: MessageEvent<WorkerRequest>) => {
  const msg = event.data;
  try {
    const result =
      msg.kind === 'image'
        ? buildVoxelGridFromImage(msg.image, msg.settings)
        : buildVoxelGridFromMesh(msg.mesh, msg.settings);

    const response: WorkerResponse = { id: msg.id, ok: true, result };
    (self as unknown as Worker).postMessage(response, [
      result.data.buffer,
      result.supportMask.buffer,
      result.floatingMask.buffer
    ]);
  } catch (err) {
    const response: WorkerResponse = {
      id: msg.id,
      ok: false,
      error: err instanceof Error ? err.message : 'Error desconocido en Web Worker'
    };
    (self as unknown as Worker).postMessage(response);
  }
};
