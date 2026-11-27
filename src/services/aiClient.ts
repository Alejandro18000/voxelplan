import { APP_CONFIG } from '../config/appConfig';
import { parse3DModelFile } from '../engine/meshLoader';
import type { TriangleMeshPayload } from '../engine/voxelProcessor';

export type AiQualityTier = 'standard_trellis' | 'hd_tripo';

/**
 * Cliente para la Fase 2 (Foto única -> Escultura 3D mediante Cloudflare Worker conectado a fal-ai/trellis o Tripo3D).
 * Tarifa blindada de márgenes:
 * - Estándar (fal-ai/trellis, $0.02 API) = 1 crédito
 * - HD (Tripo3D / Hunyuan3D Rapid, $0.30 API) = 10 créditos
 */
export async function generate3DMeshFromSinglePhotoAI(
  imageFile: File,
  tier: AiQualityTier
): Promise<TriangleMeshPayload> {
  if (!APP_CONFIG.aiWorkerEndpoint) {
    throw new Error('NO_WORKER_CONFIGURED');
  }

  const form = new FormData();
  form.append('image', imageFile);
  form.append('tier', tier);

  const res = await fetch(`${APP_CONFIG.aiWorkerEndpoint.replace(/\/$/, '')}/api/image-to-3d`, {
    method: 'POST',
    body: form
  });

  if (!res.ok) {
    const text = await res.text();
    throw new Error(text || `Error HTTP ${res.status} al generar modelo 3D`);
  }

  const glbBuffer = await res.arrayBuffer();
  const glbFile = new File([glbBuffer], 'ai_generated.glb', { type: 'model/gltf-binary' });
  return parse3DModelFile(glbFile);
}
