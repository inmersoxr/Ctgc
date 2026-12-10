# Gastronomía — comensal, mesero, cocina y POS

- Gastronomía: referencia funcional Square for Restaurants (https://squareup.com/us/en/point-of-sale/restaurants) y sus pantallas de cocina, meseros y POS. No se requiere contratar ni integrar Square.

| Aplicación / rol | Alcance funcional |
|---|---|
| Administración F&B | Locales, mesas, estaciones, menús, recetas, precios, disponibilidad, costos, ventas e inventario por establecimiento. |
| Meseros | Plano de mesas interactivo, abrir mesa, tomar/modificar comanda, enviar a cocina, recibir aviso de plato listo, entregar y solicitar cuenta. |
| Chef / KDS | Cola por estación, tickets grandes con tiempos, cantidades y notas; alerta sonora habilitable para pedidos nuevos; aceptar, preparar y marcar listo. |
| Caja / POS | Cuentas abiertas, cargos a membresía o pago simulado, cierre, recibo, historial y totales. |

La aplicación del socio incluye carta visual, selección y personalización de platos, carrito, mesa, pedido y seguimiento; opera sobre los mismos pedidos que los demás roles. Hoyo 19, Snack Bar de Tenis y servicios de piscina/gimnasio son puntos de partida; verifica fuentes en context.md. Permite elegir local y estación. No presupongas cocinas independientes. Cada local tiene sus mesas, menú, disponibilidad y costos según el modelo de demo. Usa fotografías coherentes de platos y espacios, locales y optimizadas, referenciales cuando no sean reales.

## Aceptación
- Socio o mesero crea un pedido en Hoyo 19; cocina recibe comanda y sonido habilitable, chef prepara y marca listo, mesero entrega, POS cierra/carga a la membresía una sola vez; se actualizan inventario según receta, cuenta del socio, contabilidad y KPIs de gerencia. Seleccionar otro local no mezcla comandas ni mesas.

- Compras recibe insumos y actualiza existencias; cocina/menú reflejan agotamiento y recuperación; los cierres y pagos simulados no generan registros duplicados.

Los estados de pedido y movimientos de cuenta/inventario son compartidos; no mantengas copias privadas por pantalla. Integra facturación simulada, membresía y gerencia según management.md y member-services.md.
