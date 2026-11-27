import React, { useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import { RotateCcw, Eye, AlertTriangle, Scissors, Box } from 'lucide-react';
import { APP_CONFIG } from '../config/appConfig';
import { BLOCK_MAP } from '../data/blocks';
import type { BlockAtlasResult } from '../engine/textureAtlas';
import type { Language, SliceAxis, VoxelGridSerialized } from '../types/project';

export type Render3DCutMode = 'full_model' | 'up_to_slice' | 'single_slice';

interface Viewer3DProps {
  grid: VoxelGridSerialized;
  atlas: BlockAtlasResult;
  sliceAxis: SliceAxis;
  currentSlice: number;
  cutMode: Render3DCutMode;
  onChangeCutMode: (mode: Render3DCutMode) => void;
  highlightedBlockId: string | null;
  lang: Language;
}

export const Viewer3D: React.FC<Viewer3DProps> = ({
  grid,
  atlas,
  sliceAxis,
  currentSlice,
  cutMode,
  onChangeCutMode,
  highlightedBlockId,
  lang
}) => {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const [contextLost, setContextLost] = useState(false);
  const [rebuildTick, setRebuildTick] = useState(0);

  const exceedsSafe3D = grid.nonAirCount > APP_CONFIG.maxSafe3DVoxels;

  const sceneRefs = useRef<{
    renderer: THREE.WebGLRenderer;
    scene: THREE.Scene;
    camera: THREE.PerspectiveCamera;
    controls: OrbitControls;
    voxelGroup: THREE.Group;
    gridHelper: THREE.GridHelper;
    rafId: number;
  } | null>(null);

  useEffect(() => {
    if (exceedsSafe3D) return;
    const host = containerRef.current;
    if (!host) return;

    const scene = new THREE.Scene();
    scene.background = new THREE.Color(0x090d16);

    const width = Math.max(280, host.clientWidth);
    const height = Math.max(280, host.clientHeight);

    const camera = new THREE.PerspectiveCamera(45, width / height, 0.1, 2000);
    const maxDim = Math.max(grid.sizeX, grid.sizeY, grid.sizeZ);
    camera.position.set(maxDim * 1.35, maxDim * 0.95, maxDim * 1.55);

    const renderer = new THREE.WebGLRenderer({
      antialias: false,
      powerPreference: 'high-performance'
    });
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.5));
    renderer.setSize(width, height);
    host.innerHTML = '';
    host.appendChild(renderer.domElement);

    const ambient = new THREE.AmbientLight(0xffffff, 0.78);
    scene.add(ambient);
    const dirLight = new THREE.DirectionalLight(0xffffff, 0.68);
    dirLight.position.set(70, 120, 90);
    scene.add(dirLight);
    const backLight = new THREE.DirectionalLight(0x93c5fd, 0.28);
    backLight.position.set(-60, 40, -80);
    scene.add(backLight);

    const gridHelper = new THREE.GridHelper(
      Math.max(16, Math.ceil(Math.max(grid.sizeX, grid.sizeZ) / 16) * 16),
      Math.max(1, Math.ceil(Math.max(grid.sizeX, grid.sizeZ) / 16)),
      0x38bdf8,
      0x1e293b
    );
    gridHelper.position.y = -0.5;
    scene.add(gridHelper);

    const voxelGroup = new THREE.Group();
    scene.add(voxelGroup);

    const controls = new OrbitControls(camera, renderer.domElement);
    controls.enableDamping = true;
    controls.dampingFactor = 0.08;
    controls.autoRotate = true;
    controls.autoRotateSpeed = 0.8;
    controls.target.set(0, (grid.sizeY - 1) * 0.5, 0);
    controls.update();

    // Detener rotación suave apenas el usuario interactúa con el modelo
    const stopAutoRotate = () => {
      controls.autoRotate = false;
    };
    renderer.domElement.addEventListener('pointerdown', stopAutoRotate);

    let rafId = 0;
    const animate = () => {
      rafId = requestAnimationFrame(animate);
      controls.update();
      renderer.render(scene, camera);
    };
    animate();

    const onContextLost = (e: Event) => {
      e.preventDefault();
      setContextLost(true);
    };
    const onContextRestored = () => {
      setContextLost(false);
      setRebuildTick((t) => t + 1);
    };

    renderer.domElement.addEventListener('webglcontextlost', onContextLost, false);
    renderer.domElement.addEventListener('webglcontextrestored', onContextRestored, false);

    const resizeObs = new ResizeObserver((entries) => {
      for (const entry of entries) {
        const w = Math.max(200, entry.contentRect.width);
        const h = Math.max(220, entry.contentRect.height);
        camera.aspect = w / h;
        camera.updateProjectionMatrix();
        renderer.setSize(w, h);
      }
    });
    resizeObs.observe(host);

    sceneRefs.current = {
      renderer,
      scene,
      camera,
      controls,
      voxelGroup,
      gridHelper,
      rafId
    };

    return () => {
      cancelAnimationFrame(rafId);
      resizeObs.disconnect();
      renderer.domElement.removeEventListener('pointerdown', stopAutoRotate);
      renderer.domElement.removeEventListener('webglcontextlost', onContextLost);
      renderer.domElement.removeEventListener('webglcontextrestored', onContextRestored);
      controls.dispose();
      renderer.dispose();
      sceneRefs.current = null;
    };
  }, [exceedsSafe3D, rebuildTick]);

  // Reencuadrar cámara automáticamente cuando cambia el tamaño del modelo cargado
  useEffect(() => {
    const refs = sceneRefs.current;
    if (!refs || exceedsSafe3D) return;
    const maxDim = Math.max(grid.sizeX, grid.sizeY, grid.sizeZ);
    refs.camera.position.set(maxDim * 1.15, maxDim * 0.95, maxDim * 1.35);
    refs.controls.target.set(0, grid.sizeY * 0.42, 0);
    refs.controls.update();
  }, [grid.sizeX, grid.sizeY, grid.sizeZ, exceedsSafe3D]);

  useEffect(() => {
    const refs = sceneRefs.current;
    if (!refs || exceedsSafe3D) return;

    while (refs.voxelGroup.children.length > 0) {
      const child = refs.voxelGroup.children.pop()!;
      if (child instanceof THREE.Mesh || child instanceof THREE.LineSegments) {
        child.geometry.dispose();
        if (Array.isArray(child.material)) {
          child.material.forEach((m) => m.dispose());
        } else {
          child.material.dispose();
        }
      }
    }

    const { sizeX, sizeY, sizeZ, data, palette } = grid;
    const offsetX = -sizeX / 2 + 0.5;
    const offsetZ = -sizeZ / 2 + 0.5;
    const lin = (x: number, y: number, z: number) => x + z * sizeX + y * sizeX * sizeZ;

    const isVoxelVisibleInSlice = (x: number, y: number, z: number): boolean => {
      if (cutMode === 'full_model') return true;
      const coord = sliceAxis === 'y' ? y : sliceAxis === 'z' ? z : x;
      return cutMode === 'up_to_slice' ? coord <= currentSlice : coord === currentSlice;
    };

    const isSolidOpaqueAt = (x: number, y: number, z: number): boolean => {
      if (x < 0 || x >= sizeX || y < 0 || y >= sizeY || z < 0 || z >= sizeZ) return false;
      if (!isVoxelVisibleInSlice(x, y, z)) return false;
      const v = data[lin(x, y, z)];
      if (v === 0) return false;
      const def = BLOCK_MAP.get(palette[v - 1]);
      return Boolean(def && !def.translucent && !def.isCarpet);
    };

    const instancesByPaletteIdx = new Map<number, number[]>();

    for (let y = 0; y < sizeY; y++) {
      for (let z = 0; z < sizeZ; z++) {
        for (let x = 0; x < sizeX; x++) {
          if (!isVoxelVisibleInSlice(x, y, z)) continue;
          const pIdx = data[lin(x, y, z)];
          if (pIdx === 0) continue;

          if (
            isSolidOpaqueAt(x - 1, y, z) &&
            isSolidOpaqueAt(x + 1, y, z) &&
            isSolidOpaqueAt(x, y - 1, z) &&
            isSolidOpaqueAt(x, y + 1, z) &&
            isSolidOpaqueAt(x, y, z - 1) &&
            isSolidOpaqueAt(x, y, z + 1)
          ) {
            continue;
          }

          let arr = instancesByPaletteIdx.get(pIdx);
          if (!arr) {
            arr = [];
            instancesByPaletteIdx.set(pIdx, arr);
          }
          arr.push(x, y, z);
        }
      }
    }

    const atlasTexture = new THREE.CanvasTexture(atlas.canvas);
    atlasTexture.magFilter = THREE.NearestFilter;
    atlasTexture.minFilter = THREE.NearestFilter;
    atlasTexture.colorSpace = THREE.SRGBColorSpace;

    const dummy = new THREE.Object3D();

    for (const [pIdx, coords] of instancesByPaletteIdx.entries()) {
      const blockId = palette[pIdx - 1];
      const def = BLOCK_MAP.get(blockId);
      const count = coords.length / 3;
      if (count === 0) continue;

      const isCarpet = Boolean(def?.isCarpet);
      const geom = isCarpet
        ? new THREE.BoxGeometry(0.98, 0.12, 0.98)
        : new THREE.BoxGeometry(0.99, 0.99, 0.99);

      const uvInfo = atlas.uvByBlockId.get(blockId);
      if (uvInfo) {
        const uvAttr = geom.attributes.uv as THREE.BufferAttribute;
        for (let i = 0; i < uvAttr.count; i += 4) {
          uvAttr.setXY(i, uvInfo.u0, uvInfo.v1);
          uvAttr.setXY(i + 1, uvInfo.u1, uvInfo.v1);
          uvAttr.setXY(i + 2, uvInfo.u0, uvInfo.v0);
          uvAttr.setXY(i + 3, uvInfo.u1, uvInfo.v0);
        }
        uvAttr.needsUpdate = true;
      }

      const dimmed = highlightedBlockId !== null && highlightedBlockId !== blockId;
      const mat = new THREE.MeshLambertMaterial({
        map: atlasTexture,
        transparent: Boolean(def?.translucent || dimmed),
        opacity: dimmed ? 0.18 : def?.translucent ? 0.68 : 1
      });

      const inst = new THREE.InstancedMesh(geom, mat, count);
      for (let i = 0; i < count; i++) {
        const vx = coords[i * 3];
        const vy = coords[i * 3 + 1];
        const vz = coords[i * 3 + 2];
        dummy.position.set(vx + offsetX, isCarpet ? vy - 0.44 : vy, vz + offsetZ);
        dummy.updateMatrix();
        inst.setMatrixAt(i, dummy.matrix);
      }
      inst.instanceMatrix.needsUpdate = true;
      refs.voxelGroup.add(inst);
    }

    // Marco verde que señala exactamente en qué capa del modelo 3D estás parado
    let boxW = sizeX + 0.2;
    let boxH = 1.06;
    let boxD = sizeZ + 0.2;
    let px = 0;
    let py = currentSlice;
    let pz = 0;

    if (sliceAxis === 'z') {
      boxW = sizeX + 0.2;
      boxH = sizeY + 0.2;
      boxD = 1.06;
      py = (sizeY - 1) * 0.5;
      pz = currentSlice + offsetZ;
    } else if (sliceAxis === 'x') {
      boxW = 1.06;
      boxH = sizeY + 0.2;
      boxD = sizeZ + 0.2;
      px = currentSlice + offsetX;
      py = (sizeY - 1) * 0.5;
    }

    const frameGeom = new THREE.EdgesGeometry(new THREE.BoxGeometry(boxW, boxH, boxD));
    const frameMat = new THREE.LineBasicMaterial({ color: 0x34d399 });
    const frame = new THREE.LineSegments(frameGeom, frameMat);
    frame.position.set(px, py, pz);
    refs.voxelGroup.add(frame);
  }, [grid, atlas, sliceAxis, currentSlice, cutMode, highlightedBlockId, exceedsSafe3D, rebuildTick]);

  const resetCamera = () => {
    const refs = sceneRefs.current;
    if (!refs) return;
    const maxDim = Math.max(grid.sizeX, grid.sizeY, grid.sizeZ);
    refs.camera.position.set(maxDim * 1.15, maxDim * 0.95, maxDim * 1.35);
    refs.controls.target.set(0, grid.sizeY * 0.42, 0);
    refs.controls.update();
  };

  if (exceedsSafe3D) {
    return (
      <div className="flex h-full min-h-[340px] flex-col items-center justify-center rounded-xl border border-amber-500/30 bg-slate-900/80 p-6 text-center">
        <AlertTriangle className="mb-3 h-10 w-10 text-amber-400" />
        <h4 className="text-base font-semibold text-amber-200">
          {lang === 'es'
            ? 'Modo Protección de Memoria Activo (>150,000 bloques)'
            : 'Memory Safe Mode Active (>150,000 blocks)'}
        </h4>
        <p className="mt-2 max-w-md text-xs text-slate-300">
          {lang === 'es'
            ? 'Tu obra supera los 150,000 bloques. Usa el Plano 2D Capa por Capa de la izquierda para construir con máxima fluidez.'
            : 'Your build exceeds 150,000 blocks. Use the ultra-fast 2D Layer Blueprint on the left.'}
        </p>
      </div>
    );
  }

  return (
    <div className="flex h-full min-h-[360px] flex-col overflow-hidden rounded-xl border border-slate-800 bg-[#090d16]">
      {/* Barra superior del Visor 3D para alternar entre Modelo 3D Completo y Corte por Capa */}
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-800 bg-slate-900/60 px-3 py-2">
        <div className="flex items-center gap-1.5 text-xs font-medium text-slate-200">
          <Box className="h-4 w-4 text-emerald-400" />
          <span>
            {lang === 'es' ? 'Vista Previa 3D' : '3D Voxel Preview'} ({grid.sizeX}×{grid.sizeY}×{grid.sizeZ})
          </span>
        </div>

        <div className="flex items-center gap-1">
          <button
            type="button"
            onClick={() => onChangeCutMode('full_model')}
            className={`rounded-md px-2 py-1 text-[11px] font-semibold transition ${
              cutMode === 'full_model'
                ? 'bg-emerald-500 text-slate-950'
                : 'bg-slate-800 text-slate-300 hover:bg-slate-700'
            }`}
          >
            {lang === 'es' ? '3D Completo' : 'Full 3D'}
          </button>
          <button
            type="button"
            onClick={() => onChangeCutMode('up_to_slice')}
            className={`inline-flex items-center gap-1 rounded-md px-2 py-1 text-[11px] font-semibold transition ${
              cutMode === 'up_to_slice'
                ? 'bg-sky-400 text-slate-950'
                : 'bg-slate-800 text-slate-300 hover:bg-slate-700'
            }`}
          >
            <Scissors className="h-3 w-3" />
            {lang === 'es' ? `Cortar en Capa ${currentSlice + 1}` : `Slice <= ${currentSlice + 1}`}
          </button>
          <button
            type="button"
            onClick={() => onChangeCutMode('single_slice')}
            className={`rounded-md px-2 py-1 text-[11px] font-semibold transition ${
              cutMode === 'single_slice'
                ? 'bg-purple-400 text-slate-950'
                : 'bg-slate-800 text-slate-300 hover:bg-slate-700'
            }`}
          >
            {lang === 'es' ? '1 Capa' : '1 Layer'}
          </button>
        </div>
      </div>

      <div className="relative flex-1 min-h-[300px] w-full">
        <div ref={containerRef} className="h-full min-h-[300px] w-full" />

        {contextLost && (
          <div className="absolute inset-0 flex items-center justify-center bg-slate-950/90 p-4 text-center text-sm text-emerald-300">
            {lang === 'es'
              ? 'Restaurando lienzo 3D tras volver desde Minecraft...'
              : 'Restoring 3D WebGL context...'}
          </div>
        )}

        <div className="pointer-events-none absolute bottom-2.5 left-2.5 flex items-center gap-1.5 rounded-lg bg-slate-900/85 px-2.5 py-1 text-[11px] text-slate-300 backdrop-blur">
          <Eye className="h-3.5 w-3.5 text-emerald-400" />
          <span>
            {lang === 'es' ? 'Arrastra para girar 360° • Zoom con rueda/pellizco' : 'Drag 360° • Pinch/wheel zoom'}
          </span>
        </div>

        <button
          type="button"
          onClick={resetCamera}
          className="absolute bottom-2.5 right-2.5 inline-flex items-center gap-1 rounded-lg border border-slate-700 bg-slate-900/90 px-2.5 py-1 text-xs font-medium text-slate-200 hover:border-emerald-500/50 hover:text-emerald-300"
        >
          <RotateCcw className="h-3.5 w-3.5" />
          {lang === 'es' ? 'Centrar' : 'Reset'}
        </button>
      </div>
    </div>
  );
};
