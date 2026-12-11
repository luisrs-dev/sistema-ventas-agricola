# Modelo de datos propuesto

Usar nombres en inglés, `utf8mb4`, InnoDB, identificadores `BIGINT UNSIGNED` y FKs con eliminación restringida en entidades históricas. Exponer identificadores y decimales como cadenas en JSON. Usar `DATE` para días civiles y `DATETIME(3)` en UTC para instantes. Normalizar DTOs antes de consultar. Campos obligatorios salvo indicación.

| Tabla | Campos principales y restricciones |
|---|---|
| `users` | PK `id`, `email VARCHAR(254)` normalizado y único, `passwordHash VARCHAR(255)`, `role ENUM(ADMIN,SUPERVISOR,CONSULTA)`, `active BOOLEAN`, `createdAt`, `updatedAt`. Permisos definidos por rol en el backend. |
| `sessions` | PK `id`, FK `userId`, `familyId CHAR(36)`, `refreshTokenHash BINARY(32)` único, `createdAt`, `expiresAt`, `usedAt` y `revokedAt` opcionales. Índices por familia y usuario. |
| `workers` | PK `id`, `rut VARCHAR(12)` opcional, normalizado y validado si se informa, `firstNames`, `lastNames`, `phone`, `address` y `notes` opcionales, `joinedOn DATE`, `active`, `createdAt`, `updatedAt`. Índices para búsquedas por prefijo de nombre y apellido con paginación. |
| `products` | PK `id`, `name VARCHAR(120)` único, `category ENUM(FRUIT,VEGETABLE,OTHER)`, `description` opcional, `suggestedPricePerKg DECIMAL(12,2)` opcional y positivo, `unitCode VARCHAR(16)` (KG inicial), `active`. La unidad de productos con historial se mantiene. |
| `production_records` | PK `id`, FK `workerId`, `productId`, `createdBy`; `productionDate DATE`, `unitCode`, `quantity DECIMAL(12,3)`, `appliedRate DECIMAL(12,2)`, `generatedAmount DECIMAL(20,0)`, `recordedAt`, `updatedAt`, `version INT UNSIGNED`, `notes` y `voidedAt` opcionales. Índices por `(workerId, productionDate, id)`, `(productId, productionDate, id)` y `(productionDate, id)`. |
| `payments` | PK `id`, `folio VARCHAR(40)` único, FK `workerId` y `createdBy`, `paidOn DATE`, `calculatedTotal` y `amountPaid DECIMAL(20,0)`, `method ENUM(CASH,TRANSFER,OTHER)`, `reference` y `notes` opcionales, `receiptSnapshot JSON` con identificación visible del negocio y trabajador, `createdAt`. Índices por `(workerId, paidOn, id)` y `(paidOn, id)`. |
| `payment_items` | PK `(paymentId, productionId)`, ambas FK. Copia de `productionDate`, nombre de producto, `unitCode`, `quantity`, `appliedRate` y `generatedAmount` con los tipos del registro. Único `productionId` para impedir que una entrega se pague dos veces. |
| `audit_events` | PK `id`, FK `actorId`, `occurredAt`, `action`, `entityType`, `entityId`, `before JSON` y `after JSON` opcionales con campos permitidos. Índices por entidad e instante. |
| `idempotency_requests` | PK lógica `(actorId, operation, requestKey)`, FK a usuario, `payloadHash BINARY(32)`, referencias de resultado `JSON` y `createdAt`. Conservar las claves de escrituras críticas junto a su historial. |
| `business_settings` | Fila única, PK fija `id`, `businessName`, `businessRut`, `contact` y `logoKey` opcionales, `receiptSettings JSON`, `currency CHAR(3)`, `timeZone VARCHAR(64)`, `updatedAt`. |

Agregar checks de cantidad, tarifa, importes y rangos. Verificar límites del total del pago antes de persistir. Restringir escrituras históricas a los servicios de negocio. Las migraciones incluyen SQL adicional para restricciones que el ORM no represente.

## Integridad transaccional

La creación, edición y anulación de entregas y la confirmación de pagos bloquean primero la fila del trabajador. Después, las operaciones que modifican entregas existentes bloquean sus filas en orden de PK. Mantener el trabajador de cada entrega fijo. Bajo el bloqueo, volver a leer el conjunto completo de pendientes y comparar IDs y versiones con la revisión. Guardar pago, detalle y auditoría en una sola transacción. La fila en `payment_items` indica que la entrega está pagada. Ante un deadlock, reintentar la transacción completa de forma acotada. Probar con conexiones independientes.

Reservar la clave idempotente con restricción única y guardar su resultado en la misma transacción de negocio. Si compite otra solicitud, resolver la colisión leyendo el resultado confirmado en una transacción nueva. Si el hash coincide, devolver las referencias originales. Si cambia, devolver conflicto. Conservar las claves y las referencias junto con su historial.

```mermaid
erDiagram
    USERS ||--o{ SESSIONS : autentica
    USERS ||--o{ PRODUCTION_RECORDS : registra
    USERS ||--o{ PAYMENTS : confirma
    USERS ||--o{ AUDIT_EVENTS : origina
    USERS ||--o{ IDEMPOTENCY_REQUESTS : solicita
    WORKERS ||--o{ PRODUCTION_RECORDS : cosecha
    WORKERS ||--o{ PAYMENTS : recibe
    PRODUCTS ||--o{ PRODUCTION_RECORDS : clasifica
    PAYMENTS ||--|{ PAYMENT_ITEMS : incluye
    PRODUCTION_RECORDS ||--o| PAYMENT_ITEMS : integra
```
