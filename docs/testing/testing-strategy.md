# Estrategia de pruebas

| Nivel | Casos prioritarios |
|---|---|
| Unitarias NestJS con Jest | Selección en límites de vigencia, precisión decimal, empate de redondeo, suma por registros, validación y normalización RUT, fechas civiles y rangos. |
| Integración NestJS con MySQL 8.4 real | Migración limpia y restricciones. Cambios de tarifas concurrentes, preservación de tarifa histórica, confirmaciones simultáneas sobre uno o más registros comunes, edición contra confirmación, fallo inyectado a media transacción, reintentos iguales y distintos, reversión y nuevo pago. |
| Integración API | Roles, ocultación de datos, cookies, rotación y revocación, límites y errores. Comparar una misma fecha civil bajo distintos TZ de proceso y cubrir transiciones de horario de Chile. |
| E2E Playwright | Login, alta de datos, captura móvil, pérdida de respuesta y reintento, filtro, pago, comprobante y reversión. Probar teclado, foco, viewport móvil y mensajes de error. |

Usar seeds sintéticos y bases aisladas por suite. Controlar el reloj y ejecutar concurrencia con conexiones separadas y barreras. Verificar filas persistidas, montos, historial y auditoría, además de la respuesta HTTP. CI ejecuta lint, compilación y suites con lockfile congelado. La Fase 0 solo permite verificar documentación.
