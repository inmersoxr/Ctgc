# CTGC — traspaso de agente

Fecha de corte 11 de diciembre de 2026, America/Guayaquil.

## Estado al entregar

El usuario solicita este traspaso para continuar con otro agente. El producto es una demo comercial funcional de administración integral del Cuenca Tenis & Golf Club, con datos ficticios y geometría referencial.

La versión funcional publicada corresponde al commit `0ea9d5f33d7d14fbd1fe4a75d22b1d9aab7e53dc`. La publicación del Worker, Pages y las comprobaciones públicas finalizaron correctamente en la ejecución 48861942113. El repositorio contiene el transporte saliente nuevo y el instalador privado correspondiente.

**La conexión del equipo Windows del usuario con el transporte nuevo sigue sin certificarse.** El usuario informó que Windows bloquea la apertura del último instalador. Confirmó mediante una pregunta que aparece un aviso de Windows. La pregunta siguiente sobre el texto exacto quedó pendiente cuando pidió este handoff. No se confirmó si corresponde a SmartScreen, control de aplicaciones, incompatibilidad o editor desconocido.

Antes del transporte saliente, el usuario sí consiguió iniciar el ejecutable anterior y compartió una salida con Core local en loopback. Aquella versión falló al establecer el túnel. Ese episodio demuestra arranque local de una versión anterior, no ejecución satisfactoria del instalador saliente actual.

La infraestructura publicada y la ejecución del Core en el PC son verificaciones distintas. La demo puede operar con su Worker y SQLite mientras Core está desconectado. La entidadización remota, las consultas de Core y Núcleo en el equipo Windows requieren continuar la certificación.

- Demo pública en https://inmersoxr.github.io/Ctgc/
- Worker exclusivo en https://ctgc-demo-api.drbrownlabs.workers.dev
- Repositorio en https://github.com/inmersoxr/Ctgc
- Publicación verificada en https://github.com/inmersoxr/Ctgc/actions/runs/48861942113

## Instrucciones vigentes del usuario

1. Trabajar autónomamente, implementar, probar y corregir. Evitar trasladarle diagnósticos rutinarios o configuraciones individuales.
2. Mantener todo el alcance original, las ampliaciones de Menú 4D y la especificación integral de siete familias. La integración de Core es infraestructura y no concluye el producto.
3. Conservar al menos las 16 aplicaciones existentes y Mi Club como experiencia independiente.
4. CTGC dispone de Worker, almacenamiento, configuración y credenciales propios. CONECTA debe conservar su funcionamiento. Los repositorios de referencia se han consultado sin modificar su operación.
5. Conservar el Entity Core original y reutilizar sus mecanismos de Entidadizador, autenticación, entidades, relaciones y Núcleo.
6. Mantener Python y SQLite en Windows. La arquitectura acordada excluye Docker, WSL2, Ubuntu, Scorpio y PostgreSQL. Las pruebas aisladas de Core han funcionado sin Scorpio y PostGIS.
7. Entregar un único ejecutable Windows autocontenido, descargable y abrible con doble clic. Incluir Core privado y dependencias. Evitar comandos manuales y otro agente local.
8. **Última decisión de comunicación**. Abandonar Quick Tunnel. Windows establece HTTPS saliente autenticado hacia el Worker fijo. Recupera operaciones, ejecuta Core, confirma resultados y atiende consultas autorizadas. Reutilizar credenciales sin pedir nuevos secretos ni configuraciones.
9. Proteger credenciales y material privado. El repositorio CTGC es público.
10. El usuario pidió ahora guardar este documento en la raíz como `handoff.md`. Continuar desde los avances existentes.

## Fuentes de requisitos

Leer las fuentes antes de dar el alcance por completo. Algunas referencias del documento de aceptación todavía describen la etapa antigua de túneles.

- Especificación integral local en `/workspace/attachments/c3f617d0-6d77-4acc-a201-3d2d51a5dc5b/CTGC_Codex_Integracion_Entity_7_Familias.md`.
- Requisitos originales locales en `/workspace/attachments/5d24acea-e0dc-44c2-bfb4-d927d95658d4/CTGC_Codex.md`.
- El usuario también aportó un texto inicial y amplió verbalmente Menú 4D. Se sintetizan sus circuitos en este documento.
- Continuidad del repositorio en `docs/operational-acceptance.md`.
- Referencia técnica privada en `drbrownlabs-afk/ENTITY_CORE`, commit fijado `f97074598527776fc0ead31255971a29a8f1a193`. Revisar ENTITY.md, README.md, docs/INTEGRACION.md, contrato OpenAPI y servicios/pruebas relevantes.
- CONECTA V.2 y Doctor Brown Labs Entity se utilizaron como referencias de organización, contexto de entidades y mecanismos existentes. Preservar su independencia.

Las rutas de workspace pertenecen al entorno de esta conversación. Si el agente cambia de entorno, recuperar primero los recursos existentes y la revisión de GitHub. Los secretos y binarios privados no se pueden recuperar del repositorio público.

## Siete familias y experiencia

| Familia | Alcance requerido |
| --- | --- |
| Administración | Gerencia, organización recursiva, planificación y reportes |
| Socios y servicios | Membresías, reservas, deportes, eventos, invitaciones y academias |
| Personal | Empleados, turnos, asistencia, asignaciones, nómina y entrenadores |
| Gastronomía | Restaurantes, menús, meseros, Chef/KDS, Caja/POS e inventarios |
| Finanzas y abastecimiento | Contabilidad, facturación simulada, compras, proveedores, tesorería, bodegas, presupuestos y rentabilidad |
| Operaciones e infraestructura | Centro de operaciones, limpieza, mantenimiento, jardinería, riego, activos, establos e inspecciones |
| Spatial Intelligence | Gemelo digital, videovigilancia, seguridad, sensores, ocupación e incidencias |

Las familias organizan las capacidades. Los permisos se calculan por identidad, rol y unidad. Mi Club permanece independiente del menú administrativo.

La navegación debe permitir institución, departamento, unidad, recurso y participante, conservando contexto. Cada responsable dispone de capacidades pertinentes a su unidad. Los roles especializados mantienen herramientas propias. La navegación por una relación no concede autorización.

Desktop requiere navegación lateral por aplicación. Móvil requiere navegación inferior específica, táctil y contextual. Cocina y POS deben ser operables en tablet. El selector utiliza cuadrículas compactas de siete familias y sus aplicaciones, con regreso claro. Evitar carruseles o una lista interminable.

Los 16 roles definidos actualmente en `src/world.mjs` son ops, member, manager, membership, finance, hr, food, waiter, kitchen, pos, purchase, sports, events, cleaning, maintenance y security.

## Arquitectura publicada

El frontend es React/Vite. El dominio de demostración aplica comandos mediante `src/world.mjs`. La API del Worker valida sesiones, identidad, rol y ámbito antes de aplicar una operación. Durable Objects con SQLite conservan el estado y la cola. La entidadización se ejecuta en el Core original.

| Componente | Ubicación principal |
| --- | --- |
| Reglas y comandos de negocio | `src/world.mjs` |
| UI de aplicaciones y recorridos | `src/app.jsx`, `src/AppMenu.jsx`, `src/applications.mjs` |
| Organización y pertenencia de instalaciones | `src/organization.mjs` |
| Fichas y relaciones | `src/EntityDetails.jsx`, `src/entityGraph.mjs` |
| Carta y fotografías | `src/restaurant-catalog.mjs`, `public/media/` |
| Gemelo | `src/Twin.jsx`, `public/media/ctgc.glb`, `spatial/CTGC.blend` |
| Cliente web del estado compartido | `src/shared-demo.mjs` |
| Worker y Durable Object | `server/demo-worker.mjs` |
| Autorización de participantes | `server/participant-access.mjs`, `server/member-access.mjs` |
| QR y sesiones de mesa | `server/table-access.mjs` |
| Transporte al contrato original de Core | `server/entity-core.mjs` |
| Proyecciones y cola | `server/demo-projection.mjs`, `server/queue-projection.mjs` |
| Topología inicial | `server/core-scenario.mjs`, `server/core-types.mjs` |
| Autenticación del conector saliente | `server/core-bridge.mjs` |
| Instalador y conector Python | `ops/local-core/install.py` |
| Construcción del EXE | `ops/local-core/launcher/build.py`, `main.go` |
| Núcleo y observación de comprobación | `server/nucleo-check.mjs`, `scripts/core-nucleo-check.mjs` |

Los objetos de dominio compartido y práctica usan los nombres `ctgc-demo` y `ctgc-practice`. La práctica tiene generación propia y un reset con control de revisión. Sus proyecciones se aíslan por namespace. No restaurar la demo compartida para preparar pruebas.

El objeto intermediario saliente usa `ctgc-core-outbound` dentro del binding exclusivo de CTGC. La configuración está en `wrangler.jsonc`. Mantener nombres y migraciones existentes.

### Transporte saliente actual

1. El instalador inicia Core original en loopback con Python oficial y SQLite persistente.
2. Conserva un token local específico del inicio y configura su hash mediante los mecanismos existentes de Core.
3. El conector verifica localmente autenticación, espacio ctgc y disponibilidad.
4. Envía POST a `/api/demo/core/bridge` en el Worker fijo, con resultados pendientes.
5. El Worker entrega hasta diez trabajos arrendados durante 30 segundos.
6. Python ejecuta únicamente la entidadización y las lecturas de entidades/grafos autorizadas en su Core loopback.
7. Devuelve status y cuerpo. Conserva resultados pendientes de acuse si falla la conexión.
8. El Worker conserva el primer acuse, y la cola de dominio elimina su lote al confirmar una entidadización válida.

La clave de transporte se deriva con HMAC de la credencial existente. La derivación usa el contexto `ctgc-core-pair/v1` y después `ctgc-core-outbound/v1`. El instalador privado incluye el material derivado. El token principal queda fuera del cliente y del repositorio. El acceso local se deriva por inicio y se guarda como hash en la configuración de Core.

`coreRemote()` utiliza el contrato de `coreClient` mediante el intermediario. Una lectura de contexto se considera disponible si hay heartbeat reciente, con umbral de 45 segundos. Las consultas de entidades y grafos generan trabajos y esperan hasta siete segundos. Los resultados confirmados se retienen durante un día. Los request_id de entidadización permiten recuperar respuestas sin duplicar el trabajo de Core.

Revisar los límites operativos durante pruebas de carga, especialmente lease frente a duración de lotes, consultas que superen siete segundos, reintentos, cola extensa y recuperación después de un apagado. La ejecución del Core real aislado pasó con este diseño.

El transporte actual permite POST /v1/entityization y GET de entidades/grafos. **Todavía no transporta las rutas de registro/invocación de Núcleo.** Núcleo sigue incluido en el Core original y tiene pruebas aisladas existentes. Completar su verificación remota con una extensión autorizada y acotada del canal, conservando privilegios mínimos.

### Transporte anterior

Quick Tunnel y la vinculación de direcciones trycloudflare son antecedentes. `server/core-pairing.mjs` fue eliminado al migrar. El instalador saliente prescinde de cloudflared. Algunos workflows manuales y notas antiguas aún contienen referencias a túneles o CTGC_ENTITY_ORIGIN. No retomarlos como dependencia del despliegue.

## Implementado y comprobado

### Socio, familia y gastronomía

- Identidades independientes de socios y una familia con titular y familiar.
- Reserva deportiva para la hija, inscripción en actividad y registro de asistencia por entrenador.
- Tee times con cupo de grupo, invitaciones a Juan y Pedro y respuestas desde sus propias sesiones.
- Almuerzo asociado al grupo de golf aceptado, visible en las agendas correspondientes.
- Cena con familiares seleccionados y agenda coherente.
- Reservas de mesa por local, horario y aforo. Cambio/cancelación y pedidos anticipados vinculados.
- Los cambios de hora conservan el pedido programado. Cocina tiene liberación por proximidad al servicio.
- QR público de mesa con sesión propia, sin acceso de administración ni herencia automática de la cuenta m1.
- Carta por establecimiento con categorías, fotos referenciales, ingredientes, precios, personalización, carrito y disponibilidad por receta.
- Carta visual, recomendaciones por preferencias y previsualización sobre cámara o ilustración de mesa.
- Cocina por estación y estado, activación de sonido, aviso de listo y entrega por Meseros.
- Llamada y solicitudes de atención, cuenta, POS, pago simulado, cuenta dividida y recibo.
- Descuento de insumos, movimientos contables y cobros con protección contra duplicación.
- Reseñas por pedido liquidado y enlace a búsqueda de Google. El enlace actual no demuestra integración con una ficha oficial de reseñas de Google.
- Mantener como simulados Mercado Pago, tarjetas, efectivo registrado y liquidaciones. Las reglas oficiales del club no están verificadas.

### Administración, identidad y personal

- Organización recursiva y delegación por unidad.
- Invitación de un solo uso, aceptación, sesiones individuales y revocación en cascada.
- Una persona puede cambiar entre ámbitos concedidos y conservar los demás al revocar uno.
- Proyección de participante, unidad, rol y cadena de delegación hacia Core.
- Aislamiento de dos restaurantes y de Tenis, con pruebas positivas y negativas.
- Las 24 instalaciones referenciales están vinculadas a unidades. La topología actual contiene 53 entidades y 52 relaciones.
- Alta de empleados con cargo y unidad, programación de turnos, asistencia por turno y nómina simulada.
- Rechazo de doble entrada concurrente y de acciones de RR. HH. fuera del ámbito.
- Planificación institucional derivada de reservas, clases, turnos, eventos, preparación gastronómica y tareas.
- Auditoría con búsqueda, perfil, fecha, participante responsable y apertura de ficha.

### Economía, abastecimiento y eventos

- Solicitud de matrimonio, cotización, aceptación del socio y contratación simulada.
- Salón, reserva, presupuesto, contrato, catering y tareas departamentales vinculadas.
- Compras, aprobación separada, proveedor, recepción parcial y protección contra doble recepción.
- Inventario por ubicación y traslado con movimientos de salida/entrada.
- El catering calcula el faltante en la ubicación que usará Cocina.
- Bodega puede recibir el pedido autorizado y otra unidad recibe denegación.
- Catering ejecutado en cocina y entregado por Meseros.
- Asignación de personal, montaje, lista de invitados y validación de entrada/salida por Seguridad.
- Cobros, egresos, comparación de presupuesto con costos registrados y cierre condicionado a tareas.
- Recuperación e inspección del salón.
- Resultados por unidad calculados desde registros, con ventas y consumos contabilizados una vez.
- Egreso de reparación asociado a tarea e instalación. Contabilidad ve una referencia acotada y Mantenimiento ve el importe acumulado.

### Operación física y Spatial Intelligence

- Gemelo GLB/Three.js con fuente Blender, navegación, selección, ficha e interiores referenciales.
- Capas de instalaciones, reservas, ocupación, cámaras, sensores, activos e incidencias.
- CCTV simulado, mosaico, video referencial y navegación desde instalación a entidades.
- Observación simulada con fuente, fecha y confianza.
- Distinción visible de ocupación estimada y confirmada. Mapa de calor alimentado por lecturas confirmadas.
- Verificación, tarea, bloqueo, reserva afectada, aviso, intervención, inspección y recuperación.
- Alternativas para reservas afectadas de tenis o espacios comunes con equivalentes configurados. Se vuelven a validar al confirmar.
- Una familia puede mover su reserva a cubierta manteniendo participante e identidad. Se rechaza una opción ya ocupada o desactualizada.
- Registros de cuidado de activos para riego, jardinería, piscina e hípica.
- Las fichas consultan el estado de Core para distinguir ubicación vigente y anterior tras mover una reserva.

## Brechas y trabajo pendiente

El estado anterior demuestra circuitos concretos. La aceptación integral de todos los módulos del documento original sigue abierta.

| Prioridad | Trabajo concreto |
| --- | --- |
| P0 | Identificar el aviso exacto que impide abrir Entity-Core-CTGC-Saliente.exe en Windows. Conservar la solución de runtime que ya permitió iniciar Core. Validar el EXE en un entorno Windows real antes de volver a presentarlo como resuelto. |
| P0 | Arrancar el conector saliente en el PC y verificar heartbeat desde el Worker, vaciado de outbox, lectura de entidades y grafo reales y permanencia de SQLite tras reiniciar. |
| P0 | Certificar las cuatro jornadas completas en la publicación actual con dos identidades y contextos de navegador independientes. Las pruebas conectadas más exhaustivas usan Worker aislado. |
| P1 | Llevar la verificación de observación y capacidad de Núcleo al Core Windows a través del canal saliente con permisos específicos. El allowlist actual no incluye sus rutas. |
| P1 | Auditar exhaustivamente cada módulo requerido en las siete familias. Documentos, contratos, reportes y otros módulos tienen implementaciones de demo con profundidad desigual. |
| P1 | Revisar prestación y cargos configurables de clases/deportes, cuotas, servicios incluidos y consumos adicionales en todas las modalidades requeridas. |
| P1 | Revisar anticipos, liquidación final del evento y atribución completa de costos de personal, servicios, compras e intervenciones por unidad/evento. |
| P1 | Completar abastecimiento cotidiano de limpieza, golf y mantenimiento con insumos suficientes y costos verificables. El inventario de demo tiene énfasis gastronómico. |
| P1 | Revisar integralmente asignaciones de personal entre clases, eventos y turnos. Hay protecciones específicas, pero no certificación exhaustiva de todas las combinaciones y reprogramaciones. |
| P1 | Verificar el contexto administrativo recursivo de las siete familias para cada tipo de unidad. El menú institucional implementado y los ámbitos concedidos no acreditan por sí solos todos los módulos solicitados. |
| P1 | Completar y probar comunicaciones contextuales, alternativas, logística y consecuencias entre departamentos donde falten. |
| P1 | Verificar cada capa requerida en el gemelo y cada ámbito autorizado, incluido personal, logística y unidades menos usadas. |
| P2 | Validar cámara y previsualización de platos en dispositivos físicos. Lo probado hasta ahora usa navegador/emulación y cámara sintética. |
| P2 | Revisar la experiencia completa móvil/tablet/desktop, accesibilidad, controles, estados vacíos y vínculos. Mantener el carácter comercial sin presentar datos como oficiales. |

La previsualización actual coloca la imagen del plato sobre un fondo/cámara. No se certificó AR con anclaje físico, escala real o seguimiento espacial. Las recomendaciones de menú usan preferencias y reglas. No se verificó un asistente conversacional de IA ni video/reels de todos los platos. Contrastar esas diferencias con la ampliación Menú 4D antes de cerrar alcance.

Los siete módulos transversales de inteligencia acordados son Percepción, Actualización del mundo, Comprensión cultural, Coordinación, Comunicación, Comprensión física y Recuperación. Deben evidenciarse en circuitos, normas y dependencias. La especificación no exige construir siete dashboards ni un LLM.

## Bloqueo de Windows y errores de la entrega anterior

El primer fallo confirmado fue una política de control de aplicaciones contra un python.exe incluido. Se cambió al Python oficial de Python Software Foundation, con sus bytes y firmas preservados. Posteriormente el usuario sí arrancó Core y obtuvo un túnel en una versión anterior.

Al reconstruir instaladores posteriores, el usuario volvió a informar bloqueos de Windows. El agente atribuyó prematuramente el fallo a la firma del lanzador sin obtener el aviso exacto. Luego comparó los componentes incluidos y confirmó que Python, python312.dll y cloudflared eran idénticos entre la versión anterior que arrancaba y Reconecta.

El lanzador Go externo carece de tabla Authenticode. Esa observación es real, pero no identifica por sí sola el motivo de cada bloqueo de Windows. La ausencia de firma en el lanzador tampoco impidió todos los arranques anteriores.

El EXE saliente fue compilado como PE32+ x86-64 para Windows y se verificó la extracción de su contenido mediante un binario nativo del launcher en Linux. **Esa comprobación no equivale a ejecutarlo en Windows.** Ninguna respuesta anterior debe interpretarse como certificación en el equipo del usuario.

Última respuesta del usuario sobre el fallo actual — «Windows muestra un aviso y bloquea la apertura». El texto concreto sigue pendiente. No atribuirlo otra vez a SmartScreen, WDAC o incompatibilidad sin evidencia.

La versión Reconecta también ocultaba el error de importación inicial tras un mensaje genérico. El código saliente muestra el código HTTP para ese caso y preserva Core. No hay acceso a los logs del PC a través de este chat.

## Archivos privados y ubicaciones

Estos archivos están fuera del repositorio público y sus valores no deben copiarse al handoff, commits, logs, frontend ni artefactos públicos.

| Recurso | Ubicación en el entorno actual |
| --- | --- |
| Credencial principal Core | `/workspace/.ctgc-cloud/entity-token` |
| Credencial de Núcleo | `/workspace/.ctgc-cloud/nucleo-token` |
| Código de acceso comercial | `/workspace/.ctgc-cloud/demo-access.txt` |
| Instalador saliente actual | `/workspace/shared/downloads/Entity-Core-CTGC-Saliente.exe` |
| Instalador anterior Reconecta | `/workspace/shared/downloads/Entity-Core-CTGC-Reconecta.exe` |
| Versión anterior con Python oficial | `/workspace/shared/downloads/Entity-Core-CTGC-Python-Oficial.exe` |
| Copia original de trabajo/instalador | `/workspace/Ctgc` |
| Checkout activo de desarrollo | `/tmp/ctgc-core-cloud` |
| Core original fijado | `/tmp/ctgc-core-real.Ws8YPf` |
| Entorno Python de pruebas | `/tmp/ctgc-core-smoke.BIBdHb/venv/bin/python` |
| Runtime oficial NuGet | `/tmp/ctgc-authenticode/python.nupkg` |
| Wheels Windows fijados | `/tmp/ctgc-win-build/wheels` |
| Go usado para construir | `/tmp/ctgc-win-build/go/bin/go` |
| Bootstrap de topología | `/tmp/ctgc-win-build/bootstrap.json` |
| Harness temporal Core + transporte saliente | `/tmp/ctgc-outbound-real.py` |

El checkout activo usa la rama local `ctgc-core-cloud` y se ha publicado con `git push origin HEAD:main`. Verificar el estado real antes de continuar. El checkout `/workspace/Ctgc` conserva commits anteriores del instalador y cambios locales posteriores. No reemplazarlo mediante reset.

El instalador saliente pesa 19 458 560 bytes. Su SHA-256 al construirlo fue `722e9665eda689539ff5f3a368ce31bffb19f045ccf773a7425f78c7c98406a4`. Contiene material derivado del conector y Core privado. Su distribución corresponde al propietario.

El estado Windows reside en `%LOCALAPPDATA%\CTGC\EntityCore`, incluyendo SQLite, clients.json, probe-token y logs. Preservarlo entre versiones. No regenerar ni borrar la base de datos para corregir el arranque.

GitHub Actions dispone de CLOUDFLARE_API_TOKEN y CTGC_ENTITY_TOKEN. El código comercial se deriva de la credencial si no hay CTGC_DEMO_KEY. CTGC_ENTITY_ORIGIN pertenece al transporte antiguo y no es requisito de despliegue del nuevo canal.

La integración gh permite las operaciones de repositorio y Actions usadas aquí, pero listar o cambiar GitHub Secrets ha devuelto 403. Comprobar capacidades actuales antes de pedir permisos. El usuario prohibió volver a solicitar secretos individuales y configuraciones manuales.

## Pruebas y evidencias

| Comprobación | Resultado y límite |
| --- | --- |
| `npm test` | 23 pruebas aprobadas al migrar el transporte |
| `python3 -m unittest discover -s ops/local-core -p test_install.py` | Dos pruebas aprobadas, conservación del resultado tras interrupción y rechazo de ruta arbitraria |
| `tests/connected-browser.mjs` con Miniflare y conector saliente simulado | Aprobó circuitos, permisos, concurrencia y consultas de Core |
| La misma prueba con Core original por HTTP y SQLite aislado | Aprobó mediante `/tmp/ctgc-outbound-real.py` |
| `CTGC_TEST_OUTBOX_RETRY=1` con transporte saliente | Aprobó recuperación tras primer HTTP 503 sin duplicar confirmación |
| `tests/run-core-live.py` contra Core original | Previamente aprobó autenticación, aislamiento, 53 entidades, 52 relaciones, observación, capacidad simulada de Núcleo y persistencia tras reiniciar |
| `tests/browser.mjs` | Aprobó previamente 16 perfiles y circuitos visuales. No sustituyó la certificación Windows |
| Workflow 48861942113 | Worker, pruebas, publicación Pages y prueba pública móvil/tablet/desktop aprobaron |
| Workflows core-connection 48860087227 y 48860655347 | Detectaron Worker 200 y Core 503 antes de migrar al transporte saliente. No describen el estado posterior sin volver a ejecutarlos |

Las pruebas conectadas actuales usan un consumidor de cola en JavaScript que ejecuta el contrato local o lo reenvía al Core original. El bucle Python del instalador tiene pruebas específicas de reconexión. Falta la prueba completa de ese EXE y su proceso Python funcionando en Windows contra el Worker publicado.

El job `real-core` de `.github/workflows/core-integration.yml` depende de CTGC_CORE_READ_TOKEN para clonar el Core privado en runner Windows. Esa credencial faltaba en las ejecuciones anteriores. El acceso gh del entorno a ENTITY_CORE sí se comprobó. No anunciar verde integral del workflow si ese job sigue fallando. Resolver con mecanismos ya autorizados antes de solicitar otra configuración.

Las mediciones móviles/tablet/desktop se realizaron con Playwright en emulación. No se verificaron dispositivos físicos del usuario.

## Comandos para el agente

Estos comandos son para el entorno del agente.

```bash
cd /tmp/ctgc-core-cloud
git status --short
git log -5 --oneline
npm test
python3 -m unittest discover -s ops/local-core -p test_install.py
npm run build
XDG_CONFIG_HOME=/tmp/ctgc-wrangler-config WRANGLER_SEND_METRICS=false npm exec -- wrangler deploy --dry-run --outdir /tmp/ctgc-outbound-final
node tests/connected-browser.mjs /tmp/ctgc-outbound-final/demo-worker.js
gh workflow run cloudflare.yml --ref main -f deploy=true
gh workflow run core-connection.yml --ref main
```

La construcción del instalador usa los recursos privados del entorno.

```bash
/opt/codex/runtimes/codex-primary-runtime/dependencies/python/bin/python3.12 ops/local-core/launcher/build.py \
  --core /tmp/ctgc-core-real.Ws8YPf \
  --python-runtime /tmp/ctgc-authenticode/python.nupkg \
  --wheels /tmp/ctgc-win-build/wheels \
  --credential-dir /workspace/.ctgc-cloud \
  --go /tmp/ctgc-win-build/go/bin/go \
  --topology /tmp/ctgc-win-build/bootstrap.json \
  --output /workspace/shared/downloads/Entity-Core-CTGC-Saliente.exe \
  --verify-native
```

La topología se genera desde `referenceBatches(referenceTopology(),'ctgc')`. El binario incluye el Core fijado mediante git archive. Mantener los hashes del runtime y las versiones de requirements.lock. No copiar los secretos de entrada a outputs públicos.

El workflow `cloudflare.yml` publica primero el Worker y luego Pages. `pages.yml` conserva la correspondencia con una revisión verificada del Worker. Revisar `ctgc-release.json` tras publicar para verificar la revisión real.

## Secuencia recomendada para continuar

1. Leer este documento y las fuentes originales. Verificar revisión, estado de Git y publicación.
2. Resolver el aviso Windows concreto con evidencia. Reutilizar el runtime oficial que arrancó anteriormente y probar el launcher en Windows.
3. Certificar la conexión saliente del equipo del usuario con `core-connection.yml`, incluidos resultados de operaciones y consultas. El heartbeat por sí solo no acredita todos los circuitos.
4. Completar transporte acotado y prueba de observación/capacidad Núcleo si continúa pendiente.
5. Ejecutar las cuatro jornadas sobre el despliegue actual en práctica aislada, con identidades reales de demo. Revisar persistencia y sincronización tras reconexión.
6. Convertir las brechas funcionales de este handoff en una lista de aceptación por módulo, implementarlas y volver a verificar las consecuencias.
7. Entregar la URL, acceso seguro y evidencias con alcance real. Mantener el resultado comercial y los permisos por unidad.
8. Registrar avances en continuidad y handoff. La infraestructura nueva debe permitir seguir trabajando en los módulos mientras Windows está desconectado.

## Criterio de finalización

El producto se acepta cuando las 16 aplicaciones, las siete familias y Mi Club cumplen los cuatro circuitos con persistencia, permisos, efectos económicos/espaciales y sincronización demostrados entre sesiones independientes. Core debe entidadizar y devolver relaciones reales, y Núcleo debe ejecutar una capacidad autorizada verificable. El instalador debe arrancar satisfactoriamente en Windows y el canal saliente debe recuperarse sin perder ni duplicar operaciones. La experiencia debe verificarse en móvil, tablet y escritorio con las limitaciones físicas declaradas.

Al corte de este handoff, esos criterios todavía tienen pendientes identificados. El despliegue público saliente sí está verificado. La ejecución del nuevo instalador en el PC del usuario sigue abierta.
