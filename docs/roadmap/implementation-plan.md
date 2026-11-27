# Plan de implementación

| Fase | Alcance y condición de salida |
|---|---|
| 0 · Análisis | Propuesta, modelo, flujos, wireframes, backlog y preguntas documentadas. Revisar y aprobar antes de crear aplicaciones. |
| 1 · Base técnica | Workspace, Angular, NestJS, MySQL, Docker Compose, Prisma, migración inicial técnica, lint, formato, Swagger, variables, CI y suites. La instalación limpia pasa compilación y smoke tests. |
| 2 · Acceso | Sesión, usuarios, roles, layout y navegación. La suite verifica bloqueo de acciones fuera de rol y revocación de sesión. |
| 3 · Catálogos | Trabajadores, productos y vigencias. Se verifica búsqueda, desactivación y ausencia de solapamientos. |
| 4 · Producción | Captura rápida, cálculo, correcciones, auditoría y consultas. Probar reintento móvil sobre red degradada. |
| 5 · Pagos | Pendientes, revisión, transacción, historial, comprobante y reversión. Probar concurrencia y conciliación con casos acordados. |
| 6 · Indicadores | Dashboard, filtros, reportes y exportaciones. Conciliar resultados con las tablas de origen. |
| 7 · Piloto | Verificar accesos, seguridad, carga esperada, HTTPS y recuperación de respaldos. Ejecutar el flujo completo en un teléfono de campo antes del lanzamiento. |

El corte 1–4 permite probar captura y validar montos con usuarios antes de activar pagos. Mantener el orden de dependencias del [backlog](backlog.md) y cerrar [preguntas](../business/requirements.md) en el momento indicado.
