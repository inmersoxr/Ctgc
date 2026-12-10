# Entity Intelligent Club · CTGC

Demostración de administración y operación del Cuenca Tenis & Golf Club sobre un Modelo del Mundo compartido. Datos ficticios y geometría referencial. El escenario y el reloj de interfaz se presentan en español con horarios de Ecuador.

## Arranque

Requiere Node.js 24 y Chromium para la comprobación en navegador.

```sh
npm ci
npm run dev -- --host 0.0.0.0 --port 3000
npm test
node tests/browser.mjs
npm run build
```

`dist/` contiene el build estático para alojar. Para una comprobación local del build usar `npm run preview`. El servidor de navegador puede seleccionarse con `CTGC_URL` y Chromium con `CHROMIUM`. La persistencia usa IndexedDB y se sincroniza entre pestañas del mismo origen con BroadcastChannel. El menú de ayuda permite restaurar el escenario. Cada navegador mantiene un escenario independiente.

## GitHub Pages

El workflow [Deploy CTGC to GitHub Pages](.github/workflows/pages.yml) instala las dependencias, ejecuta las pruebas y publica el build estático al actualizar `main`. El repositorio utiliza GitHub Actions como fuente de Pages.

## Presentación

El Club Operations Center permite seleccionar instalaciones, examinar sus fichas, abrir las capas y localizar las cámaras. El selector superior abre las 16 perspectivas. La presentación guiada propone un recorrido con reservas, un bloqueo y reapertura, pedidos, cocina, caja y una observación de cámara. Los permisos son simulados en el ejecutor de comandos. El build funciona con datos locales y sin servicios de identidad, facturación, pagos, videovigilancia o IA.

## Geometría y recursos

- `spatial/CTGC.blend` es la fuente editable. `blender -b --python spatial/build.py` regenera el archivo y `public/media/ctgc.glb`. Los campos `entityId` enlazan la geometría con `src/sites.json` y el escenario.
- `blender -b spatial/CTGC.blend --python spatial/cctv.py` genera imágenes de CCTV ficticio en `/tmp`. Los tres WebM incluidos son secuencias en bucle con ruido simulado, codificadas a partir de esas vistas del modelo. Se limitan a áreas comunes.
- Las fotografías WebP son ilustraciones generadas para la demo. Ubicaciones, cantidades, formas, nombres adicionales, horarios, registros y precios se presentan como referenciales.
- Los patrones de selector y mundo compartido se contrastaron con CONECTA B2 y Worldmodels. Entity Core, Medical-entity y las fuentes públicas del club quedaron pendientes de verificación directa en el entorno. El modelo es un simulador propio compatible a nivel conceptual.

## Alcance de la simulación

Los recorridos verificados operan de extremo a extremo en el navegador. Las áreas administrativas se representan con catálogos, formularios y movimientos simulados. Nómina, facturación, contratos, aforos e integración de cámaras requerirían contratos y controles específicos para producción. El visor tiene geometría simplificada e interiores selectivos. La capa de ocupación proyecta intensidad por zona sobre observaciones simuladas.
