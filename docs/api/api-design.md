# Diseño de API

Base `/api/v1`. Swagger describe DTOs, filtros, permisos y errores. Fechas civiles `YYYY-MM-DD` e instantes ISO 8601 UTC. Cantidades, dinero e IDs como cadenas y restricciones documentadas. Campos desconocidos rechazados. Listados paginados con orden estable y desempate por ID.

| Operaciones bajo /api/v1 | Permiso propuesto |
|---|---|
| `POST /auth/login`, `POST /auth/refresh`, `POST /auth/logout`, `GET /auth/me`, `POST /auth/change-password` | Flujo propio de autenticación y sesión. |
| `GET/POST /users`, `PATCH /users/{id}` | ADMIN. |
| `GET/POST /workers`, `GET/PATCH /workers/{id}`, `GET /workers/{id}/balance`, `GET /workers/{id}/payments` | ADMIN y SUPERVISOR para catálogo. Saldo e historial de pagos según permiso financiero. |
| `GET/POST /products`, `PATCH /products/{id}` | Catálogo disponible a operadores. ADMIN cambia productos. |
| `GET/POST /production-records`, `PATCH /production-records/{id}`, `POST /production-records/{id}/void` | ADMIN y SUPERVISOR consultan y capturan. ADMIN puede registrar fechas anteriores, corregir y anular. |
| `POST /payments/preview`, `POST /payments`, `GET /payments`, `GET /payments/{id}`, `GET /payments/{id}/receipt` | ADMIN confirma. Lectura según permiso financiero. |
| `GET /dashboard`, `GET /reports/{report}`, `GET /reports/{report}/export` | Permisos de lectura por informe, con alcance y columnas permitidos. |
| `GET/PATCH /settings`, `GET /audit-events` | ADMIN. |

Identificar permisos de lectura, captura retroactiva, corrección, anulación, consulta financiera y exportación en el backend. Confirmar el alcance de CONSULTA con el cliente.

La ficha financiera requiere ADMIN. `GET /workers/{id}/balance` devuelve entregas pendientes, total CLP y una revisión del conjunto de IDs y versiones. `POST /workers/{id}/payments` recibe la revisión, `paidOn`, `method` y una cabecera `Idempotency-Key`. Devuelve 409 si cambió el conjunto revisado. `GET /workers/{id}/payments` lista los pagos y su cantidad total. `GET /payments/{id}` devuelve el folio y el desglose histórico de entregas incluidas.

Los productos incluyen `suggestedPricePerKg` como cadena decimal positiva de hasta dos decimales o `null`. ADMIN lo configura mediante POST o PATCH. El listado también incluye `latestPricePerKg`, el precio de la entrega vigente más reciente según fecha e ID, o `null`. La captura propone el precio configurado y envía el valor confirmado como `appliedRate`.

Entregas. El alta recibe `workerId`, `productId`, `productionDate`, `quantity`, `appliedRate` y `notes` opcional. Enviar una `Idempotency-Key` distinta para cada captura genuina y conservarla al reintentar su misma carga. El servidor devuelve el importe CLP por registro. La corrección recibe `version` y uno o más de fecha, kilos, precio y observaciones. Anular requiere `version` y `reason`. El listado acepta `from`, `to`, `workerId`, `productId`, `page` y `status` con valores `active`, `inactive` y `all`. Las fechas son inclusivas.

Los listados de trabajadores y productos aceptan `q` para búsqueda por prefijo, `page` y `status` con valores `active` (predeterminado), `inactive` y `all`. Devuelven `items` y `totalCount`. El alta de trabajador requiere nombres, apellidos y fecha de ingreso. RUT, teléfono, dirección y observaciones son opcionales y quedan en la ficha individual. El alta de producto requiere nombre y categoría, con unidad inicial kg. Editar `active` permite desactivar o reactivar un registro y conserva su identificador.

Acceso y cuentas. Enviar `email` y `password` al iniciar sesión. El ingreso y la renovación devuelven `accessToken` y `user`, y actualizan la cookie de renovación. Ingreso, renovación y salida requieren origen permitido y cabecera `X-CSRF: 1`. Consultar identidad y cambiar contraseña con `Authorization: Bearer <token>`. El cambio recibe `currentPassword` y `newPassword` y revoca todas las sesiones de la cuenta. ADMIN crea cuentas con `email`, `password` y `role`, lista con `page` y puede cambiar `role` o `active`. Las contraseñas nuevas deben tener entre 5 y 128 caracteres, sin requisitos de composición. El listado devuelve `items` y `totalCount`.

Para registrar una entrega enviar trabajador, producto, fecha civil, kilos y precio por kilo ingresado. El backend valida y calcula el importe. La previsualización recibe `workerId` y devuelve todas las entregas pendientes, con IDs, versiones y total. Para pagar enviar `workerId`, los IDs y versiones revisados, la fecha efectiva y el método. El backend comprueba el saldo completo dentro de la transacción. Si cambió, devuelve 409 y exige revisar de nuevo. Usar `Idempotency-Key` en captura y confirmación. Para editar o anular enviar la versión esperada. El historial paginado del trabajador devuelve `totalCount` y los pagos, ordenados por fecha e ID descendentes.

Usar 400 para errores de formato, 401 para autenticación, 403 para permisos, 404 para recurso ausente, 409 para conflicto de estado o clave y 422 para una regla de dominio incumplida. El cuerpo incluye código estable, mensaje, errores por campo cuando aplican y `requestId`.
