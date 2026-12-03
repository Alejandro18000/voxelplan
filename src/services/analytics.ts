/**
 * Capa de analítica limpia (SEM / CRO / GA4 / Google Tag Manager DataLayer).
 * No envía datos a terceros mientras no conectes un contenedor GTM/GA4 en index.html,
 * pero deja instrumentado el embudo completo de conversión para campañas de pago.
 */

declare global {
  interface Window {
    dataLayer?: Array<Record<string, unknown>>;
  }
}

export type CraftLayerEvent =
  | 'scan_image_uploaded'
  | 'ai_depth_enhanced'
  | 'preview_approved'
  | 'decoration_toggled'
  | 'layer_completed'
  | 'blueprint_exported'
  | 'pro_modal_viewed'
  | 'version_changed'
  | 'theme_toggled';

export function trackEvent(event: CraftLayerEvent, params: Record<string, unknown> = {}): void {
  try {
    window.dataLayer = window.dataLayer || [];
    window.dataLayer.push({
      event,
      app_name: 'CraftLayer',
      timestamp: Date.now(),
      ...params
    });
  } catch {
    // Silencioso en entornos restringidos
  }
}
