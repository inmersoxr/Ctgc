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

## Recorridos de venta

- **Menú de aplicaciones.** Abre **Aplicaciones** en la cabecera de escritorio o en la barra inferior del móvil. Elige una de las siete familias administrativas o entra directamente en **Mi Club**. **Presentación** alterna entre una guía comercial y la exploración libre.
- **Carta por mesa.** En Meseros o Administración gastronómica, abre el enlace de la mesa desde **QR por mesa**. La carta web se abre en una sesión de esa mesa. Esa sesión local no hereda la cuenta del socio. En el escenario local cada pestaña abierta independientemente tiene su propia sesión de mesa. Puedes previsualizar los platos, pedir, solicitar atención, ver el estado de Cocina y Mesa, simular el pago y dejar una reseña. El establecimiento puede cambiar precios, pausar platos y ver las aperturas de la vista y las porciones pedidas.
- **Espacios y eventos.** En **Mi Club → Agenda**, el titular puede reservar para su grupo familiar, invitar a otros socios a golf y reservar una mesa. Cambiar a Juan o Pedro permite responder su propia invitación. La reserva de mesa abre la carta del establecimiento con la mesa asignada. Cocina muestra los pedidos anticipados en la cola programada y permite liberarlos cuando falten 45 minutos o menos. Deportes puede programar una actividad con instructor y cupos. Eventos puede encargar catering y genera las tareas de los departamentos. Compra y recepción habilitan la comanda, Recursos Humanos asigna personal, Contabilidad liquida la provisión y Limpieza inspecciona antes de reabrir el salón.
- **Entidades.** En Seguridad, selecciona una instalación y abre sus cámaras, sensores y registros asociados. La misma ficha se abre desde el gemelo o los listados disponibles. Los vínculos muestran ambas direcciones, por ejemplo cámara a instalación e instalación a cámara.

La vista del plato es una ilustración y la sugerencia se basa en disponibilidad de la carta. La demo simula Mercado Pago y el efectivo. La reseña queda local y el enlace a Google abre la búsqueda del club. Cada pestaña comparte el escenario con las pestañas del mismo origen dentro del mismo navegador. Para demostrar la sincronización entre cocina y mesa, ábrelas en pestañas del mismo navegador.

## Geometría y recursos

- `spatial/CTGC.blend` es la fuente editable. `blender -b --python spatial/build.py` regenera el archivo y `public/media/ctgc.glb`. Los campos `entityId` enlazan la geometría con `src/sites.json` y el escenario.
- `blender -b spatial/CTGC.blend --python spatial/cctv.py` genera imágenes de CCTV ficticio en `/tmp`. Los tres WebM incluidos son secuencias en bucle con ruido simulado, codificadas a partir de esas vistas del modelo. Se limitan a áreas comunes.
- Las fotografías WebP son ilustraciones generadas para la demo. Ubicaciones, cantidades, formas, nombres adicionales, horarios, registros y precios se presentan como referenciales.
- Los patrones de selector y mundo compartido se contrastaron con CONECTA B2 y Worldmodels. La aplicación web ejecuta su escenario de demostración en el navegador. La topología se verificó por separado contra Entity Core. Medical-entity y las fuentes públicas del club siguen pendientes de verificación.

## Alcance de la simulación

Los recorridos verificados operan de extremo a extremo en el navegador. Las áreas administrativas se representan con catálogos, formularios y movimientos simulados. Nómina, facturación, contratos, aforos e integración de cámaras requerirían contratos y controles específicos para producción. El visor tiene geometría simplificada e interiores selectivos. La capa de ocupación proyecta intensidad por zona sobre observaciones simuladas.


## Verificación previa de Entity Core

GitHub Pages sirve la **demo local**. La pantalla de administración recursiva y los perfiles ficticios sirven para presentar el modelo y las operaciones del escenario.

El comando `node scripts/core-preflight.mjs` comprueba, desde un entorno de servidor, el endpoint de estado usado por el cliente de CONECTA y valida el espacio de la credencial. Sus entradas son `CTGC_ENTITY_ORIGIN` (origen HTTPS), `CTGC_ENTITY_SPACE` y `CTGC_ENTITY_TOKEN`. Configura el token mediante un mecanismo seguro de variables de servidor, sin prefijo de Vite. La comprobación es de solo lectura. La integración conectada requiere acceso a los contratos vigentes de Entity Core, un espacio exclusivo de CTGC y autorización de despliegue de Cloudflare para ese proyecto.

Para inspeccionar la topología referencial que se enviaría a Core, ejecuta `node scripts/core-reference-import.mjs` sin argumentos. Incluye organización, instalaciones y recursos espaciales con sus identificadores estables. El modo `--apply` verifica el espacio con las mismas variables, usa lotes con claves de reintento y comprueba la relación Dirección → CTGC después del registro. El importador se comprobó contra la API HTTPS de una instancia local de ENTITY_CORE (revisión `f970745`), con una base nueva y un cliente de prueba exclusivo. Ejecutarlo dos veces conservó 53 entidades, 36 relaciones y 7 lotes. La lectura del grafo devolvió Dirección → CTGC y una configuración de espacio distinta se rechazó antes de escribir. La importación remota se verificó en el espacio `ctgc` del Core en Windows mediante el workflow CTGC Windows Core tunnel.

## Host temporal de Core y pruebas de integración

El instalador de [ops/local-core](ops/local-core/) ejecuta el Core original mediante Python 3.12 y SQLite. El paquete privado que se entrega a la computadora incluye el runtime de la revisión fijada y los hashes de las credenciales. En Windows, `Iniciar-CTGC.cmd` arranca Core y un Cloudflare Quick Tunnel. Python y SQLite guardan el escenario en `%LOCALAPPDATA%\CTGC\EntityCore`, y la URL de un Quick Tunnel puede cambiar al reiniciar el proceso.

| Función | Modo independiente |
| --- | --- |
| Autenticación Bearer, permisos y aislamiento de espacios | Core |
| Persistencia, entidades, relaciones y lectura del grafo | SQLite |
| Entidadizador, observaciones, eventos y capacidades del Núcleo | APIs de Core sobre SQLite |
| Estado de la cola contextual | `/v1/context/status` se consulta en Core. Indica `enabled: false` |
| Consultas y suscripciones NGSI-LD, proyección sobre Scorpio | Requieren Scorpio y su PostgreSQL/PostGIS |

[Test de Core en vivo](tests/run-core-live.py) verifica entidadización y reintentos, aislamiento, observación, invocación simulada, grafo y persistencia en reinicio con Scorpio desactivado. El workflow [CTGC integration](.github/workflows/core-integration.yml) ejecuta ese test en Windows y los circuitos existentes de navegador en Linux. Para el checkout privado, el repositorio CTGC requiere el secreto de Actions `CTGC_CORE_READ_TOKEN` con permiso de lectura de contenido exclusivamente en `drbrownlabs-afk/ENTITY_CORE`. El job de navegador puede ejecutarse independientemente. Las pruebas de navegador usan el escenario local de CTGC. Aún no constituyen una prueba del frontend conectado a un backend remoto.

## Demostración compartida en Cloudflare

El [Worker de CTGC](server/demo-worker.mjs) ejecuta las operaciones del escenario existente. Un Durable Object con SQLite serializa cambios como pedidos y reservas. La misma transacción guarda la operación y su lote de proyección. Los lotes se envían por orden a Entity Core con reintentos e identificadores idempotentes. Se conservan las identidades de las entidades referenciales ya importadas. El navegador indica los lotes pendientes y consulta los cambios compartidos cada 2,5 segundos.

El código de demostración permite recorrer los perfiles del escenario ficticio. El QR de mesa abre la carta en una sesión pública con pedidos propios y permisos acotados a la mesa. Los permisos por acción del escenario se aplican en el Worker. Dirección y los responsables pueden emitir invitaciones de un solo uso para administración, gastronomía, meseros, cocina, caja, deportes, personal, finanzas, limpieza, mantenimiento y seguridad. Los perfiles invitados tienen lecturas y acciones delimitadas por unidad, con revocación en cascada. Una identidad puede alternar entre unidades que le hayan sido concedidas. Las nuevas delegaciones se proyectan a Core sin incluir credenciales. Dirección también puede invitar a socios de demostración a Mi Club, donde operan con su propia agenda y su ámbito familiar. Los demás perfiles siguen disponibles en el selector del presentador. La credencial de Core se guarda como secreto del Worker.

El workflow [CTGC Cloudflare Worker](.github/workflows/cloudflare.yml) prueba el pedido entre dos sesiones independientes y rechaza una doble reserva. El modo `deploy` usa la cuenta de Doctor Brown Labs que aloja CONECTA y publica el Worker independiente `ctgc-demo-api`. Su permiso de despliegue se configura mediante el secreto de Actions `CLOUDFLARE_API_TOKEN` con **Workers Scripts: Edit** en esa cuenta. Los secretos `CTGC_ENTITY_ORIGIN` y `CTGC_ENTITY_TOKEN` ya configurados mantienen el acceso a Core. `CTGC_DEMO_KEY` permite configurar un código de demostración propio. Si se omite, el workflow deriva una clave del token para este uso.

Una ejecución de despliegue verifica la conexión del Worker a Core, registra el origen verificado, publica GitHub Pages y abre la versión publicada en dos sesiones de navegador. Los builds posteriores de Pages recuperan ese origen del último despliegue verificado del Worker. El parámetro `?demo=local` conserva el recorrido local. El Quick Tunnel de Windows debe estar activo durante la demostración. Cuando reinicie con una URL diferente, debe actualizarse el secreto de origen antes de volver a desplegar el Worker.
