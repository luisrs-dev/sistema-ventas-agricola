# Decisiones de arquitectura

Todas están propuestas en Fase 0. Registrar aceptación o cambios antes de aplicar cada decisión.

| ADR | Propuesta | Alternativas y efectos |
|---|---|---|
| 001 · Repositorio | Monorepo pnpm | Repos separados aíslan ciclos de publicación. El workspace reduce coordinación y simplifica CI para un equipo y producto. |
| 002 · ORM | Prisma 7 con migraciones SQL revisadas | TypeORM facilita bloqueos explícitos y modelado por entidades. Prisma aporta esquema declarativo y cliente generado. Validar adaptador y locks con MySQL, usando SQL parametrizado en operaciones críticas. |
| 003 · Autenticación | JWT breve y refresh rotatorio con sesión revocable | La sesión basada solo en cookie simplifica algunos flujos. JWT breve cubre el requisito de API y la sesión central permite invalidación inmediata. Requiere CSRF y coordinación de renovación. |
| 004 · Pagos | Confirmación atómica de todo el saldo pendiente por trabajador y detalle inmutable con producción única | La ficha revisa una huella de IDs y versiones. La confirmación vuelve a calcularla bajo bloqueo del trabajador. La restricción única sobre producción garantiza exclusividad y conserva la tarifa pagada. La reversión de pagos queda para una fase posterior. |
| 005 · Dinero | DECIMAL, CLP y redondeo por registro | Redondear por trabajador puede cambiar el importe según su agrupación. Redondear por registro permite recomponer cualquier selección con los mismos importes. Pendiente confirmación del cliente. |
| 006 · UI | Angular Material con Tailwind para composición | PrimeNG ofrece una gama más amplia de tablas y widgets. Material cubre formularios, overlays y accesibilidad base con dependencia alineada a Angular. Validar en equipos de campo. |
| 007 · Despliegue | VPS con Docker Compose y Nginx, respaldos externos probados | Base administrada reduce carga operativa con mayor costo. Compose permite un arranque sencillo y concentra disponibilidad en el VPS. Revisar con requisitos de recuperación. |
| 008 · Tarifa por entrega | Proponer el precio configurado por producto o, si falta, el último precio aplicado en una entrega vigente. | El operador puede editar el precio durante la captura. Las entregas conservan su propio precio y monto. |
