# Operaciones y Entity Spatial Intelligence

| Aplicación / rol | Alcance funcional |
|---|---|
| Centro de operaciones | Mapa funcional, actividad, ocupación, estados, incidencias, tareas y capas espaciales. |
| Limpieza | Tareas por área, asignación, ejecución, inspección y estado de disponibilidad. |
| Mantenimiento | Activos, órdenes preventivas/correctivas, bloqueos, asignación, resolución y reapertura. |
| Seguridad | Accesos, validación de invitaciones/carnet QR demo, registro de entradas/salidas, incidencias y cámaras simuladas. |

Incluye jardinería/riego, campo de golf y equipos/activos físicos dentro de los módulos pertinentes.

- Base espacial: OpenStreetMap https://www.openstreetmap.org/way/282993189 (complejo) y https://www.openstreetmap.org/way/282993190 (golf); referencia cartográfica https://mapcarta.com/es/W282993189 y https://mapcarta.com/es/W282993190 . Centro aproximado del complejo: -2.89442, -79.06555. Referencia aérea histórica https://vimeo.com/181385467 . No se ha encontrado un plano interno oficial verificado; no presentes una reconstrucción aproximada como levantamiento real.

**Mapa operativo ahora, gemelo 3D después.** El gemelo digital 3D real se incorporará cuando dispongamos del levantamiento. Para esta entrega construye un mapa 2D atractivo e interactivo, no una imagen estática. Inspecciona las geometrías OSM y referencias aéreas disponibles; usa datos abiertos con atribución y respeta términos/licencias, sin depender de una API de pago ni copiar imágenes satelitales sin autorización. Puedes usar Leaflet/GeoJSON o SVG georreferenciado y un plano vectorial local de respaldo. Si no existe detalle cartográfico suficiente, representa las zonas internas de manera esquemática y etiqueta visiblemente «Distribución referencial / demo». Debe permitir zoom, desplazamiento, seleccionar instalaciones y consultar ficha, reservas, estado, ocupación, órdenes e incidencias; capas activables de deportes/servicios, cámaras, ocupación, mantenimiento, limpieza y seguridad. Los cambios de operaciones se reflejan en el mapa y viceversa mediante acciones autorizadas. Mantén geometría separada de IDs/estados para sustituirla posteriormente por modelos 3D sin rehacer módulos. Las cámaras y sensores serán simulados, sin acceso a sistemas reales. Implementa un centro de videovigilancia funcional con mosaico multicámara, selección de cámaras desde el mapa y reproducción de clips CCTV ficticios o autorizados almacenados localmente. Asocia cada cámara a su entidad, área, estado y campo visual referencial. Simula eventos de visión computacional (conteo anónimo, ocupación, incidencias y cámara fuera de servicio), mostrando su origen, hora y nivel de confianza simulado; actualiza el Modelo del Mundo, mapa, alertas y tareas correspondientes. Distingue claramente video y detecciones de demostración de datos reales; no uses reconocimiento facial ni identificación biométrica. Incluye un recorrido verificable cámara → percepción → actualización del mundo → alerta → coordinación y resolución desde operaciones/seguridad.

## Aceptación
- Mantenimiento bloquea cancha o piscina; reservas y mapa reflejan el cierre, se identifican reservas afectadas y se notifica; al resolver e inspeccionar se reabre.
- Socio genera invitación y seguridad valida acceso demo; se registra la entrada y salida.

Desde el mosaico multicámara y el mapa se puede activar una detección simulada, ver su impacto en ocupación/estado, consultar la alerta, coordinar una tarea y resolverla. Las vistas de seguridad y operaciones muestran los mismos datos. El mapa consulta las reservas y actividades del módulo de servicios, no copias independientes.
