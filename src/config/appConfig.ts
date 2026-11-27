export const APP_CONFIG = {
  appName: 'VoxelPlan',
  appSubtitleEs: 'Planos y Guías por Capas para Minecraft',
  appSubtitleEn: 'Layer-by-Layer Blueprints & Guides for Minecraft',
  version: '1.0.0',
  developerName: 'VoxelPlan Studio',
  supportEmail: 'soporte@voxelplan.app',
  privacyPolicyUrl: './privacy.html',
  // Límite seguro para conmutar automáticamente a Canvas 2D en móviles y evitar cierres WebGL
  maxSafe3DVoxels: 150_000,
  // Rango oficial de altura de mundo Minecraft moderno (-64 a 320 = 384 bloques)
  worldMinY: -64,
  worldMaxY: 320,
  maxWorldHeight: 384,
  // Fase 2: Endpoint opcional de Cloudflare Worker para fal-ai/trellis ($0.02/gen) y Tripo3D HD ($0.30/gen)
  aiWorkerEndpoint: import.meta.env.VITE_AI_WORKER_URL || '',
  pricing: {
    proLifetimeUsd: 4.49,
    creditPacks: [
      { id: 'pack_mini', nameEs: 'Pack Mini', nameEn: 'Mini Pack', credits: 30, priceUsd: 2.99, stdModels: 30, hdModels: 3 },
      { id: 'pack_builder', nameEs: 'Pack Constructor', nameEn: 'Builder Pack', credits: 70, priceUsd: 5.99, stdModels: 70, hdModels: 7 },
      { id: 'pack_studio', nameEs: 'Pack Estudio', nameEn: 'Studio Pack', credits: 150, priceUsd: 11.99, stdModels: 150, hdModels: 15 }
    ]
  },
  mojangDisclaimerEs:
    'NO ES UN PRODUCTO OFICIAL DE MINECRAFT. NO ESTÁ APROBADO POR NI ASOCIADO CON MOJANG O MICROSOFT.',
  mojangDisclaimerEn:
    'NOT AN OFFICIAL MINECRAFT PRODUCT. NOT APPROVED BY OR ASSOCIATED WITH MOJANG OR MICROSOFT.'
} as const;
