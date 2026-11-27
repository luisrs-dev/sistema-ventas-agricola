# Diseño de API

Base `/api/v1`. Swagger describe DTOs, filtros, permisos y errores. Fechas civiles `YYYY-MM-DD` e instantes ISO 8601 UTC. Cantidades, dinero e IDs como cadenas y restricciones documentadas. Campos desconocidos rechazados. Listados paginados con orden estable y desempate por ID.

| Operaciones bajo /api/v1 | Permiso propuesto |
|---|---|
| `POST /auth/login`, `/auth/refresh`, `/auth/logout`, `/auth/change-password` | Flujo propio de autenticación y sesión. |
| `GET/POST /users`, `PATCH /users/{id}` | ADMIN. |
| `GET/POST /workers`, `GET/PATCH /workers/{id}`, `GET /workers/{id}/balance` | ADMIN y SUPERVISOR para catálogo. Saldo según permiso financiero. |
| `GET/POST /products`, `PATCH /products/{id}`, `GET/POST /products/{id}/rates` | Catálogo disponible a operadores. ADMIN cambia productos y tarifas. |
| `GET/POST /production-records`, `PATCH /production-records/{id}`, `POST /production-records/{id}/void` | ADMIN y SUPERVISOR con permisos de operación. CONSULTA accede a lectura autorizada. |
| `POST /payments/preview`, `POST /payments`, `GET /payments`, `GET /payments/{id}`, `GET /payments/{id}/receipt`, `POST /payments/{id}/reverse` | ADMIN confirma y revierte. Lectura según permiso financiero. |
| `GET /dashboard`, `GET /reports/{report}`, `GET /reports/{report}/export` | Permisos de lectura por informe, con alcance y columnas permitidos. |
| `GET/PATCH /settings`, `GET /audit-events` | ADMIN. |

Identificar permisos de lectura, captura retroactiva, corrección, anulación, consulta financiera y exportación en el backend. Confirmar el alcance de CONSULTA con el cliente.

Para confirmar pago enviar rango, IDs y versiones seleccionadas, fecha efectiva y método por trabajador. La respuesta devuelve los pagos confirmados. Para editar, anular o confirmar enviar versiones esperadas. En captura, confirmación y reversión usar `Idempotency-Key`. La previsualización devuelve datos calculados y versiones, sin reservar producción. El backend calcula cada importe.

Usar 400 para errores de formato, 401 para autenticación, 403 para permisos, 404 para recurso ausente, 409 para conflicto de estado o clave y 422 para una regla de dominio incumplida. El cuerpo incluye código estable, mensaje, errores por campo cuando aplican y `requestId`.
