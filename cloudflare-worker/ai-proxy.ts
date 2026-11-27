/**
 * Cloudflare Worker listo para Fase 2: Proxy seguro para Image-to-3D
 * - Protege tus llaves FAL_KEY (fal-ai/trellis a $0.02/gen y fal-ai/hunyuan3d/v2/turbo HD)
 * - 100,000 peticiones/día gratis en Cloudflare Workers, sin pausas por inactividad.
 *
 * Despliegue en Fase 2:
 *   cd cloudflare-worker
 *   npx wrangler secret put FAL_KEY
 *   npx wrangler deploy
 */

export interface Env {
  FAL_KEY: string;
  ALLOWED_ORIGIN?: string;
}

const CORS_HEADERS = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
  'Access-Control-Allow-Headers': 'Content-Type, Authorization'
};

export default {
  async fetch(request: Request, env: Env): Promise<Response> {
    if (request.method === 'OPTIONS') {
      return new Response(null, { headers: CORS_HEADERS });
    }

    const url = new URL(request.url);
    if (request.method !== 'POST' || url.pathname !== '/api/image-to-3d') {
      return new Response('VoxelPlan Phase 2 AI Worker Active', {
        status: 200,
        headers: CORS_HEADERS
      });
    }

    if (!env.FAL_KEY) {
      return new Response('FAL_KEY secret not configured on Worker', {
        status: 500,
        headers: CORS_HEADERS
      });
    }

    const form = await request.formData();
    const image = form.get('image');
    const tier = (form.get('tier') as string) || 'standard_trellis';

    if (!(image instanceof File)) {
      return new Response('Missing image file', { status: 400, headers: CORS_HEADERS });
    }

    // Convertir imagen a Data URI para enviarla directamente al endpoint síncrono de fal.ai
    const bytes = new Uint8Array(await image.arrayBuffer());
    let binary = '';
    for (let i = 0; i < bytes.length; i += 0x8000) {
      binary += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
    }
    const dataUri = `data:${image.type || 'image/png'};base64,${btoa(binary)}`;

    // Estándar ($0.02/gen): fal-ai/trellis | HD ($0.30/gen): fal-ai/hunyuan3d/v2/turbo
    const modelEndpoint =
      tier === 'hd_tripo'
        ? 'https://fal.run/fal-ai/hunyuan3d/v2/turbo'
        : 'https://fal.run/fal-ai/trellis';

    const falRes = await fetch(modelEndpoint, {
      method: 'POST',
      headers: {
        Authorization: `Key ${env.FAL_KEY}`,
        'Content-Type': 'application/json'
      },
      body: JSON.stringify({
        image_url: dataUri
      })
    });

    if (!falRes.ok) {
      const errText = await falRes.text();
      return new Response(`Upstream AI error: ${errText}`, {
        status: 502,
        headers: CORS_HEADERS
      });
    }

    const json = (await falRes.json()) as {
      model_mesh?: { url?: string };
      glb_mesh?: { url?: string };
    };
    const glbUrl = json.model_mesh?.url || json.glb_mesh?.url;
    if (!glbUrl) {
      return new Response('AI response did not return a .glb URL', {
        status: 502,
        headers: CORS_HEADERS
      });
    }

    const glbFetch = await fetch(glbUrl);
    const glbBytes = await glbFetch.arrayBuffer();

    return new Response(glbBytes, {
      status: 200,
      headers: {
        ...CORS_HEADERS,
        'Content-Type': 'model/gltf-binary'
      }
    });
  }
};
