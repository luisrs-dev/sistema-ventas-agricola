# Backlog inicial

P0 habilita un flujo central o resguarda integridad. P1 completa el MVP. Las ampliaciones requieren aprobación de alcance.

| ID | Prioridad | Entrega | Aceptación |
|---|---|---|---|
| AG-01 | P0 | Workspace y herramientas | Instalación reproducible, CI, rutas base y MySQL con migración de prueba. |
| AG-02 | P0 | Usuarios, autorización y sesión | Cambio de contraseña, desactivación, renovación y cierre comprobados. Depende de AG-01. |
| AG-03 | P0 | Trabajadores y productos | Alta, edición, búsqueda y desactivación conservan referencias. Depende de AG-02. |
| AG-05 | P0 | Registrar y corregir producción | Guarda kilos y tarifa confirmada por entrega. El monto se conserva ante cambios en el catálogo y los reintentos no duplican capturas. Depende de AG-03. |
| AG-06 | P0 | Pagar saldo completo e inspeccionar el historial | Una confirmación vincula todas las entregas pendientes del trabajador a un pago. Si cambia el saldo revisado, no se registra el pago. La ficha muestra el número de pagos y su detalle. Depende de AG-05. |
| AG-08 | P1 | Configuración y comprobante | El comprobante reproduce datos históricos e imprime con folio y desglose. Depende de AG-06. |
| AG-09 | P1 | Dashboard e informes | Totales concilian con producción y pagos. Excel respeta permisos y filtros. Depende de AG-06. |
| AG-10 | P0 | Piloto y recuperación | Se verifica el flujo real en móvil, recuperación desde copia y despliegue repetible. Depende de AG-06, AG-08 y AG-09. |
