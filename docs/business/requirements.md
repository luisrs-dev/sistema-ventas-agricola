# Requerimientos y alcance

El supervisor registra pesajes durante la cosecha. Un trabajador puede aportar varios registros diarios y cosechar distintos productos. Cada registro genera un monto según la tarifa del producto vigente en la fecha de cosecha. El administrador selecciona registros pendientes, comprueba el total y registra el desembolso. El negocio consulta producción, saldos e historial por rango de fechas.

## MVP propuesto

| Área | Resultado esperado |
|---|---|
| Identidad | Alta administrativa, inicio y cierre de sesión, cambio de contraseña, activación y roles. Los trabajadores se administran como entidades independientes. |
| Catálogo | Trabajadores buscables por nombre, apellido o RUT, con historial y saldo. Productos por categoría, unidad kg y tarifas fechadas con historial. |
| Producción | Captura móvil rápida, fecha retroactiva con permiso, filtros y corrección o anulación auditable de registros pendientes. La captura conserva fecha y producto entre trabajadores. |
| Pagos | Selección por período y trabajador, desglose por producto, pago completo por registro, folio, historial, comprobante interno imprimible y reversión auditable. Un lote emite un pago por trabajador. |
| Reportes | Dashboard con producción de hoy, semana, mes o rango elegido, trabajadores activos y con saldo, total pendiente, total pagado, agrupación por producto y actividad reciente. Reportes filtrables por período, trabajador y producto, saldos y costo de cosecha, con exportación Excel. PDF para comprobantes. |
| Configuración y auditoría | Datos del negocio y del comprobante. Registro de cambios de trabajadores, tarifas, producción, pagos y permisos. |
 
Se propone usar CLP, zona `America/Santiago` y una sola empresa. El comprobante documenta el pago por producción. La gestión de remuneraciones, cotizaciones, impuestos, asistencia, anticipos, ajustes y pagos parciales requiere un alcance posterior. También quedan para evaluación PWA, captura offline, predios, temporadas, inventario, ventas y multiempresa.

## Requisitos no funcionales

- Operación móvil con conexión intermitente, formularios compactos, reintentos seguros, listas paginadas y descarga de reportes bajo demanda. Validar el flujo con equipos y cobertura del predio.
- Accesibilidad mediante teclado, foco visible, etiquetas, mensajes asociados a sus campos y contraste suficiente. Evitar que el color sea el único indicador de estado.
- Totales reproducibles y consistencia frente a concurrencia, reintentos y fallos parciales.
- Acceso por permiso en servidor, protección de datos personales, auditoría atribuible y copias restaurables.
- Despliegue reproducible en un VPS y trazabilidad de errores por identificador de solicitud.

## Validación con el cliente

| Momento límite | Pregunta | Efecto |
|---|---|---|
| Antes de catálogos | ¿RUT obligatorio? ¿Qué datos de trabajador necesita conservar? | Validación y privacidad. Se propone RUT opcional, único y validado si se informa. |
| Antes de tarifas | ¿La tarifa es igual para todos y depende solo de producto y fecha? ¿Influyen predio o temporada? | Si cambia por trabajador o predio, se modifica la selección de tarifa. |
| Antes de producción | ¿Se pesan kilos netos o brutos? ¿Se descuenta la tara? ¿Cuál es la precisión de la balanza y quién registra o corrige fechas anteriores? | Captura y permisos. Se propone registrar kg netos con hasta tres decimales. |
| Antes de validar UX móvil | ¿Hay conexión donde se pesa? ¿Qué teléfonos se usan y cuántos operadores trabajan a la vez? | Si hay tramos sin cobertura operativa, decidir si la captura diferida debe entrar al MVP. |
| Antes de pagos | ¿Se paga también por jornada? ¿Son indispensables anticipos, descuentos, bonos o abonos? ¿Cómo se redondea y quién puede revertir? | Determina si el modelo propuesto cubre los pagos reales. |
| Antes del piloto | ¿Se necesita firma, integración con remuneraciones o acceso del trabajador? ¿Qué información puede ver CONSULTA? | Formato del comprobante e información visible. |
| Evolución | ¿Se requiere asistencia, organización por predios o temporadas, recuperación autoservicio o reportes PDF adicionales? | Orden del backlog y posible ajuste de alcance. |

Estas preguntas bloquean las decisiones señaladas. El trabajo de infraestructura de la Fase 1 requiere la aprobación de la propuesta.
