# CTGC — Entity Intelligent Club

## Meta

Construir y publicar un mockup web/PWA funcional, visualmente premium, del Cuenca Tenis & Golf Club (CTGC), para una presentación comercial de Doctor Brown Labs. El producto es la gestión empresarial integral del club mediante un Modelo del Mundo compartido, no un marketplace ni una simple app informativa. La experiencia del socio importa, pero la prioridad es demostrar cómo opera la organización desde dentro.

Tienes autonomía para inspeccionar referencias, elegir arquitectura y librerías, organizar tu trabajo, implementar, probar, corregir y publicar. No esperes aprobación por cada decisión. Entrega un demostrador utilizable, no solamente un plan o pantallas estáticas.

## Contexto y referencias

- Referencia funcional obligatoria: Connecta/RutasEC B2: https://github.com/inmersoxr/Trasporte_interprovincial/tree/mockup-v2/mockup-v2 ; demo: https://inmersoxr.github.io/Trasporte_interprovincial/mockup-v2/ . Inspecciona especialmente `dist/app.js`, `dist/world.js`, `dist/business.js`, estilos y modo de presentación. Reproduce el patrón de selector superior de roles, navegación propia de cada aplicación y estado compartido; no copies el branding ni la lógica de transporte. Si no puedes abrir el repo de referencia, usa este contrato y continúa.
- CTGC: https://ctgc.ec/ ; https://ctgc.ec/golf/ ; https://ctgc.ec/tenis/ ; https://ctgc.ec/acuatico/ ; https://ctgc.ec/gimnasio/ ; https://ctgc.ec/hipica/ ; https://ctgc.ec/racquet/ ; https://ctgc.ec/eventos/ ; https://ctgc.ec/contacto/ ; https://ctgc.ec/administracion/ ; https://ctgc.ec/clubes-corresponsales/ . App existente: https://play.google.com/store/apps/details?id=com.cuencatenisclub.app . Investiga identidad visual e instalaciones reales antes de diseñar; no asumas conocer funcionalidades privadas de la app.
- Gastronomía: referencia funcional Square for Restaurants (https://squareup.com/us/en/point-of-sale/restaurants) y sus pantallas de cocina, meseros y POS. No se requiere contratar ni integrar Square.
- Base espacial: OpenStreetMap https://www.openstreetmap.org/way/282993189 (complejo) y https://www.openstreetmap.org/way/282993190 (golf); referencia cartográfica https://mapcarta.com/es/W282993189 y https://mapcarta.com/es/W282993190 . Centro aproximado del complejo: -2.89442, -79.06555. Referencia aérea histórica https://vimeo.com/181385467 . No se ha encontrado un plano interno oficial verificado; no presentes una reconstrucción aproximada como levantamiento real.

## Qué construir

**Un único mundo, múltiples aplicaciones.** Crea un modelo persistente de entidades con IDs estables, estados, relaciones, eventos y acciones; separa lógica funcional, permisos simulados, datos, interfaces y representación espacial. Todas las apps consumen las mismas entidades y acciones. No dupliques reservas, pedidos, inventarios o movimientos financieros por interfaz. Incluye datos iniciales coherentes, reloj/fechas de demo, historial de eventos y restauración del escenario. Puedes usar estado local persistente con sincronización entre pestañas del mismo origen como B2; no necesitas un backend productivo para esta entrega. Si implementas sincronización remota, no comprometas la demo local. El simulador es compatible conceptualmente con Entity Core, no lo reemplaza ni se presenta como integración real. No modifiques repositorios ajenos.

**Selector de aplicaciones.** Barra superior claramente diferenciada, siempre accesible en modo demo, fuera de la navegación normal, al estilo B2. Permite cambiar aplicación/rol y, cuando aplique, establecimiento, estación de cocina o área. Cada aplicación cambia realmente de layout, herramientas, menús y navegación; conserva el mismo estado del mundo. Móvil primero para socios, meseros y personal de campo; tablet para cocina/POS; escritorio adaptable para gerencia, operaciones y finanzas. No fuerces un dashboard genérico para todos.

**Aplicaciones y módulos obligatorios.** Implementa las siguientes capacidades conectadas, agrupando interfaces cuando sea útil sin perder las perspectivas independientes:

| Aplicación / rol | Alcance funcional |
|---|---|
| Mi Club / socio | Inicio visual, carnet QR demo, membresía familiar, cuotas y consumos, invitaciones, reservas/cancelaciones, deportes y academias, restaurantes/menú/pedidos, eventos e inscripciones, mapa, avisos y solicitudes. |
| Gerencia | Resumen integral, KPIs derivados del mundo, departamentos, ingresos/gastos, ocupación, actividad e incidencias, reportes y navegación a registros reales de demo. |
| Membresías / atención | Socios, familiares, estados, cuotas, invitados, solicitudes y convenios. |
| Contabilidad / finanzas | Cuentas por cobrar/pagar, facturas y cargos simulados, ingresos/egresos, centros de costo, conciliación y cierres demo. |
| RRHH | Personal, departamentos, turnos, asistencia y nómina simulada. |
| Administración F&B | Locales, mesas, estaciones, menús, recetas, precios, disponibilidad, costos, ventas e inventario por establecimiento. |
| Meseros | Plano de mesas interactivo, abrir mesa, tomar/modificar comanda, enviar a cocina, recibir aviso de plato listo, entregar y solicitar cuenta. |
| Chef / KDS | Cola por estación, tickets grandes con tiempos, cantidades y notas; alerta sonora habilitable para pedidos nuevos; aceptar, preparar y marcar listo. |
| Caja / POS | Cuentas abiertas, cargos a membresía o pago simulado, cierre, recibo, historial y totales. |
| Compras / bodegas | Insumos, existencias, movimientos, alertas, solicitudes, órdenes, recepción y proveedores. |
| Deportes y academias | Calendario de recursos y reservas, entrenadores, clases, torneos, bloqueos y gestión de instalaciones. |
| Eventos | Agenda, salones, cotización/reserva, asistentes, catering, montaje, tareas, costos y cierre. |
| Centro de operaciones | Mapa funcional, actividad, ocupación, estados, incidencias, tareas y capas espaciales. |
| Limpieza | Tareas por área, asignación, ejecución, inspección y estado de disponibilidad. |
| Mantenimiento | Activos, órdenes preventivas/correctivas, bloqueos, asignación, resolución y reapertura. |
| Seguridad | Accesos, validación de invitaciones/carnet QR demo, registro de entradas/salidas, incidencias y cámaras simuladas. |

Incluye gestión de jardinería/riego, campo de golf, hípica (caballos, establos, cuidado y clases) y equipos deportivos dentro de los módulos pertinentes. Comunicación y notificaciones transversales. Las pantallas deben tener registros y acciones funcionales, no botones vacíos. No inventes una estructura organizacional oficial: los roles, cantidades de socios, empleados, menús, precios, horarios operativos no verificados y cuentas son datos de demostración.

**Contenido específico del club.** Entidadiza instalaciones públicas identificadas: golf de 9 hoyos, driving, minigolf, 8 canchas de tenis de arcilla (2 cubiertas), 2 de racquet, hípica con picadero y 2 canchas de salto, establos, piscina temperada, sauna, turco, gimnasio, fútbol, básquet, juegos infantiles y salones/eventos. Incluye Hoyo 19, Snack Bar de Tenis, servicio de snacks de piscina y gimnasio como puntos gastronómicos configurables; no presupongas que tienen cuatro cocinas independientes. Agrega locales/salones ficticios si sirven a la demo y márcalos como tales. Verifica nombres y detalles contra las fuentes públicas.

**Mapa operativo ahora, gemelo 3D después.** El gemelo digital 3D real se incorporará cuando dispongamos del levantamiento. Para esta entrega construye un mapa 2D atractivo e interactivo, no una imagen estática. Inspecciona las geometrías OSM y referencias aéreas disponibles; usa datos abiertos con atribución y respeta términos/licencias, sin depender de una API de pago ni copiar imágenes satelitales sin autorización. Puedes usar Leaflet/GeoJSON o SVG georreferenciado y un plano vectorial local de respaldo. Si no existe detalle cartográfico suficiente, representa las zonas internas de manera esquemática y etiqueta visiblemente «Distribución referencial / demo». Debe permitir zoom, desplazamiento, seleccionar instalaciones y consultar ficha, reservas, estado, ocupación, órdenes e incidencias; capas activables de deportes/servicios, cámaras, ocupación, mantenimiento, limpieza y seguridad. Los cambios de operaciones se reflejan en el mapa y viceversa mediante acciones autorizadas. Mantén geometría separada de IDs/estados para sustituirla posteriormente por modelos 3D sin rehacer módulos. Las cámaras y sensores serán simulados, sin acceso a sistemas reales.

**Diseño y recursos visuales.** Investiga la estética institucional y crea una experiencia de club privado contemporánea, cuidada, con jerarquía, tipografía, espaciado, fotografía de calidad y consistencia visual. Usa imágenes en portadas, fichas de instalaciones, deportes, salones, restaurantes, platos, academias y activos cuando aporten valor. Prioriza imágenes reales autorizadas o de licencia reutilizable; cuando no estén disponibles, crea u obtén recursos ilustrativos coherentes (fotografías ficticias o generadas si el entorno lo permite), identificados como referenciales. No inventes que son fotos reales del club. Descarga/optimiza assets locales WebP/AVIF, evita enlaces rotos, placeholders grises, hotlinks y dependencia de generación remota durante la demo. Registra fuentes/licencias junto a los assets de forma compacta. Las interfaces operativas deben ser claras, densas cuando corresponde y utilizables; no llenes cocina o contabilidad de decoración innecesaria.

**Inteligencia del mundo.** Representa los siete módulos transversales de Entity: Percepción, Actualización del mundo, Comprensión cultural, Coordinación, Comunicación, Comprensión física y Recuperación. Demuéstralos con eventos, reglas, permisos, dependencias, notificaciones y resolución de incidencias; no son siete pantallas decorativas ni requieren un LLM. Los módulos de negocio (reservas, gastronomía, limpieza, etc.) deben ser reutilizables en otras verticales y no acoplarse al núcleo universal.

## Éxito: flujos comprobables y entrega

El criterio de éxito es que una acción realizada en una aplicación tenga consecuencias consistentes en las otras. Implementa y prueba como mínimo estos recorridos de extremo a extremo, con navegación libre mediante el selector:

- Socio reserva una cancha o clase; deportes y operaciones ven el cambio de disponibilidad, se impide doble reserva y cancelar libera el recurso.
- Socio o mesero crea un pedido en Hoyo 19; cocina recibe comanda y sonido habilitable, chef prepara y marca listo, mesero entrega, POS cierra/carga a la membresía una sola vez; se actualizan inventario según receta, cuenta del socio, contabilidad y KPIs de gerencia. Seleccionar otro local no mezcla comandas ni mesas.
- Socio genera invitación y seguridad valida acceso demo; se registra la entrada y salida.
- Evento reserva salón y genera tareas de catering, personal, montaje y limpieza; compras/inventario y finanzas reflejan sus operaciones.
- Mantenimiento bloquea cancha o piscina; reservas y mapa reflejan el cierre, se identifican reservas afectadas y se notifica; al resolver e inspeccionar se reabre.
- Compras recibe insumos y actualiza existencias; cocina/menú reflejan agotamiento y recuperación; los cierres y pagos simulados no generan registros duplicados.

Incluye modo presentación comercial con recorrido guiado de estas historias y opción de exploración libre/restablecimiento, sin sacrificar ninguna interfaz. Verifica persistencia al recargar/cambiar de rol, navegación móvil/escritorio, ausencia de errores de consola, assets cargados, reglas de estados, ausencia de duplicados y coherencia de métricas. Ejecuta pruebas de lógica y comprobación real en navegador; corrige fallos antes de entregar. Usa datos ficticios únicamente, sin credenciales ni información de socios reales, cobros reales, facturación fiscal ni sistemas de vigilancia reales.

Entrega el código funcional en este repositorio, con publicación estática (preferiblemente GitHub Pages si tienes acceso), prueba del enlace y una explicación breve de cómo iniciar/reiniciar la demo y de cualquier limitación real. Mantén la documentación mínima: este AGENTS.md es el contrato principal. No crees múltiples documentos de planificación, informes redundantes ni fases prescritas. Organiza internamente el trabajo como consideres necesario y completa la implementación. No declares como terminado lo que no hayas verificado.
