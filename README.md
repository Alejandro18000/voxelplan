# VoxelPlan — Planos y Guías Capa por Capa para Minecraft (Web PWA + Android API 36)

> **Aviso Legal Oficial (Mojang / Microsoft):**  
> *NO ES UN PRODUCTO OFICIAL DE MINECRAFT. NO ESTÁ APROBADO POR NI ASOCIADO CON MOJANG O MICROSOFT.*  
> *NOT AN OFFICIAL MINECRAFT PRODUCT. NOT APPROVED BY OR ASSOCIATED WITH MOJANG OR MICROSOFT.*

---

## ¿Qué incluye este proyecto?

Una **única base de código** (`Vite + React + TypeScript + Three.js + Web Worker + Capacitor`) lista para:
1. **Publicarse gratis como Web / PWA en tu GitHub Pages** (y conectarse en 1 clic a **Cloudflare Pages** cuando actives monetización comercial).
2. **Compilarse como App Nativa Android para Google Play** apuntando a **Android 16 (API 36)**, funcionando **100% sin conexión** gracias a `IndexedDB` y su atlas propio de texturas estilizadas CC0 libres de copyright.

### Funciones diferenciales integradas
- **Motor Perceptual CIEDE2000 ($\Delta E_{00}$) en Web Worker (Cero ANR):** Caras superiores e inferiores separadas, *dithering* Floyd-Steinberg y Atkinson con *clamping* anti-saturación, recorte de fondo y soporte de transparencia PNG real.
- **4 Modos de Construcción:** Mural Vertical 2D, Suelo / Map Art oficial ($128 \times 128$), Escultura Volumétrica 2.5D local (costo de servidor \$0) e Importador 3D Real (`.obj` / `.glb`) + cliente Fase 2 listo para `fal-ai/trellis` (\$0.02/modelo).
- **Modo «Construye con lo que tengo»:** Perfiles de progresión Survival, sugerencias automáticas de sustitución con porcentaje de cambio de tono, balanceo de recursos similares, *Reskin* rápido en 1 toque, modificador *Anti-Spawn* con alfombras y modo Doble Capa con Cristal Tintado.
- **Visor Dual Estilo LEGO para Segunda Pantalla:** Cuadrícula 2D `<canvas>` sincronizada con Visor 3D optimizado (`DPR <= 1.5`, recuperación automática `webglcontextlost`, respaldo >150,000 bloques), capa fantasma inferior ($Y-1$ al 30%), contador automático de tramos continuos, resaltador de material en mano, coordenadas reales del mundo ($X, Y, Z$) y botón `Keep Awake` (WakeLock).
- **Compatibilidad Minecraft 2026 (`1.20` – `26.4`):** Rango de altura de **384 bloques (`-64` a `320`)** y exportador `.nbt` con **claves duales (`1.21` + `26.3`)**, además de `.mcpack` de 1 toque para Bedrock (sin permisos invasivos ni depuración inalámbrica), `.mcstructure`, `.litematic`, `.schem` y hoja PNG.

---

## 1. Personalizar tu Nombre y Correo Antes de Publicar

Abre `src/config/appConfig.ts` y `public/privacy.html` para colocar tu nombre de desarrollador y correo real de soporte:
- `developerName`: Tu nombre o estudio.
- `supportEmail`: Tu correo real de atención al usuario (exigido por Mojang y Google Play).

---

## 2. Publicar la Web en tu GitHub Pages (Fase 1 — MVP Abierto)

Ya está configurado `.github/workflows/deploy.yml` y rutas relativas (`base: './'`) en `vite.config.ts`:

```powershell
git add .
git commit -m "feat: lanzamiento inicial VoxelPlan PWA + Android API 36"
git branch -M main
git remote add origin https://github.com/TU_USUARIO/voxelplan.git
git push -u origin main
```

Luego en tu repositorio de GitHub:
1. Ve a **Settings $\rightarrow$ Pages**.
2. En **Source**, selecciona **GitHub Actions**.
3. En menos de 2 minutos tu web quedará en vivo en `https://TU_USUARIO.github.io/voxelplan/` (y tu Política de Privacidad para Google Play estará en `https://TU_USUARIO.github.io/voxelplan/privacy.html`).

> **Nota comercial importante (Fase 2):** Cuando actives compras o paquetes de créditos, conecta ese mismo repositorio de GitHub a **Cloudflare Pages** (plan gratuito con ancho de banda ilimitado y uso comercial permitido, ya que GitHub Pages prohíbe operar SaaS comerciales).

---

## 3. Compilar y Firmar la App Android para Google Play (API 36)

### Generar APK de prueba inmediata
```powershell
npm run android:debug
```
El APK quedará en: `android/app/build/outputs/apk/debug/app-debug.apk`.

### Generar tu Llave de Firma y el Paquete `.aab` de Producción
1. Crea tu keystore oficial (hazlo una sola vez y guarda respaldo seguro del archivo `.jks`):
   ```powershell
   powershell -ExecutionPolicy Bypass -File .\scripts\generate-keystore.ps1
   ```
2. Genera el Android App Bundle firmado (`.aab`) apuntando a **Android 16 (API 36)**:
   ```powershell
   npm run android:bundle
   ```
   El archivo listo para subir a Google Play Console estará en:  
   `android/app/build/outputs/bundle/release/app-release.aab`

---

## 4. Lista de Verificación para Aprobar en Google Play Console

1. **Título en ficha de tienda:** `VoxelPlan: Planos para Minecraft` *(«Minecraft» siempre al final como descriptor secundario, nunca al inicio).*
2. **Descripción:** Incluye al final el aviso: *"NO ES UN PRODUCTO OFICIAL DE MINECRAFT. NO ESTÁ APROBADO POR NI ASOCIADO CON MOJANG O MICROSOFT."*
3. **Audiencia objetivo:** Marca **13+** (13–15, 16–17, 18+) para mantener la app fuera de las restricciones bloqueantes del programa *Designed for Families* (<13).
4. **Prueba cerrada obligatoria:** Sube el `.aab` a la pista **Closed Testing** con **18–20 evaluadores reales** en teléfonos Android físicos durante **14 días continuos** antes de pulsar «Solicitar acceso a producción».
5. **Privacidad de tu dirección residencial (Regla 1 de marzo de 2027):** Si operas como persona natural al activar pagos, desmarca inicialmente los países del Espacio Económico Europeo (EEE) y Reino Unido en la pestaña *Países/regiones* para vender en EE.UU., Canadá, LATAM y resto del mundo sin exponer tu dirección de casa.

---

## 5. Activar Fase 2 (Foto Única a Escultura 3D con `fal-ai/trellis`)

El código del backend ligero ya está listo en `cloudflare-worker/ai-proxy.ts`:
```powershell
cd cloudflare-worker
npx wrangler secret put FAL_KEY
npx wrangler deploy
```
Copia la URL de tu Worker en la variable de entorno `VITE_AI_WORKER_URL` en Cloudflare Pages y recompila la app Android con `npm run android:bundle`.
