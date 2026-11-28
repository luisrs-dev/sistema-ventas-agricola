# Estrategia de pruebas

| Nivel | Casos prioritarios |
|---|---|
| Unitarias NestJS con Jest | precisión decimal, empate de redondeo, suma por registros, validación y normalización RUT, fechas civiles y rangos. |
| Integración NestJS con MySQL 8.4 real | Migración limpia y restricciones. Entregas del mismo producto con precios distintos, conservación del precio al corregir kilos, dos confirmaciones simultáneas del mismo trabajador, alta o edición de entrega entre revisión y confirmación, fallo inyectado a media transacción, reintentos iguales y distintos. |
| Integración API | Roles, ocultación de datos, cookies, rotación y revocación, límites y errores. Comparar una misma fecha civil bajo distintos TZ de proceso y cubrir transiciones de horario de Chile. |
| E2E Playwright | Login, alta de datos, captura móvil, pérdida de respuesta y reintento, pago del saldo completo, comprobante e historial con dos pagos y sus detalles. Probar teclado, foco, viewport móvil y mensajes de error. |

Usar seeds sintéticos y bases aisladas por suite. Controlar el reloj y ejecutar concurrencia con conexiones separadas y barreras. Verificar filas persistidas, montos, historial y auditoría, además de la respuesta HTTP. CI ejecuta lint, compilación y suites con lockfile congelado. La Fase 0 solo permite verificar documentación.

La integración de Fase 4 descarta una respuesta HTTP de captura y comprueba el reenvío, el conflicto por clave reutilizada con contenido distinto, el precio histórico, la corrección concurrente y la auditoría de anulación. La comprobación con un teléfono y red degradada queda para una prueba de campo. Los conflictos entre edición y pago se verifican al implementar la Fase 5.
