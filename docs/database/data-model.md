# Modelo de datos propuesto

Usar nombres en inglés, `utf8mb4`, InnoDB, identificadores `BIGINT UNSIGNED` y FKs con eliminación restringida en entidades históricas. Exponer identificadores y decimales como cadenas en JSON. Usar `DATE` para días civiles y `DATETIME(3)` en UTC para instantes. Normalizar DTOs antes de consultar. Campos obligatorios salvo indicación.

| Tabla | Campos principales y restricciones |
|---|---|
| `users` | PK `id`, `email VARCHAR(254)` normalizado y único, `passwordHash VARCHAR(255)`, `role ENUM(ADMIN,SUPERVISOR,CONSULTA)`, `active BOOLEAN`, `createdAt`, `updatedAt`. Permisos definidos por rol en el backend. |
| `sessions` | PK `id`, FK `userId`, `familyId CHAR(36)`, `refreshTokenHash BINARY(32)` único, `createdAt`, `expiresAt`, `usedAt` y `revokedAt` opcionales. Índices por familia y usuario. |
| `workers` | PK `id`, `rut VARCHAR(12)` normalizado, nullable y único, `firstNames`, `lastNames`, `phone`, `address` y `notes` opcionales, `joinedOn DATE`, `active`, `createdAt`, `updatedAt`. Índices para búsquedas por prefijo de nombre y apellido con paginación. |
| `products` | PK `id`, `name VARCHAR(120)` único, `category ENUM(FRUIT,VEGETABLE,OTHER)`, `description` opcional, `unitCode VARCHAR(16)` (KG inicial), `active`. Tarifa actual obtenida por vigencia. La unidad de productos con historial se mantiene. |
| `production_rates` | PK `id`, FK `productId`, `amountPerUnit DECIMAL(12,2)` positivo, `validFrom DATE`, `validTo DATE` nullable, FK `createdBy`, `createdAt`. Único `(productId, validFrom)`, fin posterior al inicio. |
| `production_records` | PK `id`, FK `workerId`, `productId`, `rateId`, `createdBy`; `productionDate DATE`, `unitCode`, `quantity DECIMAL(12,3)`, `appliedRate DECIMAL(12,2)`, `generatedAmount DECIMAL(20,0)`, `recordedAt`, `updatedAt`, `version INT UNSIGNED`, `notes` y `voidedAt` opcionales. Índices por `(workerId, productionDate, id)`, `(productId, productionDate, id)` y `(productionDate, id)`. |
| `payments` | PK `id`, `folio VARCHAR(40)` único, FK `workerId` y `createdBy`, `periodFrom`, `periodTo`, `paidOn` de tipo DATE, `calculatedTotal` y `amountPaid DECIMAL(20,0)`, `method ENUM(CASH,TRANSFER,OTHER)`, `reference` y `notes` opcionales, `status ENUM(CONFIRMED,REVERSED)`, `receiptSnapshot JSON` con identificación visible del negocio y trabajador, `createdAt`. Índices por `(workerId, paidOn, id)` y `(paidOn, id)`. |
| `payment_items` | PK `(paymentId, productionId)`, ambas FK. Copia de `productionDate`, nombre de producto, `unitCode`, `quantity`, `appliedRate` y `generatedAmount` con los tipos del registro. Índice por `productionId` para historial. |
| `active_payment_items` | PK `productionId`, `paymentId`, FK compuesta `(paymentId, productionId)` al detalle. La PK impide dos asignaciones vigentes del mismo registro. |
| `payment_reversals` | PK y FK `paymentId`, `reversedOn DATE` efectiva, `reason VARCHAR(500)`, FK `createdBy`, `createdAt`. Índice por `reversedOn`. |
| `audit_events` | PK `id`, FK `actorId`, `occurredAt`, `action`, `entityType`, `entityId`, `before JSON` y `after JSON` opcionales con campos permitidos. Índices por entidad e instante. |
| `idempotency_requests` | PK lógica `(actorId, operation, requestKey)`, FK a usuario, `payloadHash BINARY(32)`, referencias de resultado `JSON` y `createdAt`. Conservar las claves de escrituras críticas junto a su historial. |
| `business_settings` | Fila única, PK fija `id`, `businessName`, `businessRut`, `contact` y `logoKey` opcionales, `receiptSettings JSON`, `currency CHAR(3)`, `timeZone VARCHAR(64)`, `updatedAt`. |

Agregar checks de cantidad, tarifa, importes y rangos. Verificar límites del total de un lote antes de persistir. Para impedir una tarifa de otro producto, considerar FK compuesta del registro a `(id, productId)` de la tarifa. Restringir escrituras históricas a los servicios de negocio. Las migraciones incluyen SQL adicional para restricciones que el ORM no represente.

## Integridad transaccional

Confirmaciones, reversiones, ediciones y anulaciones de producción comparten el mismo orden de bloqueo de registros de producción por PK. Tomar bloqueos por igualdad de PK en secuencia fija y consultar el estado vigente dentro de la transacción. Verificar versiones y asignaciones después de bloquear. En reversión, volver a comprobar el estado del pago bajo bloqueo luego de adquirir los bloqueos de producción. Una reversión borra asignaciones activas y conserva las filas del detalle. Una nueva confirmación crea su propio detalle y conserva el historial previo. Si ocurre un deadlock, reintentar la transacción completa de forma acotada antes de devolver error recuperable. Probar con conexiones independientes.

Reservar la clave idempotente con restricción única y guardar su resultado en la misma transacción de negocio. Si compite otra solicitud, resolver la colisión leyendo el resultado confirmado en una transacción nueva. Si el hash coincide, devolver las referencias originales. Si cambia, devolver conflicto. Conservar las claves y las referencias después de una reversión.

```mermaid
erDiagram
    USERS ||--o{ SESSIONS : autentica
    USERS ||--o{ PRODUCTION_RATES : configura
    USERS ||--o{ PRODUCTION_RECORDS : registra
    USERS ||--o{ PAYMENTS : confirma
    USERS ||--o{ PAYMENT_REVERSALS : registra
    USERS ||--o{ AUDIT_EVENTS : origina
    USERS ||--o{ IDEMPOTENCY_REQUESTS : solicita
    WORKERS ||--o{ PRODUCTION_RECORDS : cosecha
    WORKERS ||--o{ PAYMENTS : recibe
    PRODUCTS ||--o{ PRODUCTION_RATES : tiene
    PRODUCTS ||--o{ PRODUCTION_RECORDS : clasifica
    PRODUCTION_RATES ||--o{ PRODUCTION_RECORDS : aplica
    PAYMENTS ||--|{ PAYMENT_ITEMS : incluye
    PAYMENTS ||--o| PAYMENT_REVERSALS : revierte
    PRODUCTION_RECORDS ||--o{ PAYMENT_ITEMS : integra
    PRODUCTION_RECORDS ||--o| ACTIVE_PAYMENT_ITEMS : asignado
    PAYMENT_ITEMS ||--o| ACTIVE_PAYMENT_ITEMS : vigente
```
