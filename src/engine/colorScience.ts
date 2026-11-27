import type { LabColor } from '../types/project';

/**
 * Convierte un canal sRGB [0..255] a luminancia lineal [0..1]
 */
function srgbToLinear(channel: number): number {
  const c = Math.max(0, Math.min(255, channel)) / 255;
  return c <= 0.04045 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4);
}

/**
 * Convierte sRGB [0..255] al espacio perceptual CIE L*a*b* (iluminante D65, 2°)
 */
export function rgbToLab(r: number, g: number, b: number): LabColor {
  const lr = srgbToLinear(r);
  const lg = srgbToLinear(g);
  const lb = srgbToLinear(b);

  // Matriz estándar sRGB -> XYZ (D65)
  const x = (lr * 0.4124564 + lg * 0.3575761 + lb * 0.1804375) / 0.95047;
  const y = (lr * 0.2126729 + lg * 0.7151522 + lb * 0.0721750) / 1.00000;
  const z = (lr * 0.0193339 + lg * 0.1191920 + lb * 0.9503041) / 1.08883;

  const eps = 216 / 24389; // 0.008856
  const kappa = 24389 / 27; // 903.3

  const fx = x > eps ? Math.cbrt(x) : (kappa * x + 16) / 116;
  const fy = y > eps ? Math.cbrt(y) : (kappa * y + 16) / 116;
  const fz = z > eps ? Math.cbrt(z) : (kappa * z + 16) / 116;

  return {
    L: 116 * fy - 16,
    a: 500 * (fx - fy),
    b: 200 * (fy - fz)
  };
}

const DEG_TO_RAD = Math.PI / 180;
const RAD_TO_DEG = 180 / Math.PI;
const POW25_7 = 6103515625; // 25^7

/**
 * Métrica perceptual completa CIEDE2000 (Delta E 2000).
 * Superior a distancia RGB y CIELAB euclidiana en degradados grises, azules y tonos piel.
 */
export function ciede2000(lab1: LabColor, lab2: LabColor): number {
  const L1 = lab1.L;
  const a1 = lab1.a;
  const b1 = lab1.b;
  const L2 = lab2.L;
  const a2 = lab2.a;
  const b2 = lab2.b;

  const C1 = Math.hypot(a1, b1);
  const C2 = Math.hypot(a2, b2);
  const meanC = (C1 + C2) * 0.5;
  const meanC7 = Math.pow(meanC, 7);
  const G = 0.5 * (1 - Math.sqrt(meanC7 / (meanC7 + POW25_7)));

  const a1Prime = (1 + G) * a1;
  const a2Prime = (1 + G) * a2;
  const C1Prime = Math.hypot(a1Prime, b1);
  const C2Prime = Math.hypot(a2Prime, b2);

  const h1Prime = C1Prime === 0 ? 0 : ((Math.atan2(b1, a1Prime) * RAD_TO_DEG) + 360) % 360;
  const h2Prime = C2Prime === 0 ? 0 : ((Math.atan2(b2, a2Prime) * RAD_TO_DEG) + 360) % 360;

  const deltaLPrime = L2 - L1;
  const deltaCPrime = C2Prime - C1Prime;

  let deltahPrime = 0;
  if (C1Prime * C2Prime !== 0) {
    const diff = h2Prime - h1Prime;
    if (Math.abs(diff) <= 180) {
      deltahPrime = diff;
    } else if (diff > 180) {
      deltahPrime = diff - 360;
    } else {
      deltahPrime = diff + 360;
    }
  }

  const deltaHPrime = 2 * Math.sqrt(C1Prime * C2Prime) * Math.sin((deltahPrime * 0.5) * DEG_TO_RAD);

  const meanLPrime = (L1 + L2) * 0.5;
  const meanCPrime = (C1Prime + C2Prime) * 0.5;

  let meanhPrime = h1Prime + h2Prime;
  if (C1Prime * C2Prime !== 0) {
    if (Math.abs(h1Prime - h2Prime) <= 180) {
      meanhPrime = (h1Prime + h2Prime) * 0.5;
    } else if (h1Prime + h2Prime < 360) {
      meanhPrime = (h1Prime + h2Prime + 360) * 0.5;
    } else {
      meanhPrime = (h1Prime + h2Prime - 360) * 0.5;
    }
  }

  const T =
    1 -
    0.17 * Math.cos((meanhPrime - 30) * DEG_TO_RAD) +
    0.24 * Math.cos(2 * meanhPrime * DEG_TO_RAD) +
    0.32 * Math.cos((3 * meanhPrime + 6) * DEG_TO_RAD) -
    0.20 * Math.cos((4 * meanhPrime - 63) * DEG_TO_RAD);

  const deltaTheta = 30 * Math.exp(-Math.pow((meanhPrime - 275) / 25, 2));
  const meanCPrime7 = Math.pow(meanCPrime, 7);
  const RC = 2 * Math.sqrt(meanCPrime7 / (meanCPrime7 + POW25_7));

  const meanLMinus50Sq = Math.pow(meanLPrime - 50, 2);
  const SL = 1 + (0.015 * meanLMinus50Sq) / Math.sqrt(20 + meanLMinus50Sq);
  const SC = 1 + 0.045 * meanCPrime;
  const SH = 1 + 0.015 * meanCPrime * T;
  const RT = -Math.sin(2 * deltaTheta * DEG_TO_RAD) * RC;

  const lTerm = deltaLPrime / SL;
  const cTerm = deltaCPrime / SC;
  const hTerm = deltaHPrime / SH;

  return Math.sqrt(lTerm * lTerm + cTerm * cTerm + hTerm * hTerm + RT * cTerm * hTerm);
}

/**
 * Acota valores RGB en [0..255] para evitar saturaciones anómalas durante el dithering
 */
export function clampByte(val: number): number {
  return val < 0 ? 0 : val > 255 ? 255 : Math.round(val);
}

/**
 * Mezcla óptica de cristal tintado delante de un bloque opaco (estilo PixelStacker)
 */
export function blendGlassOverOpaque(
  glassRgb: [number, number, number],
  backRgb: [number, number, number],
  alpha = 0.48
): [number, number, number] {
  const inv = 1 - alpha;
  return [
    clampByte(glassRgb[0] * alpha + backRgb[0] * inv),
    clampByte(glassRgb[1] * alpha + backRgb[1] * inv),
    clampByte(glassRgb[2] * alpha + backRgb[2] * inv)
  ];
}

export function rgbToHex([r, g, b]: [number, number, number]): string {
  return `#${[r, g, b].map((v) => clampByte(v).toString(16).padStart(2, '0')).join('')}`;
}
