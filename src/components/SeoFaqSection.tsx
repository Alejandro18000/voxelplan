import React, { useState } from 'react';
import { ChevronDown, HelpCircle } from 'lucide-react';
import type { Language } from '../types/project';

interface SeoFaqSectionProps {
  lang: Language;
}

const FAQS = [
  {
    qEs: '¿Cómo convertir una foto en una construcción 3D capa por capa para Minecraft?',
    aEs: 'En CraftLayer solo sigues 3 pasos: (1) Sube tu foto 2D o archivo .obj/.glb y recorta el sujeto con el encuadre visual, (2) revisa cómo quedará terminada en la Vista Final 3D con Día/Noche y decorado sugerido, y (3) sigue el plano 2D milimetrado capa por capa con coordenadas exactas (X, Y, Z) y conteo de stacks y cajas de Shulker.',
    qEn: 'How do I convert a photo into a layer-by-layer 3D Minecraft blueprint?',
    aEn: 'CraftLayer guides you in 3 steps: (1) Upload a 2D photo or .obj/.glb mesh and crop your subject, (2) inspect the finished 3D result with Day/Night lighting and 1-click decorations, and (3) build layer by layer using the measured 2D grid, exact (X, Y, Z) coordinates, and stack/Shulker shopping list.'
  },
  {
    qEs: '¿Funciona en Minecraft Bedrock (Android, Consolas, Switch, Xbox, PlayStation) sin mods?',
    aEs: 'Sí. Al funcionar como una segunda pantalla interactiva 100% offline con cuadrícula numerada, capa fantasma inferior (Y-1) y regla de distancias A→B, no necesitas instalar Litematica ni WorldEdit. Además puedes exportar paquetes .mcpack de 1 toque para Bedrock sin permisos peligrosos ni depuración inalámbrica.',
    qEn: 'Does it work on Minecraft Bedrock (Android, Console, Switch, Xbox, PS) without mods?',
    aEn: 'Yes. CraftLayer works as a clean offline second-screen blueprint with numbered rulers, Y-1 ghost layer, and an A-to-B distance ruler—no Litematica required. You can also export 1-tap .mcpack files without intrusive storage permissions.'
  },
  {
    qEs: '¿Qué versiones de Minecraft soporta y qué pasa con bloques nuevos o retirados?',
    aEs: 'Soporta desde Minecraft 1.12.2, 1.16.5, 1.17.1, 1.18.2, 1.19.4, 1.20.4 y 1.21.4 hasta los Game Drops 26.1, 26.2, 26.3 y 26.4. Al cambiar de versión, CraftLayer ajusta automáticamente el límite real de altura (256 bloques en 1.12–1.17 y 384 bloques en 1.18–26.4) y reemplaza cualquier bloque inexistente por su equivalente cromático más fiel.',
    qEn: 'Which Minecraft versions are supported?',
    aEn: 'CraftLayer supports 1.12.2 through 26.4, automatically enforcing 256Y vs 384Y height limits and adapting unavailable blocks to the closest valid perceptual match when switching versions.'
  },
  {
    qEs: '¿Qué formatos de exportación incluye para Java y Bedrock?',
    aEs: 'Exporta de forma universal a .mcpack (Bedrock 1 toque), .mcstructure (Bedrock / Structura), .litematic (Litematica Java), .schem (WorldEdit / Sponge), .nbt con claves duales compatibles a la vez con 1.21 y 26.3+, y hojas de plano imprimibles en PNG.',
    qEn: 'Which export formats are included for Java and Bedrock?',
    aEn: 'Universal export to .mcpack (1-tap Bedrock), .mcstructure, .litematic (Litematica), .schem (WorldEdit), dual-key .nbt (1.21 + 26.3+), and printable PNG blueprint sheets.'
  }
];

export const SeoFaqSection: React.FC<SeoFaqSectionProps> = ({ lang }) => {
  const [openIdx, setOpenIdx] = useState<number | null>(null);

  return (
    <section
      aria-label={lang === 'es' ? 'Preguntas frecuentes sobre CraftLayer' : 'CraftLayer FAQ'}
      className="mx-auto mt-10 w-full max-w-[1560px] px-4"
    >
      <div className="liquid-glass rounded-[24px] p-5 sm:p-6">
        <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <HelpCircle className="h-5 w-5 text-[var(--accent)]" />
            <h2 className="font-editorial text-2xl text-[var(--text-primary)]">
              {lang === 'es'
                ? 'Preguntas Frecuentes — Planos 3D y Guías para Minecraft'
                : 'Frequently Asked Questions — 3D Minecraft Blueprints'}
            </h2>
          </div>
          <span className="font-mono-tech text-[11px] text-[var(--text-muted)]">
            Java &amp; Bedrock • 1.12.2 – 26.4
          </span>
        </div>

        <div className="grid grid-cols-1 gap-2.5 md:grid-cols-2">
          {FAQS.map((item, idx) => {
            const isOpen = openIdx === idx;
            return (
              <div
                key={idx}
                className="glass-sub overflow-hidden rounded-2xl transition"
              >
                <button
                  type="button"
                  onClick={() => setOpenIdx(isOpen ? null : idx)}
                  className="flex w-full items-center justify-between gap-3 px-4 py-3 text-left text-xs font-bold text-[var(--text-primary)] sm:text-sm"
                >
                  <span>{lang === 'es' ? item.qEs : item.qEn}</span>
                  <ChevronDown
                    className={`h-4 w-4 shrink-0 text-[var(--text-muted)] transition-transform ${
                      isOpen ? 'rotate-180' : ''
                    }`}
                  />
                </button>
                {isOpen && (
                  <div className="border-t border-[var(--hairline)] px-4 py-3 text-xs leading-relaxed text-[var(--text-secondary)]">
                    {lang === 'es' ? item.aEs : item.aEn}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      </div>
    </section>
  );
};
