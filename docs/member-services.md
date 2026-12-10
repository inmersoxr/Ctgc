# Socios, membresías, deportes y eventos

| Aplicación / rol | Alcance funcional |
|---|---|
| Mi Club / socio | Inicio visual, carnet QR demo, membresía familiar, cuotas y consumos, invitaciones, reservas/cancelaciones, deportes y academias, restaurantes/menú/pedidos, eventos e inscripciones, mapa, avisos y solicitudes. |
| Membresías / atención | Socios, familiares, estados, cuotas, invitados, solicitudes y convenios. |
| Deportes y academias | Calendario de recursos y reservas, entrenadores, clases, torneos, bloqueos y gestión de instalaciones. |
| Eventos | Agenda, salones, cotización/reserva, asistentes, catering, montaje, tareas, costos y cierre. |

Incluye gestión de campo de golf, hípica (caballos, establos, cuidado y clases) y equipos deportivos. Consulta context.md para instalaciones y servicios concretos. Usa recursos visuales locales según el contrato de world.md.

## Aceptación
- Socio reserva una cancha o clase; deportes y operaciones ven el cambio de disponibilidad, se impide doble reserva y cancelar libera el recurso.
- Socio genera invitación y seguridad valida acceso demo; se registra la entrada y salida.
- Evento reserva salón y genera tareas de catering, personal, montaje y limpieza; compras/inventario y finanzas reflejan sus operaciones.

La experiencia de gastronomía del socio usa el mismo módulo y pedidos que meseros, cocina y POS (gastronomy.md); no dupliques su lógica. Las instalaciones y reservas se vinculan por ID al mapa y bloqueos de spatial.md. Compras, costos y personal usan management.md.
