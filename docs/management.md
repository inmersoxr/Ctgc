# Gestión empresarial

| Aplicación / rol | Alcance funcional |
|---|---|
| Gerencia | Resumen integral, KPIs derivados del mundo, departamentos, ingresos/gastos, ocupación, actividad e incidencias, reportes y navegación a registros reales de demo. |
| Contabilidad / finanzas | Cuentas por cobrar/pagar, facturas y cargos simulados, ingresos/egresos, centros de costo, conciliación y cierres demo. |
| RRHH | Personal, departamentos, turnos, asistencia y nómina simulada. |
| Compras / bodegas | Insumos, existencias, movimientos, alertas, solicitudes, órdenes, recepción y proveedores. |

Los KPIs son derivados del estado compartido, no valores independientes hardcodeados. Cada movimiento financiero o de inventario tiene una entidad/registro de origen y un identificador estable; impide registros duplicados. Conserva trazabilidad. No implementes contabilidad fiscal ni pagos reales para esta demo.

## Aceptación
- Compras recibe insumos y actualiza existencias; cocina/menú reflejan agotamiento y recuperación; los cierres y pagos simulados no generan registros duplicados.

Comprueba que pedidos cerrados (gastronomy.md) y eventos (member-services.md) impactan correctamente en ingresos, egresos, inventario, personal y KPIs de gerencia. Usa las mismas entidades de tareas, compras y personal cuando operaciones requiera recursos.
