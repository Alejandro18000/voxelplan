export const APP_CONFIG = {
  appName: 'CraftLayer',
  brandMark: 'CL',
  appSubtitleEs: 'Planos 3D Capa por Capa para Minecraft',
  appSubtitleEn: '3D Layer-by-Layer Blueprints for Minecraft',
  version: '2.0.0',
  developerName: 'Alejandro Ospina Rocha',
  developerUrl: 'https://alejandroospina.vercel.app/',
  githubRepoUrl: 'https://github.com/Alejandro18000/craftlayer',
  canonicalUrl: 'https://alejandro18000.github.io/craftlayer/',
  supportEmail: 'sergioalejandro1800@gmail.com',
  privacyPolicyUrl: './privacy.html',
  maxSafe3DVoxels: 150_000,
  worldMinY: -64,
  worldMaxY: 320,
  maxWorldHeight: 384,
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
