/**
 * Estimación neuronal de profundidad 3D 100% en el navegador (costo de servidor $0)
 * usando Depth-Anything-V2-Small vía Transformers.js (ONNX / WASM) cargado bajo demanda.
 */

let cachedPipelinePromise: Promise<any> | null = null;

async function getDepthPipeline(onProgress?: (msg: string) => void): Promise<any> {
  if (!cachedPipelinePromise) {
    cachedPipelinePromise = (async () => {
      onProgress?.('Cargando motor IA 3D ligero en navegador (primera vez ~25 MB)...');
      // Carga dinámica desde CDN para mantener el paquete inicial de la web < 1 MB
      const transformersUrl = 'https://cdn.jsdelivr.net/npm/@huggingface/transformers@3.3.3';
      const mod: any = await import(/* @vite-ignore */ transformersUrl);
      if (mod.env) {
        mod.env.allowLocalModels = false;
      }
      return mod.pipeline('depth-estimation', 'onnx-community/depth-anything-v2-small', {
        device: 'wasm'
      });
    })().catch((err) => {
      cachedPipelinePromise = null;
      throw err;
    });
  }
  return cachedPipelinePromise;
}

/**
 * Ejecuta Depth-Anything-V2 sobre una imagen HTML/Canvas y devuelve un mapa de profundidad
 * redimensionado exactamente a (targetWidth x targetHeight), normalizado en [0..255]
 * donde 255 = primer plano más cercano y 0 = fondo lejano.
 */
export async function estimateDepthMapInBrowser(
  source: HTMLImageElement | HTMLCanvasElement,
  targetWidth: number,
  targetHeight: number,
  onProgress?: (msg: string) => void
): Promise<Uint8Array> {
  const estimator = await getDepthPipeline(onProgress);
  onProgress?.('Analizando geometría y profundidad 3D de la imagen...');

  // Redimensionar entrada a máx 256 px para inferencia rápida (1–3 segundos en CPU/móvil)
  const inCanvas = document.createElement('canvas');
  const maxIn = 256;
  const srcW = 'naturalWidth' in source && source.naturalWidth ? source.naturalWidth : source.width;
  const srcH = 'naturalHeight' in source && source.naturalHeight ? source.naturalHeight : source.height;
  const scale = Math.min(1, maxIn / Math.max(srcW, srcH));
  inCanvas.width = Math.max(32, Math.round(srcW * scale));
  inCanvas.height = Math.max(32, Math.round(srcH * scale));
  const inCtx = inCanvas.getContext('2d')!;
  inCtx.drawImage(source, 0, 0, inCanvas.width, inCanvas.height);

  const dataUrl = inCanvas.toDataURL('image/jpeg', 0.9);
  const output = await estimator(dataUrl);
  const depthRaw = output.depth; // RawImage de transformers.js: { width, height, channels, data: Uint8Array }

  const dw: number = depthRaw.width;
  const dh: number = depthRaw.height;
  const channels: number = depthRaw.channels || 1;
  const rawBytes: Uint8Array = depthRaw.data;

  // Volcar RawImage en un canvas temporal para reescalar suavemente a targetWidth x targetHeight
  const depthCanvas = document.createElement('canvas');
  depthCanvas.width = dw;
  depthCanvas.height = dh;
  const dCtx = depthCanvas.getContext('2d')!;
  const imgData = dCtx.createImageData(dw, dh);

  let minV = 255;
  let maxV = 0;
  for (let i = 0; i < dw * dh; i++) {
    const v = rawBytes[i * channels];
    if (v < minV) minV = v;
    if (v > maxV) maxV = v;
  }
  const range = Math.max(1, maxV - minV);

  for (let i = 0; i < dw * dh; i++) {
    const norm = Math.round(((rawBytes[i * channels] - minV) / range) * 255);
    const o = i * 4;
    imgData.data[o] = norm;
    imgData.data[o + 1] = norm;
    imgData.data[o + 2] = norm;
    imgData.data[o + 3] = 255;
  }
  dCtx.putImageData(imgData, 0, 0);

  const outCanvas = document.createElement('canvas');
  outCanvas.width = targetWidth;
  outCanvas.height = targetHeight;
  const outCtx = outCanvas.getContext('2d')!;
  outCtx.imageSmoothingEnabled = true;
  outCtx.drawImage(depthCanvas, 0, 0, targetWidth, targetHeight);
  const resized = outCtx.getImageData(0, 0, targetWidth, targetHeight).data;

  const outDepth = new Uint8Array(targetWidth * targetHeight);
  for (let i = 0; i < targetWidth * targetHeight; i++) {
    outDepth[i] = resized[i * 4];
  }
  return outDepth;
}
