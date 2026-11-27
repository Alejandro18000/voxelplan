import * as THREE from 'three';
import { OBJLoader } from 'three/examples/jsm/loaders/OBJLoader.js';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import type { ImageInputPayload, TriangleMeshPayload } from './voxelProcessor';

/**
 * Redimensiona una imagen HTML/File al tamaño objetivo de bloques manteniendo nitidez
 */
export async function rasterizeImageToSize(
  source: HTMLImageElement | HTMLCanvasElement,
  targetWidth: number,
  targetHeight: number
): Promise<ImageInputPayload> {
  const w = Math.max(4, Math.min(256, Math.round(targetWidth)));
  const h = Math.max(4, Math.min(384, Math.round(targetHeight)));
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d')!;
  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = 'high';
  ctx.clearRect(0, 0, w, h);
  ctx.drawImage(source, 0, 0, w, h);
  const data = ctx.getImageData(0, 0, w, h);
  return {
    width: w,
    height: h,
    rgba: data.data
  };
}

/**
 * Extrae todos los triángulos en coordenadas de mundo + color difuso/textura de un Object3D (.obj / .glb)
 */
function extractTrianglesFromObject3D(root: THREE.Object3D): TriangleMeshPayload {
  root.updateMatrixWorld(true);
  const posList: number[] = [];
  const colList: number[] = [];

  const vA = new THREE.Vector3();
  const vB = new THREE.Vector3();
  const vC = new THREE.Vector3();

  // Caché de lectura de píxeles para texturas embebidas en archivos .glb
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
    // Protección OOM en móviles ante mallas gigantescas (>180k triángulos) mediante submuestreo uniforme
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

/**
 * Genera una imagen de demostración nítida ( Torreón / Escudo Medieval ) para probar al instante sin subir archivo
 */
export function createStarterDemoCanvas(kind: 'crest' | 'cottage'): HTMLCanvasElement {
  const c = document.createElement('canvas');
  c.width = 64;
  c.height = 64;
  const ctx = c.getContext('2d')!;
  ctx.clearRect(0, 0, 64, 64);

  if (kind === 'crest') {
    // Escudo heráldico real con corona dorada y gema azul (dispara sugerencia inteligente de oro/lapislázuli)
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

    // Cruz interior clara
    ctx.fillStyle = '#f8fafc';
    ctx.fillRect(29, 18, 6, 36);
    ctx.fillRect(17, 31, 30, 6);

    // Gema central cian brillante
    ctx.fillStyle = '#38bdf8';
    ctx.fillRect(27, 29, 10, 10);

    // Corona superior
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
  } else {
    // Cabaña / Torreón acogedor sobre colina verde
    ctx.fillStyle = '#65a30d';
    ctx.fillRect(6, 52, 52, 8);
    // Muros de piedra y madera
    ctx.fillStyle = '#d6d3d1';
    ctx.fillRect(16, 30, 32, 22);
    ctx.fillStyle = '#78350f';
    ctx.fillRect(16, 30, 4, 22);
    ctx.fillRect(44, 30, 4, 22);
    // Puerta y ventanas iluminadas
    ctx.fillStyle = '#92400e';
    ctx.fillRect(28, 40, 8, 12);
    ctx.fillStyle = '#fde047';
    ctx.fillRect(21, 35, 5, 5);
    ctx.fillRect(38, 35, 5, 5);
    // Techo rojo a dos aguas
    ctx.fillStyle = '#b91c1c';
    ctx.beginPath();
    ctx.moveTo(10, 31);
    ctx.lineTo(32, 11);
    ctx.lineTo(54, 31);
    ctx.closePath();
    ctx.fill();
  }

  return c;
}

/**
 * Genera una malla 3D procedural local (Torre de Vigilancia Medieval 3D) para probar el modo 3D + Hollowing al instante
 */
export function createStarter3DTowerMesh(): TriangleMeshPayload {
  const group = new THREE.Group();

  const addPart = (geom: THREE.BufferGeometry, hex: number, x: number, y: number, z: number) => {
    const mat = new THREE.MeshBasicMaterial({ color: hex });
    const m = new THREE.Mesh(geom, mat);
    m.position.set(x, y, z);
    group.add(m);
  };

  // Base de ladrillos de piedra
  addPart(new THREE.BoxGeometry(14, 4, 14), 0x64748b, 0, 2, 0);
  // Cuerpo de torre
  addPart(new THREE.BoxGeometry(10, 14, 10), 0x94a3b8, 0, 11, 0);
  // Vigas de madera oscura en plataforma superior
  addPart(new THREE.BoxGeometry(13, 2, 13), 0x78350f, 0, 19, 0);
  // 4 Pilares del mirador
  addPart(new THREE.BoxGeometry(1.6, 5, 1.6), 0x92400e, -5, 22.5, -5);
  addPart(new THREE.BoxGeometry(1.6, 5, 1.6), 0x92400e, 5, 22.5, -5);
  addPart(new THREE.BoxGeometry(1.6, 5, 1.6), 0x92400e, -5, 22.5, 5);
  addPart(new THREE.BoxGeometry(1.6, 5, 1.6), 0x92400e, 5, 22.5, 5);
  // Linterna dorada central en el mirador
  addPart(new THREE.BoxGeometry(4, 4, 4), 0xfacc15, 0, 22, 0);
  // Tejado piramidal rojo carmesí
  const roof = new THREE.ConeGeometry(9.5, 9, 4);
  roof.rotateY(Math.PI / 4);
  addPart(roof, 0xb91c1c, 0, 29.5, 0);

  return extractTrianglesFromObject3D(group);
}
