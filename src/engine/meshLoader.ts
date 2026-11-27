import * as THREE from 'three';
import { OBJLoader } from 'three/examples/jsm/loaders/OBJLoader.js';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import type { CropRectNormalized } from '../types/project';
import type { ImageInputPayload, TriangleMeshPayload } from './voxelProcessor';

/**
 * Recorta y redimensiona una imagen al tamaño deseado en bloques, aplicando además
 * una máscara opcional pintada con el borrador táctil para limpiar cielo/bosque a mano.
 */
export async function rasterizeImageToSize(
  source: HTMLImageElement | HTMLCanvasElement,
  targetWidth: number,
  targetHeight: number,
  crop?: CropRectNormalized,
  eraseMaskCanvas?: HTMLCanvasElement | null
): Promise<ImageInputPayload> {
  const w = Math.max(4, Math.min(256, Math.round(targetWidth)));
  const h = Math.max(4, Math.min(384, Math.round(targetHeight)));
  const srcW = 'naturalWidth' in source && source.naturalWidth ? source.naturalWidth : source.width;
  const srcH = 'naturalHeight' in source && source.naturalHeight ? source.naturalHeight : source.height;

  const sx = crop ? Math.round(crop.x * srcW) : 0;
  const sy = crop ? Math.round(crop.y * srcH) : 0;
  const sw = crop ? Math.max(8, Math.round(crop.w * srcW)) : srcW;
  const sh = crop ? Math.max(8, Math.round(crop.h * srcH)) : srcH;

  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d')!;
  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = 'high';
  ctx.clearRect(0, 0, w, h);
  ctx.drawImage(source, sx, sy, sw, sh, 0, 0, w, h);

  if (eraseMaskCanvas) {
    // Borrar píxeles marcados por el usuario en la máscara (alpha = 0 donde pintó borrar)
    const mCanvas = document.createElement('canvas');
    mCanvas.width = w;
    mCanvas.height = h;
    const mCtx = mCanvas.getContext('2d')!;
    mCtx.drawImage(
      eraseMaskCanvas,
      crop ? Math.round(crop.x * eraseMaskCanvas.width) : 0,
      crop ? Math.round(crop.y * eraseMaskCanvas.height) : 0,
      crop ? Math.max(1, Math.round(crop.w * eraseMaskCanvas.width)) : eraseMaskCanvas.width,
      crop ? Math.max(1, Math.round(crop.h * eraseMaskCanvas.height)) : eraseMaskCanvas.height,
      0,
      0,
      w,
      h
    );
    const maskBytes = mCtx.getImageData(0, 0, w, h).data;
    const imgData = ctx.getImageData(0, 0, w, h);
    for (let i = 0; i < w * h; i++) {
      if (maskBytes[i * 4 + 3] > 64) {
        imgData.data[i * 4 + 3] = 0;
      }
    }
    ctx.putImageData(imgData, 0, 0);
  }

  const data = ctx.getImageData(0, 0, w, h);
  return {
    width: w,
    height: h,
    rgba: data.data
  };
}

/**
 * Genera una vista previa en DataURL de la región recortada para el comparador "Foto vs Minecraft"
 */
export function renderCroppedPreviewUrl(
  source: HTMLImageElement | HTMLCanvasElement,
  crop?: CropRectNormalized
): string {
  const srcW = 'naturalWidth' in source && source.naturalWidth ? source.naturalWidth : source.width;
  const srcH = 'naturalHeight' in source && source.naturalHeight ? source.naturalHeight : source.height;
  const sx = crop ? Math.round(crop.x * srcW) : 0;
  const sy = crop ? Math.round(crop.y * srcH) : 0;
  const sw = crop ? Math.max(8, Math.round(crop.w * srcW)) : srcW;
  const sh = crop ? Math.max(8, Math.round(crop.h * srcH)) : srcH;

  const maxSide = 480;
  const scale = Math.min(1, maxSide / Math.max(sw, sh));
  const c = document.createElement('canvas');
  c.width = Math.max(32, Math.round(sw * scale));
  c.height = Math.max(32, Math.round(sh * scale));
  const ctx = c.getContext('2d')!;
  ctx.drawImage(source, sx, sy, sw, sh, 0, 0, c.width, c.height);
  return c.toDataURL('image/png');
}

function extractTrianglesFromObject3D(root: THREE.Object3D): TriangleMeshPayload {
  root.updateMatrixWorld(true);
  const posList: number[] = [];
  const colList: number[] = [];

  const vA = new THREE.Vector3();
  const vB = new THREE.Vector3();
  const vC = new THREE.Vector3();

  const texCanvasCache = new Map<THREE.Texture, ImageData>();
  const getTexImageData = (tex: THREE.Texture): ImageData | null => {
    if (texCanvasCache.has(tex)) return texCanvasCache.get(tex)!;
    const img = tex.image as HTMLImageElement | HTMLCanvasElement | ImageBitmap | undefined;
    if (!img || !('width' in img) || !img.width || !img.height) return null;
    try {
      const c = document.createElement('canvas');
      const cw = Math.min(256, img.width);
      const ch = Math.min(256, img.height);
      c.width = cw;
      c.height = ch;
      const ctx = c.getContext('2d')!;
      ctx.drawImage(img as CanvasImageSource, 0, 0, cw, ch);
      const id = ctx.getImageData(0, 0, cw, ch);
      texCanvasCache.set(tex, id);
      return id;
    } catch {
      return null;
    }
  };

  root.traverse((obj) => {
    if (!(obj instanceof THREE.Mesh)) return;
    const geom = obj.geometry as THREE.BufferGeometry;
    if (!geom || !geom.attributes.position) return;

    const posAttr = geom.attributes.position;
    const colAttr = geom.attributes.color;
    const uvAttr = geom.attributes.uv;
    const indexAttr = geom.index;

    const mat = Array.isArray(obj.material) ? obj.material[0] : obj.material;
    let baseColor = new THREE.Color(0xcbd5e1);
    let mapTex: THREE.Texture | null = null;

    if (mat && 'color' in mat && mat.color instanceof THREE.Color) {
      baseColor = mat.color.clone();
    }
    if (mat && 'map' in mat && mat.map instanceof THREE.Texture) {
      mapTex = mat.map;
    }
    const texData = mapTex ? getTexImageData(mapTex) : null;

    const triCount = indexAttr ? Math.floor(indexAttr.count / 3) : Math.floor(posAttr.count / 3);
    const stride = Math.max(1, Math.ceil(triCount / 120_000));

    for (let t = 0; t < triCount; t += stride) {
      const i0 = indexAttr ? indexAttr.getX(t * 3) : t * 3;
      const i1 = indexAttr ? indexAttr.getX(t * 3 + 1) : t * 3 + 1;
      const i2 = indexAttr ? indexAttr.getX(t * 3 + 2) : t * 3 + 2;

      vA.fromBufferAttribute(posAttr, i0).applyMatrix4(obj.matrixWorld);
      vB.fromBufferAttribute(posAttr, i1).applyMatrix4(obj.matrixWorld);
      vC.fromBufferAttribute(posAttr, i2).applyMatrix4(obj.matrixWorld);

      posList.push(vA.x, vA.y, vA.z, vB.x, vB.y, vB.z, vC.x, vC.y, vC.z);

      let r = Math.round(baseColor.r * 255);
      let g = Math.round(baseColor.g * 255);
      let b = Math.round(baseColor.b * 255);

      if (texData && uvAttr) {
        const u = (((uvAttr.getX(i0) + uvAttr.getX(i1) + uvAttr.getX(i2)) / 3) % 1 + 1) % 1;
        const v = (((uvAttr.getY(i0) + uvAttr.getY(i1) + uvAttr.getY(i2)) / 3) % 1 + 1) % 1;
        const px = Math.min(texData.width - 1, Math.floor(u * texData.width));
        const py = Math.min(texData.height - 1, Math.floor((1 - v) * texData.height));
        const off = (py * texData.width + px) * 4;
        r = texData.data[off];
        g = texData.data[off + 1];
        b = texData.data[off + 2];
      } else if (colAttr) {
        r = Math.round(((colAttr.getX(i0) + colAttr.getX(i1) + colAttr.getX(i2)) / 3) * 255);
        g = Math.round(((colAttr.getY(i0) + colAttr.getY(i1) + colAttr.getY(i2)) / 3) * 255);
        b = Math.round(((colAttr.getZ(i0) + colAttr.getZ(i1) + colAttr.getZ(i2)) / 3) * 255);
      }

      colList.push(r, g, b);
    }
  });

  return {
    positions: new Float32Array(posList),
    colors: new Uint8Array(colList)
  };
}

export async function parse3DModelFile(file: File): Promise<TriangleMeshPayload> {
  const ext = file.name.toLowerCase().split('.').pop() || '';
  if (ext === 'obj') {
    const text = await file.text();
    const loader = new OBJLoader();
    const group = loader.parse(text);
    return extractTrianglesFromObject3D(group);
  }

  const buffer = await file.arrayBuffer();
  const loader = new GLTFLoader();
  const gltf = await loader.parseAsync(buffer, '');
  return extractTrianglesFromObject3D(gltf.scene);
}

export function createStarterDemoCanvas(kind: 'castle' | 'crest' | 'cottage'): HTMLCanvasElement {
  const c = document.createElement('canvas');
  c.width = 96;
  c.height = 72;
  const ctx = c.getContext('2d')!;
  ctx.clearRect(0, 0, 96, 72);

  if (kind === 'castle') {
    // Castillo medieval estilo Alcázar con torre del homenaje, nave y torres con chapiteles cónicos de pizarra
    // Torre trasera central (Torre del Homenaje)
    ctx.fillStyle = '#d6c7a5';
    ctx.fillRect(34, 14, 24, 52);
    // Almenas
    ctx.fillStyle = '#e5d8b8';
    for (let x = 34; x < 58; x += 6) ctx.fillRect(x, 10, 4, 5);
    // Nave central
    ctx.fillStyle = '#c2b290';
    ctx.fillRect(20, 34, 54, 34);
    // Tejado pizarra oscuro
    ctx.fillStyle = '#3f424a';
    ctx.beginPath();
    ctx.moveTo(18, 34);
    ctx.lineTo(47, 22);
    ctx.lineTo(76, 34);
    ctx.closePath();
    ctx.fill();
    // Torre izquierda cónica
    ctx.fillStyle = '#cfc09e';
    ctx.fillRect(10, 32, 12, 36);
    ctx.fillStyle = '#333740';
    ctx.beginPath();
    ctx.moveTo(8, 32);
    ctx.lineTo(16, 16);
    ctx.lineTo(24, 32);
    ctx.closePath();
    ctx.fill();
    // Torre derecha alta con chapitel cónico
    ctx.fillStyle = '#d9caa7';
    ctx.fillRect(68, 24, 16, 44);
    ctx.fillStyle = '#333740';
    ctx.beginPath();
    ctx.moveTo(65, 24);
    ctx.lineTo(76, 6);
    ctx.lineTo(87, 24);
    ctx.closePath();
    ctx.fill();
    // Ventanas y portón
    ctx.fillStyle = '#292524';
    ctx.fillRect(42, 54, 10, 14);
    ctx.fillStyle = '#fbbf24';
    ctx.fillRect(74, 34, 4, 6);
    ctx.fillRect(14, 40, 3, 5);
    ctx.fillRect(30, 44, 4, 5);
    ctx.fillRect(58, 44, 4, 5);
    return c;
  }

  if (kind === 'crest') {
    c.width = 64;
    c.height = 64;
    ctx.fillStyle = '#1e3a8a';
    ctx.beginPath();
    ctx.moveTo(12, 14);
    ctx.lineTo(52, 14);
    ctx.lineTo(52, 36);
    ctx.quadraticCurveTo(52, 54, 32, 60);
    ctx.quadraticCurveTo(12, 54, 12, 36);
    ctx.closePath();
    ctx.fill();
    ctx.lineWidth = 4;
    ctx.strokeStyle = '#facc15';
    ctx.stroke();
    ctx.fillStyle = '#f8fafc';
    ctx.fillRect(29, 18, 6, 36);
    ctx.fillRect(17, 31, 30, 6);
    ctx.fillStyle = '#38bdf8';
    ctx.fillRect(27, 29, 10, 10);
    ctx.fillStyle = '#f59e0b';
    ctx.beginPath();
    ctx.moveTo(18, 13);
    ctx.lineTo(20, 4);
    ctx.lineTo(27, 10);
    ctx.lineTo(32, 3);
    ctx.lineTo(37, 10);
    ctx.lineTo(44, 4);
    ctx.lineTo(46, 13);
    ctx.closePath();
    ctx.fill();
    return c;
  }

  // Cabaña medieval
  c.width = 64;
  c.height = 64;
  ctx.fillStyle = '#65a30d';
  ctx.fillRect(6, 52, 52, 8);
  ctx.fillStyle = '#d6d3d1';
  ctx.fillRect(16, 30, 32, 22);
  ctx.fillStyle = '#78350f';
  ctx.fillRect(16, 30, 4, 22);
  ctx.fillRect(44, 30, 4, 22);
  ctx.fillStyle = '#92400e';
  ctx.fillRect(28, 40, 8, 12);
  ctx.fillStyle = '#fde047';
  ctx.fillRect(21, 35, 5, 5);
  ctx.fillRect(38, 35, 5, 5);
  ctx.fillStyle = '#b91c1c';
  ctx.beginPath();
  ctx.moveTo(10, 31);
  ctx.lineTo(32, 11);
  ctx.lineTo(54, 31);
  ctx.closePath();
  ctx.fill();
  return c;
}

export function createStarter3DTowerMesh(): TriangleMeshPayload {
  const group = new THREE.Group();
  const addPart = (geom: THREE.BufferGeometry, hex: number, x: number, y: number, z: number) => {
    const mat = new THREE.MeshBasicMaterial({ color: hex });
    const m = new THREE.Mesh(geom, mat);
    m.position.set(x, y, z);
    group.add(m);
  };

  addPart(new THREE.BoxGeometry(14, 4, 14), 0x64748b, 0, 2, 0);
  addPart(new THREE.BoxGeometry(10, 14, 10), 0x94a3b8, 0, 11, 0);
  addPart(new THREE.BoxGeometry(13, 2, 13), 0x78350f, 0, 19, 0);
  addPart(new THREE.BoxGeometry(1.6, 5, 1.6), 0x92400e, -5, 22.5, -5);
  addPart(new THREE.BoxGeometry(1.6, 5, 1.6), 0x92400e, 5, 22.5, -5);
  addPart(new THREE.BoxGeometry(1.6, 5, 1.6), 0x92400e, -5, 22.5, 5);
  addPart(new THREE.BoxGeometry(1.6, 5, 1.6), 0x92400e, 5, 22.5, 5);
  addPart(new THREE.BoxGeometry(4, 4, 4), 0xfacc15, 0, 22, 0);
  const roof = new THREE.ConeGeometry(9.5, 9, 4);
  roof.rotateY(Math.PI / 4);
  addPart(roof, 0xb91c1c, 0, 29.5, 0);

  return extractTrianglesFromObject3D(group);
}
